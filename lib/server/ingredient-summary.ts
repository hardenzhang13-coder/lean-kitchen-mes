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
  /** 调味品域产物按一级分类计数（两级分类驱动，字典外存量类型附后） */
  seasoningTypes: IngredientTypeCount[];
  /** 香料域产物按一级分类计数（产物与调味品同表，按来源 kind 归组） */
  spiceTypes: IngredientTypeCount[];
  /** 菜品库只汇总单人份基准档案，派生场景规格不计入 */
  dishSinglePortion: number;
};

/**
 * 食材库首页模块明细汇总。
 * 食材/调味品/香料用 Ingredient.kind 划分边界；产物（SeasoningProduct）按来源 kind 归域、
 * 产物按二级分类归属到一级，首页只展示一级汇总，避免二级数量膨胀。
 */
export async function getIngredientSummaryCounts(): Promise<IngredientSummaryCounts> {
  const [basePortionRow, typeL1Rows, products] = await Promise.all([
    prisma.portionProfile.findFirst({
      where: { isBase: true, isActive: true },
      select: { portion: true },
      orderBy: { sortOrder: "asc" },
    }),
    prisma.ingredientTypeL1.findMany({
      select: {
        id: true,
        domain: true,
        name: true,
        children: { select: { id: true } },
      },
      orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
    }),
    prisma.seasoningProduct.findMany({
      where: { deletedAt: null },
      select: {
        productType: true,
        productTypeId: true,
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

  const typeIdToL1 = new Map<
    number,
    { domain: IngredientTypeDomain; name: string }
  >();
  for (const row of typeL1Rows) {
    for (const child of row.children) {
      typeIdToL1.set(child.id, {
        domain: row.domain === "spice" ? "spice" : "seasoning",
        name: row.name,
      });
    }
  }

  // 产物按来源 kind 归域（spice → 香料域，其余含无来源存量行归调味品域），按一级分类计数。
  const countByDomain: Record<IngredientTypeDomain, Map<string, number>> = {
    seasoning: new Map(),
    spice: new Map(),
  };
  for (const product of products) {
    const fallbackDomain: IngredientTypeDomain =
      product.sourceIngredient?.kind === "spice" ? "spice" : "seasoning";
    const mapped = product.productTypeId
      ? typeIdToL1.get(product.productTypeId)
      : undefined;
    const domain = mapped?.domain ?? fallbackDomain;
    const groupName = mapped?.name ?? product.productType;
    const bucket = countByDomain[domain];
    bucket.set(groupName, (bucket.get(groupName) ?? 0) + 1);
  }

  // 一级顺序跟随分类 sortOrder；字典外的存量类型（改名前快照等）按名称附后。
  const buildTypeCounts = (domain: IngredientTypeDomain): IngredientTypeCount[] => {
    const bucket = countByDomain[domain];
    const ordered: IngredientTypeCount[] = [];
    for (const row of typeL1Rows) {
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
