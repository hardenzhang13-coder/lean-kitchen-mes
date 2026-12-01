import type { Prisma, PrismaClient } from "@prisma/client";

import { prisma } from "@/lib/server/prisma";
import {
  SYSTEM_UNCLASSIFIED_TYPE_NAME,
  type IngredientTypeDomain,
  type IngredientTypeL1Like,
  type IngredientTypeL2Like,
} from "@/lib/shared/ingredient-type";

type Db = PrismaClient | Prisma.TransactionClient;

const TYPE_L2_SELECT = {
  id: true,
  code: true,
  parentId: true,
  name: true,
  description: true,
  isActive: true,
  isSystem: true,
  sortOrder: true,
} satisfies Prisma.IngredientTypeL2Select;

/** 分类树（业务端默认仅启用项；设置页可含停用项）。 */
export async function listIngredientTypeTree(
  domain: IngredientTypeDomain,
  includeInactive = false,
  db: Db = prisma
): Promise<IngredientTypeL1Like[]> {
  const rows = await db.ingredientTypeL1.findMany({
    where: {
      domain,
      ...(includeInactive ? {} : { isActive: true }),
    },
    orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
    include: {
      children: {
        where: includeInactive ? undefined : { isActive: true },
        select: TYPE_L2_SELECT,
        orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
      },
    },
  });
  return rows.map((row) => ({
    ...row,
    domain: domain,
  })) as IngredientTypeL1Like[];
}

/**
 * 原材料一级分类校验：调味品/香料档案只能挂启用中的一级分类。
 */
export async function resolveAssignableL1(
  domain: IngredientTypeDomain,
  typeL1Id: number,
  db: Db = prisma
): Promise<
  | {
      ok: true;
      row: { id: number; domain: string; name: string; isActive: boolean };
    }
  | { ok: false; error: string }
> {
  const row = await db.ingredientTypeL1.findUnique({
    where: { id: typeL1Id },
    select: { id: true, domain: true, name: true, isActive: true },
  });
  if (!row || row.domain !== domain) {
    return { ok: false, error: "一级分类不存在或不属于当前原材料的分类域" };
  }
  if (!row.isActive) {
    return { ok: false, error: `一级分类「${row.name}」已停用，请先在设置-原料分类中启用` };
  }
  return { ok: true, row };
}

/**
 * 查询转化产物可选的二级分类：必须属于来源一级、启用且不是系统分类。
 */
export async function resolveAssignableTypeForL1(
  domain: IngredientTypeDomain,
  typeL1Id: number,
  typeL2Id: number,
  db: Db = prisma
): Promise<
  | {
      ok: true;
      row: IngredientTypeL2Like & {
        parent: { id: number; name: string; domain: string; isActive: boolean };
      };
    }
  | { ok: false; error: string }
> {
  const row = await db.ingredientTypeL2.findUnique({
    where: { id: typeL2Id },
    select: {
      ...TYPE_L2_SELECT,
      parent: {
        select: { id: true, name: true, domain: true, isActive: true },
      },
    },
  });
  if (
    !row ||
    row.parent.domain !== domain ||
    row.parentId !== typeL1Id
  ) {
    return { ok: false, error: "二级分类不存在或不属于来源一级分类" };
  }
  if (row.isSystem) {
    return {
      ok: false,
      error: `「${SYSTEM_UNCLASSIFIED_TYPE_NAME}」仅用于承载历史数据，请选择正式二级分类`,
    };
  }
  if (!row.parent.isActive || !row.isActive) {
    return { ok: false, error: `二级分类「${row.name}」已停用，请先在设置-原料分类中启用` };
  }
  return { ok: true, row };
}
