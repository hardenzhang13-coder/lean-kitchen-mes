import { Prisma, type PrismaClient } from "@prisma/client";
import { z } from "zod";
import { nextCode } from "@/lib/shared/code-gen";
import { resolvePurchaseSpec } from "@/lib/shared/spec-parser";
import { getGramFactors } from "@/lib/server/unit-factors";
import type { purchaseOrderItemSchema } from "@/lib/server/schemas/purchase-order";
import type { purchaseOrderFilterSchema } from "@/lib/server/schemas/purchase-order";

type PurchaseOrderItemInput = z.infer<typeof purchaseOrderItemSchema>;
type Database = PrismaClient | Prisma.TransactionClient;

export class PurchaseOrderValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PurchaseOrderValidationError";
  }
}

const round2 = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;

export function isUniqueFieldError(err: unknown, field: string): boolean {
  if (!(err instanceof Prisma.PrismaClientKnownRequestError) || err.code !== "P2002") {
    return false;
  }
  const target = err.meta?.target;
  if (Array.isArray(target)) return target.includes(field);
  return typeof target === "string" && target.includes(field);
}

export function isRecordNotFoundError(err: unknown): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2025";
}

export async function generatePurchaseOrderCode(db: Database) {
  const last = await db.purchaseOrder.findFirst({
    orderBy: { id: "desc" },
    select: { code: true },
  });
  return nextCode("PO", last?.code);
}

export async function buildPurchaseOrderItems(db: Database, inputs: PurchaseOrderItemInput[]) {
  const ingredientIds = [...new Set(inputs.map((item) => item.ingredientId))];
  const [ingredients, gramFactors] = await Promise.all([
    db.ingredient.findMany({
      where: { id: { in: ingredientIds }, deletedAt: null },
      include: {
        ingredientTypeL1: { select: { name: true } },
      },
    }),
    getGramFactors(db),
  ]);
  const ingredientMap = new Map(ingredients.map((ingredient) => [ingredient.id, ingredient]));

  const items = inputs.map((input, index) => {
    const ingredient = ingredientMap.get(input.ingredientId);
    if (!ingredient) {
      throw new PurchaseOrderValidationError(`第 ${index + 1} 行食材不存在或已删除`);
    }

    const spec = ingredient.purchaseSpec?.trim() || "";
    const purchaseUnit = ingredient.purchaseUnit?.trim() || "";
    const stockUnit = ingredient.stockUnit?.trim() || "";
    if (!spec) throw new PurchaseOrderValidationError(`第 ${index + 1} 行缺少采购规格`);
    if (!purchaseUnit) throw new PurchaseOrderValidationError(`第 ${index + 1} 行缺少采购单位`);
    if (!stockUnit) throw new PurchaseOrderValidationError(`第 ${index + 1} 行缺少入库单位`);

    const conversion = resolvePurchaseSpec({
      spec,
      purchaseUnit,
      stockUnit,
      gramFactors,
    });
    if (conversion.stockQtyPerPurchase == null) {
      throw new PurchaseOrderValidationError(`第 ${index + 1} 行${conversion.note}`);
    }

    const amountFromUnitPrice = input.unitPrice != null ? round2(input.qty * input.unitPrice) : null;
    const amount = round2(input.amount ?? amountFromUnitPrice ?? 0);
    if (input.amount != null && amountFromUnitPrice != null && Math.abs(amountFromUnitPrice - amount) > 0.01) {
      throw new PurchaseOrderValidationError(`第 ${index + 1} 行单价与金额不一致`);
    }
    const unitPrice = round2(input.unitPrice ?? (input.qty > 0 ? amount / input.qty : 0));
    const stockQty = round2(input.qty * conversion.stockQtyPerPurchase);
    const totalGrams = conversion.gramsPerStockUnit != null
      ? round2(stockQty * conversion.gramsPerStockUnit)
      : null;
    const ingredientCategory = ingredient.kind === "food"
      ? ingredient.l2Code
      : ingredient.ingredientTypeL1?.name ?? null;

    return {
      ingredientId: ingredient.id,
      ingredientName: ingredient.name,
      ingredientKind: ingredient.kind,
      ingredientCategory,
      brand: input.brand?.trim() || null,
      expenseCategory: input.expenseCategory,
      spec,
      qty: input.qty,
      purchaseUnit,
      unitPrice,
      amount,
      stockUnit: conversion.stockUnit,
      stockQtyPerPurchase: conversion.stockQtyPerPurchase,
      stockQty,
      gramsPerStockUnit: conversion.gramsPerStockUnit,
      totalGrams,
      conversionNote: conversion.confidence === "high" ? conversion.note : `${conversion.note}；请人工核对`,
      remark: input.remark?.trim() || null,
      sortOrder: index,
    };
  });

  return {
    items,
    totalAmount: round2(items.reduce((sum, item) => sum + item.amount, 0)),
  };
}

function buildPurchaseOrderHeaderWhere(
  query: z.infer<typeof purchaseOrderFilterSchema>
): Prisma.PurchaseOrderWhereInput {
  const where: Prisma.PurchaseOrderWhereInput = { deletedAt: null };
  if (query.startDate || query.endDate) {
    where.purchaseDate = {};
    if (query.startDate) where.purchaseDate.gte = new Date(`${query.startDate}T00:00:00.000Z`);
    if (query.endDate) where.purchaseDate.lte = new Date(`${query.endDate}T23:59:59.999Z`);
  }
  if (query.storeId) where.storeId = query.storeId;
  if (query.supplierId) where.supplierId = query.supplierId;
  if (query.status) where.status = query.status;
  if (query.q?.trim()) {
    const term = query.q.trim();
    where.OR = [
      { code: { contains: term } },
      { supplierName: { contains: term } },
      { documentNo: { contains: term } },
      { purchaserName: { contains: term } },
      { payerName: { contains: term } },
    ];
  }
  return where;
}

export function buildPurchaseOrderWhere(
  query: z.infer<typeof purchaseOrderFilterSchema>
): Prisma.PurchaseOrderWhereInput {
  const where = buildPurchaseOrderHeaderWhere(query);
  if (query.category) where.items = { some: { expenseCategory: query.category } };
  if (query.q?.trim()) {
    const term = query.q.trim();
    where.OR = [
      ...(where.OR ?? []),
      { items: { some: { ingredientName: { contains: term } } } },
      { items: { some: { brand: { contains: term } } } },
    ];
  }
  return where;
}

export function buildPurchaseOrderItemWhere(
  query: z.infer<typeof purchaseOrderFilterSchema>
): Prisma.PurchaseOrderItemWhereInput {
  const orderWhere = buildPurchaseOrderHeaderWhere({ ...query, q: undefined });
  const conditions: Prisma.PurchaseOrderItemWhereInput[] = [];
  if (query.category) conditions.push({ expenseCategory: query.category });
  if (query.q?.trim()) {
    const term = query.q.trim();
    const headerMatches = buildPurchaseOrderHeaderWhere({ ...query, category: undefined }).OR ?? [];
    conditions.push({
      OR: [
        { ingredientName: { contains: term } },
        { brand: { contains: term } },
        ...headerMatches.map((match) => ({ order: match })),
      ],
    });
  }
  return {
    order: { is: orderWhere },
    ...(conditions.length ? { AND: conditions } : {}),
  };
}

export function applyStoreScopeToPurchaseOrderItemWhere(
  where: Prisma.PurchaseOrderItemWhereInput,
  storeIds?: number[]
): Prisma.PurchaseOrderItemWhereInput {
  if (!storeIds) return where;
  const orderFilter = where.order;
  const existing = orderFilter && "is" in orderFilter && orderFilter.is ? orderFilter.is : {};
  return {
    ...where,
    order: { is: { ...existing, storeId: { in: storeIds } } },
  };
}
