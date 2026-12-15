import { prisma } from "@/lib/server/prisma";

/**
 * 食材分类字典（Agent 工具层）。
 *
 * 这是「Agent 能选对分类」的唯一依据：分类的真实口径在 KMES 侧，
 * Agent 不得自行发明分类，也不得把未登记的分类写进档案。
 */

/** 单个分类条目（扁平结构，按 level + 完整路径排序，便于模型直接按名称匹配）。 */
export interface AgentCategoryEntry {
  /** 分类编码，建档时填入 l2Code / l3Code */
  code: string;
  /** 中文名称 */
  name: string;
  /** 层级：1 = 一级分类，2 = 二级分类，3 = 三级分类 */
  level: 1 | 2 | 3;
  /** 父级编码（一级分类为 null） */
  parentCode: string | null;
  /** 父级中文名称 */
  parentName: string | null;
  /** 完整路径，如「蔬菜 / 叶菜」 */
  fullPath: string;
  /** 分类说明（可空） */
  description: string | null;
  /** 该分类下已有食材数量（未删除、kind=food），用于判断归类是否合适 */
  ingredientCount: number;
}

/**
 * 读取启用中的食材分类字典（仅食材域）。
 *
 * 调味品 / 香料走独立的类型字典体系（IngredientTypeL1/L2），不在本工具范围内。
 */
export async function listIngredientCategories(): Promise<
  AgentCategoryEntry[]
> {
  const [l1s, l2s, l3s, counts] = await Promise.all([
    prisma.ingredientCategoryL1.findMany({
      where: { domain: "food", isActive: true },
      orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
      select: { code: true, name: true, description: true },
    }),
    prisma.ingredientCategoryL2.findMany({
      where: { domain: "food", isActive: true },
      orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
      select: { code: true, name: true, description: true, parentCode: true },
    }),
    prisma.ingredientCategoryL3.findMany({
      where: { domain: "food", isActive: true },
      orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
      select: { code: true, name: true, description: true, parentCode: true },
    }),
    prisma.ingredient.groupBy({
      by: ["l2Code"],
      where: { deletedAt: null, kind: "food" },
      _count: { _all: true },
    }),
  ]);

  const countByL2 = new Map<string, number>();
  for (const row of counts) {
    if (row.l2Code) countByL2.set(row.l2Code, row._count._all);
  }

  const l1ByCode = new Map(l1s.map((row) => [row.code, row]));

  const entries: AgentCategoryEntry[] = [];

  for (const l1 of l1s) {
    entries.push({
      code: l1.code,
      name: l1.name,
      level: 1,
      parentCode: null,
      parentName: null,
      fullPath: l1.name,
      description: l1.description,
      ingredientCount: 0,
    });
  }

  for (const l2 of l2s) {
    const parent = l1ByCode.get(l2.parentCode);
    entries.push({
      code: l2.code,
      name: l2.name,
      level: 2,
      parentCode: l2.parentCode,
      parentName: parent?.name ?? null,
      fullPath: parent ? `${parent.name} / ${l2.name}` : l2.name,
      description: l2.description,
      ingredientCount: countByL2.get(l2.code) ?? 0,
    });
  }

  const l2ByCode = new Map(l2s.map((row) => [row.code, row]));
  for (const l3 of l3s) {
    const parent = l2ByCode.get(l3.parentCode);
    const grandParent = parent ? l1ByCode.get(parent.parentCode) : undefined;
    entries.push({
      code: l3.code,
      name: l3.name,
      level: 3,
      parentCode: l3.parentCode,
      parentName: parent?.name ?? null,
      fullPath: parent
        ? `${grandParent?.name ? `${grandParent.name} / ` : ""}${parent.name} / ${l3.name}`
        : l3.name,
      description: l3.description,
      ingredientCount: 0,
    });
  }

  return entries;
}
