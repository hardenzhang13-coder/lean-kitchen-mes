import { prisma } from "@/lib/server/prisma";
import { checkDuplicateName } from "@/lib/server/duplicate-check";
import { validateCategoryAssignment } from "@/lib/server/category-validate";
import { resolveAssignableL1 } from "@/lib/server/ingredient-type-utils";
import { ingredientKindLabel, typeDomainForKind } from "@/lib/shared/ingredient-type";
import { createIngredientSchema, updateIngredientSchema } from "@/lib/server/schemas/ingredient";
import { calcPricePerJin } from "@/lib/shared/spec-parser";
import { getJinFactors } from "@/lib/server/unit-factors";
import { nextCode } from "@/lib/shared/code-gen";
import { issuesFromZodError, type ValidationIssue } from "@/lib/server/validation-issues";

export interface IngredientServiceLogEntry {
  action: string;
  entity: string;
  entityId?: number;
  description?: string;
}

export type IngredientServiceLog = (entry: IngredientServiceLogEntry) => Promise<void>;

export class IngredientServiceError extends Error {
  constructor(
    message: string,
    public readonly status = 400,
    public readonly code = "INGREDIENT_ERROR",
    public readonly field?: string,
    public readonly issues?: ValidationIssue[]
  ) {
    super(message);
    this.name = "IngredientServiceError";
  }
}

export async function createIngredientRecord(
  input: unknown,
  log?: IngredientServiceLog,
  options?: { skipDuplicateCheck?: boolean }
) {
  const validation = createIngredientSchema.safeParse(input);
  if (!validation.success) {
    const issue = validation.error.issues[0];
    throw new IngredientServiceError(
      issue?.message ?? "输入校验失败",
      400,
      "VALIDATION_FAILED",
      issue?.path.map(String).join("."),
      issuesFromZodError(validation.error)
    );
  }
  const data = validation.data;
  if (!options?.skipDuplicateCheck) {
    const dup = await checkDuplicateName(data.name);
    if (dup.exists) throw new IngredientServiceError("食材名称已存在", 400, "DUPLICATE_NAME", "name");
  }

  const finalL2Code = data.kind === "food" ? data.l2Code?.trim() || null : null;
  const finalL3Code = data.kind === "food" ? data.l3Code?.trim() || null : null;
  if (data.kind === "food" && !finalL2Code) {
    throw new IngredientServiceError("食材必须选择二级分类", 400, "MISSING_CATEGORY", "l2Code");
  }
  if (data.kind === "food") {
    const categoryCheck = await validateCategoryAssignment(finalL2Code, finalL3Code, "food");
    if (!categoryCheck.ok) {
      throw new IngredientServiceError(categoryCheck.error ?? "分类不合法", 400, "INVALID_CATEGORY", finalL3Code ? "l3Code" : "l2Code");
    }
  }

  const typeDomain = typeDomainForKind(data.kind);
  let finalSeasoningType: string | null = null;
  let finalTypeL1Id: number | null = null;
  if (typeDomain) {
    if (!data.typeL1Id) throw new IngredientServiceError("调味品/香料必须选择一级分类", 400, "MISSING_TYPE", "typeL1Id");
    const resolved = await resolveAssignableL1(typeDomain, data.typeL1Id);
    if (!resolved.ok) throw new IngredientServiceError(resolved.error, 400, "INVALID_TYPE", "typeL1Id");
    finalTypeL1Id = resolved.row.id;
    finalSeasoningType = resolved.row.name;
  } else if (data.seasoningType) {
    throw new IngredientServiceError("食材不能设置调味品/香料分类", 400, "INVALID_FIELDS", "seasoningType");
  }

  const prefix = data.kind === "seasoning" ? "SEA" : data.kind === "spice" ? "SPI" : "ING";
  const last = await prisma.ingredient.findFirst({
    where: { code: { startsWith: `${prefix}-` } },
    orderBy: { code: "desc" },
    select: { code: true },
  });
  const code = nextCode(prefix, last?.code);
  const jinFactors = await getJinFactors();
  const pricePerJin = data.pricePerJin ?? calcPricePerJin(
    data.latestRefPrice ?? null,
    data.purchaseSpec ?? "",
    jinFactors,
    data.purchaseUnit
  );
  const row = await prisma.ingredient.create({
    data: {
      code,
      name: data.name,
      alias: data.alias ?? null,
      kind: data.kind,
      l2Code: finalL2Code,
      l3Code: finalL3Code,
      seasoningType: finalSeasoningType,
      ingredientTypeL1Id: finalTypeL1Id,
      purchaseUnit: data.purchaseUnit ?? null,
      stockUnit: data.stockUnit ?? null,
      unitsPerPurchase: data.unitsPerPurchase ?? 1,
      purchaseSpec: data.purchaseSpec ?? null,
      latestRefPrice: data.latestRefPrice ?? null,
      pricePerJin,
      yieldRate: data.yieldRate ?? null,
      defaultSupplierId: data.defaultSupplierId ?? null,
      season: data.season ?? "四季",
      storage: data.storage ?? "常温",
    },
    include: { ingredientTypeL1: true },
  });
  await log?.({
    action: "CREATE",
    entity: "Ingredient",
    entityId: row.id,
    description: `创建${ingredientKindLabel(row.kind)}: ${row.name}`,
  });
  return row;
}

export async function updateIngredientRecord(
  id: number,
  input: unknown,
  log?: IngredientServiceLog
) {
  const validation = updateIngredientSchema.safeParse(input);
  if (!validation.success) {
    const issue = validation.error.issues[0];
    throw new IngredientServiceError(
      issue?.message ?? "输入校验失败",
      400,
      "VALIDATION_FAILED",
      issue?.path.map(String).join("."),
      issuesFromZodError(validation.error)
    );
  }
  const data = validation.data;
  if (data.name !== undefined) {
    const dup = await checkDuplicateName(data.name, { excludeId: id });
    if (dup.exists) throw new IngredientServiceError("食材名称已存在", 400, "DUPLICATE_NAME", "name");
  }

  const existing = await prisma.ingredient.findFirst({ where: { id, deletedAt: null } });
  if (!existing) throw new IngredientServiceError("食材不存在或已删除", 404, "NOT_FOUND");

  const finalKind = data.kind ?? existing.kind;
  const kindChanged = finalKind !== existing.kind;
  const finalL2Code = finalKind !== "food"
    ? null
    : data.l2Code !== undefined
      ? data.l2Code?.trim() || null
      : kindChanged
        ? null
        : existing.l2Code;
  const finalL3Code = finalKind !== "food"
    ? null
    : data.l3Code !== undefined
      ? data.l3Code?.trim() || null
      : kindChanged || finalL2Code !== existing.l2Code
        ? null
        : existing.l3Code;
  const typeDomain = typeDomainForKind(finalKind);
  let finalSeasoningType: string | null = null;
  let finalTypeL1Id: number | null = null;
  if (typeDomain) {
    const requestedTypeL1Id = data.typeL1Id !== undefined ? data.typeL1Id : existing.ingredientTypeL1Id;
    if (!requestedTypeL1Id) throw new IngredientServiceError("调味品/香料必须选择一级分类", 400, "MISSING_TYPE", "typeL1Id");
    const resolved = await resolveAssignableL1(typeDomain, requestedTypeL1Id);
    if (!resolved.ok) throw new IngredientServiceError(resolved.error, 400, "INVALID_TYPE", "typeL1Id");
    finalTypeL1Id = resolved.row.id;
    finalSeasoningType = resolved.row.name;
  } else if (data.seasoningType) {
    throw new IngredientServiceError("食材不能设置调味品/香料分类", 400, "INVALID_FIELDS", "seasoningType");
  }
  if (finalKind === "food" && !finalL2Code) {
    throw new IngredientServiceError("食材必须选择二级分类", 400, "MISSING_CATEGORY", "l2Code");
  }
  if (finalKind === "food") {
    const categoryCheck = await validateCategoryAssignment(finalL2Code, finalL3Code, "food");
    if (!categoryCheck.ok) {
      throw new IngredientServiceError(categoryCheck.error ?? "分类不合法", 400, "INVALID_CATEGORY", finalL3Code ? "l3Code" : "l2Code");
    }
  }

  const categoryChanged = finalL2Code !== existing.l2Code;
  const seasoningTypeChanged = finalTypeL1Id !== (existing.ingredientTypeL1Id ?? null);
  if (seasoningTypeChanged) {
    const productCount = await prisma.seasoningProduct.count({
      where: { sourceIngredientId: id, deletedAt: null },
    });
    if (productCount > 0) {
      throw new IngredientServiceError(
        `该档案已有 ${productCount} 个转化产物，不能直接更换一级分类；请先调整或删除相关产物`,
        400,
        "TYPE_IN_USE",
        "typeL1Id"
      );
    }
  }

  const jinFactors = await getJinFactors();
  const result = await prisma.$transaction(async (tx) => {
    const row = await tx.ingredient.update({
      where: { id },
      data: {
        name: data.name ?? existing.name,
        alias: data.alias !== undefined ? data.alias || null : existing.alias,
        kind: finalKind,
        l2Code: finalL2Code,
        l3Code: finalL3Code,
        seasoningType: finalSeasoningType,
        ingredientTypeL1Id: finalTypeL1Id,
        purchaseUnit: data.purchaseUnit !== undefined ? data.purchaseUnit ?? null : existing.purchaseUnit,
        stockUnit: data.stockUnit !== undefined ? data.stockUnit ?? null : existing.stockUnit,
        unitsPerPurchase: data.unitsPerPurchase ?? existing.unitsPerPurchase,
        purchaseSpec: data.purchaseSpec !== undefined ? data.purchaseSpec || null : existing.purchaseSpec,
        latestRefPrice: data.latestRefPrice !== undefined ? data.latestRefPrice ?? null : existing.latestRefPrice,
        yieldRate: data.yieldRate !== undefined ? data.yieldRate ?? null : existing.yieldRate,
        defaultSupplierId: data.defaultSupplierId !== undefined ? data.defaultSupplierId ?? null : existing.defaultSupplierId,
        pricePerJin: data.pricePerJin !== undefined
          ? data.pricePerJin ?? null
          : calcPricePerJin(
              data.latestRefPrice !== undefined ? data.latestRefPrice : existing.latestRefPrice,
              data.purchaseSpec !== undefined ? data.purchaseSpec : existing.purchaseSpec,
              jinFactors,
              data.purchaseUnit !== undefined ? data.purchaseUnit : existing.purchaseUnit
            ),
        season: data.season !== undefined ? data.season || "四季" : existing.season,
        storage: data.storage !== undefined ? data.storage || "常温" : existing.storage,
      },
    });
    let syncedNetCount = 0;
    if (categoryChanged && finalKind === "food" && finalL2Code != null) {
      const synced = await tx.netIngredient.updateMany({
        where: { sourceIngredientId: id, deletedAt: null },
        data: { l2Code: finalL2Code, l3Code: null },
      });
      syncedNetCount = synced.count;
    }
    return { row, syncedNetCount };
  });
  await log?.({
    action: "UPDATE",
    entity: "Ingredient",
    entityId: result.row.id,
    description:
      `更新${ingredientKindLabel(result.row.kind)}: ${result.row.name}` +
      (result.syncedNetCount > 0 ? `；级联更新 ${result.syncedNetCount} 个净料分类` : ""),
  });
  return prisma.ingredient.findUnique({
    where: { id: result.row.id },
    include: { ingredientTypeL1: true },
  });
}
