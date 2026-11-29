import type { Prisma, PrismaClient } from "@prisma/client";

import { prisma } from "@/lib/server/prisma";
import type { IngredientTypeDomain } from "@/lib/shared/ingredient-type";

type Db = PrismaClient | Prisma.TransactionClient;

const TYPE_SELECT = {
  name: true,
  description: true,
  isActive: true,
  sortOrder: true,
} satisfies Prisma.IngredientTypeDictSelect;

/** 启用中的类型行（业务端下拉选项源） */
export async function listActiveIngredientTypes(
  domain: IngredientTypeDomain,
  db: Db = prisma
) {
  return db.ingredientTypeDict.findMany({
    where: { domain, isActive: true },
    select: TYPE_SELECT,
    orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
  });
}

/**
 * 新建写校验：类型必须命中该域启用中的字典行。
 * 返回 null 表示通过，否则返回可读错误文案。
 */
export async function validateTypeForCreate(
  domain: IngredientTypeDomain,
  name: string,
  db: Db = prisma
): Promise<string | null> {
  const row = await db.ingredientTypeDict.findUnique({
    where: { name },
    select: { domain: true, isActive: true },
  });
  if (row && row.domain === domain) {
    return row.isActive ? null : `类型「${name}」已停用，请先在设置-原料分类中启用`;
  }
  return `类型「${name}」不存在，请先在设置-原料分类中维护`;
}

/**
 * 更新写校验：允许保持现值（含字典已删除/停用的存量值），否则须命中该域字典行
 * （任意状态，避免停用行无法保存其他字段）。
 */
export async function validateTypeForUpdate(
  domain: IngredientTypeDomain,
  name: string,
  current: string | null | undefined,
  db: Db = prisma
): Promise<string | null> {
  if (name === current) return null;
  const row = await db.ingredientTypeDict.findUnique({
    where: { name },
    select: { domain: true },
  });
  if (row && row.domain === domain) return null;
  return `类型「${name}」不存在，请先在设置-原料分类中维护`;
}
