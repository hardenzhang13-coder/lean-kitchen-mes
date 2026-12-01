import type { Prisma, PrismaClient } from "@prisma/client";

import { prisma } from "@/lib/server/prisma";
import { parseCodeSuffix } from "@/lib/shared/code-gen";
import type { IngredientTypeDomain } from "@/lib/shared/ingredient-type";

type Db = PrismaClient | Prisma.TransactionClient;

const L1_PREFIX: Record<IngredientTypeDomain, string> = {
  seasoning: "SEA",
  spice: "SPI",
};

export async function nextIngredientTypeL1Code(
  domain: IngredientTypeDomain,
  db: Db = prisma
): Promise<string> {
  const prefix = L1_PREFIX[domain];
  const last = await db.ingredientTypeL1.findFirst({
    where: {
      domain,
      code: { startsWith: `${prefix}-` },
    },
    orderBy: { code: "desc" },
    select: { code: true },
  });
  const seq = last?.code ? parseCodeSuffix(last.code) + 1 : 1;
  return `${prefix}-${String(seq).padStart(2, "0")}`;
}

export async function nextIngredientTypeL2Code(
  parentId: number,
  parentCode: string,
  db: Db = prisma
): Promise<string> {
  const last = await db.ingredientTypeL2.findFirst({
    where: {
      parentId,
      code: { startsWith: `${parentCode}-` },
    },
    orderBy: { code: "desc" },
    select: { code: true },
  });
  const seq = last?.code ? parseCodeSuffix(last.code) + 1 : 1;
  return `${parentCode}-${String(seq).padStart(3, "0")}`;
}
