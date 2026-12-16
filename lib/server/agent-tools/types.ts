import { prisma } from "@/lib/server/prisma";
import { listIngredientTypeTree } from "@/lib/server/ingredient-type-utils";
import type { IngredientTypeDomain } from "@/lib/shared/ingredient-type";

export interface AgentTypeEntry {
  id: number;
  code: string;
  name: string;
  level: 1 | 2;
  parentId: number | null;
  parentCode: string | null;
  parentName: string | null;
  fullPath: string;
  description: string | null;
  isSystem: boolean;
  ingredientCount: number;
}

/** 调味品 / 香料类型字典；原料档案只挂一级分类，二级分类供转化产物使用。 */
export async function listIngredientTypes(
  kind: IngredientTypeDomain
): Promise<AgentTypeEntry[]> {
  const [tree, counts] = await Promise.all([
    listIngredientTypeTree(kind, false),
    prisma.ingredient.groupBy({
      by: ["ingredientTypeL1Id"],
      where: { deletedAt: null, kind },
      _count: { _all: true },
    }),
  ]);
  const countByL1 = new Map<number, number>();
  for (const row of counts) {
    if (row.ingredientTypeL1Id != null) {
      countByL1.set(row.ingredientTypeL1Id, row._count._all);
    }
  }

  return tree.flatMap((l1) => [
    {
      id: l1.id,
      code: l1.code,
      name: l1.name,
      level: 1 as const,
      parentId: null,
      parentCode: null,
      parentName: null,
      fullPath: l1.name,
      description: l1.description,
      isSystem: false,
      ingredientCount: countByL1.get(l1.id) ?? 0,
    },
    ...l1.children.map((l2) => ({
      id: l2.id,
      code: l2.code,
      name: l2.name,
      level: 2 as const,
      parentId: l1.id,
      parentCode: l1.code,
      parentName: l1.name,
      fullPath: `${l1.name} / ${l2.name}`,
      description: l2.description,
      isSystem: l2.isSystem,
      ingredientCount: 0,
    })),
  ]);
}
