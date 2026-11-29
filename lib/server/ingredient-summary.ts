import { prisma } from "@/lib/server/prisma";
import type { IngredientTypeDomain } from "@/lib/shared/ingredient-type";

export type IngredientTypeCount = { type: string; count: number };

export type IngredientSummaryCounts = {
  /** 食材采购档案（Ingredient.kind = food） */
  raw: number;
  /** 净料规格（2026-11-28 起小料并入净料，不再单独计数） */
  net: number;
  /** 基础调味品原料（Ingredient.kind = seasoning） */
  seasoningBase: number;
  /** 基础香料原料（Ingredient.kind = spice） */
  spiceBase: number;
  /** 调味品域产物按类型计数（类型字典驱动，字典外存量类型附后） */
  seasoningTypes: IngredientTypeCount[];
  /** 香料域产物按类型计数（产物与调味品同表，按来源 kind 归组） */
  spiceTypes: IngredientTypeCount[];
  /** 菜品库只汇总单人份基准档案，派生场景规格不计入 */
  dishSinglePortion: number;
};

/**
 * 食材库首页模块明细汇总。
 * 食材/调味品/香料用 Ingredient.kind 划分边界；产物（SeasoningProduct）按来源 kind 归域、
 * 按 productType 计数，类型顺序跟随类型字典 sortOrder（「类型就是分类」，2026-11-29）。
 */
export async function getIngredientSummaryCounts(): Promise<IngredientSummaryCounts> {
  const [basePortionRow, dictRows, products] = await Promise.all([
    prisma.portionProfile.findFirst({
      where: { isBase: true, isActive: true },
      select: { portion: true },
      orderBy: { sortOrder: "asc" },
    }),
    prisma.ingredientTypeDict.findMany({
      select: { domain: true, name: true },
      orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
    }),
    prisma.seasoningProduct.findMany({
      where: { deletedAt: null },
      select: {
        productType: true,
        // 无来源的存量行兜底归调味品域
        sourceIngredient: { select: { kind: true } },
      },
    }),
  ]);

  const basePortion = basePortionRow?.portion ?? "单人份";

  const [raw, net, seasoningBase, spiceBase, dishSinglePortion] = await Promise.all([
    prisma.ingredient.count({ where: { deletedAt: null, kind: "food" } }),
    prisma.netIngredient.count({ where: { deletedAt: null } }),
    prisma.ingredient.count({ where: { deletedAt: null, kind: "seasoning" } }),
    prisma.ingredient.count({ where: { deletedAt: null, kind: "spice" } }),
    prisma.dish.count({ where: { portion: basePortion } }),
  ]);

  // 产物按来源 kind 归域（spice → 香料域，其余含无来源存量行归调味品域），按类型计数
  const countByDomain: Record<IngredientTypeDomain, Map<string, number>> = {
    seasoning: new Map(),
    spice: new Map(),
  };
  for (const product of products) {
    const domain: IngredientTypeDomain =
      product.sourceIngredient?.kind === "spice" ? "spice" : "seasoning";
    const bucket = countByDomain[domain];
    bucket.set(product.productType, (bucket.get(product.productType) ?? 0) + 1);
  }

  // 类型顺序跟随字典 sortOrder；字典外的存量类型（改名前快照等）按名称附后
  const buildTypeCounts = (domain: IngredientTypeDomain): IngredientTypeCount[] => {
    const bucket = countByDomain[domain];
    const ordered: IngredientTypeCount[] = [];
    for (const row of dictRows) {
      if (row.domain !== domain) continue;
      ordered.push({ type: row.name, count: bucket.get(row.name) ?? 0 });
      bucket.delete(row.name);
    }
    for (const [type, count] of [...bucket.entries()].sort((a, b) =>
      a[0].localeCompare(b[0], "zh-Hans-CN")
    )) {
      ordered.push({ type, count });
    }
    return ordered;
  };

  return {
    raw,
    net,
    seasoningBase,
    spiceBase,
    seasoningTypes: buildTypeCounts("seasoning"),
    spiceTypes: buildTypeCounts("spice"),
    dishSinglePortion,
  };
}
