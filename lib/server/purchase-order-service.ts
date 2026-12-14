import type { Prisma, PrismaClient } from "@prisma/client";
import type { z } from "zod";
import { prisma } from "@/lib/server/prisma";
import { PURCHASE_ORDER_STATUS, type PurchaseRevisionAction } from "@/lib/shared/purchase";
import type {
  createPurchaseOrderSchema,
  updatePurchaseOrderSchema,
  voidPurchaseOrderSchema,
  restorePurchaseOrderSchema,
  deletePurchaseOrderSchema,
} from "@/lib/server/schemas/purchase-order";
import {
  buildPurchaseOrderItems,
  generatePurchaseOrderCode,
  isUniqueFieldError,
  PurchaseOrderValidationError,
} from "@/lib/server/purchase-order-utils";

type Database = PrismaClient | Prisma.TransactionClient;
type Actor = { userId: number; username: string; name?: string | null };
type CreateInput = z.infer<typeof createPurchaseOrderSchema>;
type UpdateInput = z.infer<typeof updatePurchaseOrderSchema>;
type VoidInput = z.infer<typeof voidPurchaseOrderSchema>;
type RestoreInput = z.infer<typeof restorePurchaseOrderSchema>;
type DeleteInput = z.infer<typeof deletePurchaseOrderSchema>;
type OrderWithItems = Prisma.PurchaseOrderGetPayload<{ include: { items: true } }>;

export class PurchaseOrderConflictError extends Error {
  constructor(message = "采购单已被其他人修改，请刷新后重试") {
    super(message);
    this.name = "PurchaseOrderConflictError";
  }
}

export function buildPurchaseOrderSnapshot(order: OrderWithItems) {
  return {
    id: order.id,
    code: order.code,
    purchaseDate: order.purchaseDate.toISOString().slice(0, 10),
    storeId: order.storeId,
    storeName: order.storeName,
    supplierId: order.supplierId,
    supplierName: order.supplierName,
    documentNo: order.documentNo,
    purchaserName: order.purchaserName,
    payerName: order.payerName,
    remark: order.remark,
    status: order.status,
    totalAmount: Number(order.totalAmount),
    itemCount: order.itemCount,
    version: order.version,
    voidedReason: order.voidedReason,
    voidedAt: order.voidedAt?.toISOString() ?? null,
    items: order.items.map((item) => ({
      id: item.id,
      ingredientId: item.ingredientId,
      ingredientName: item.ingredientName,
      ingredientKind: item.ingredientKind,
      ingredientCategory: item.ingredientCategory,
      brand: item.brand,
      expenseCategory: item.expenseCategory,
      spec: item.spec,
      qty: Number(item.qty),
      purchaseUnit: item.purchaseUnit,
      unitPrice: Number(item.unitPrice),
      amount: Number(item.amount),
      stockUnit: item.stockUnit,
      stockQtyPerPurchase: item.stockQtyPerPurchase == null ? null : Number(item.stockQtyPerPurchase),
      stockQty: item.stockQty == null ? null : Number(item.stockQty),
      gramsPerStockUnit: item.gramsPerStockUnit == null ? null : Number(item.gramsPerStockUnit),
      totalGrams: item.totalGrams == null ? null : Number(item.totalGrams),
      remark: item.remark,
      sortOrder: item.sortOrder,
    })),
  };
}

async function writeRevision(
  db: Database,
  order: OrderWithItems,
  actor: Actor,
  action: PurchaseRevisionAction,
  reason?: string
) {
  await db.purchaseOrderRevision.create({
    data: {
      orderId: order.id,
      version: order.version,
      action,
      snapshot: buildPurchaseOrderSnapshot(order),
      actorUserId: actor.userId,
      actorName: actor.name?.trim() || actor.username,
      reason: reason ?? null,
    },
  });
}

async function validateReferences(db: Database, storeId: number, supplierId: number) {
  const [store, supplier] = await Promise.all([
    db.store.findFirst({ where: { id: storeId, deletedAt: null, isActive: true } }),
    db.supplier.findUnique({ where: { id: supplierId } }),
  ]);
  if (!store) throw new PurchaseOrderValidationError("门店不存在或已停用");
  if (!supplier) throw new PurchaseOrderValidationError("供应商不存在");
  return { store, supplier };
}

export async function createPurchaseOrder(input: CreateInput, actor: Actor) {
  const create = () => prismaTransaction(async (tx) => {
    const { store, supplier } = await validateReferences(tx, input.storeId, input.supplierId);
    const { items, totalAmount } = await buildPurchaseOrderItems(tx, input.items);
    const code = await generatePurchaseOrderCode(tx);
    const order = await tx.purchaseOrder.create({
      data: {
        code,
        purchaseDate: new Date(`${input.purchaseDate}T00:00:00.000Z`),
        storeId: store.id,
        storeName: store.name,
        supplierId: supplier.id,
        supplierName: supplier.name,
        documentNo: input.documentNo || null,
        purchaserName: input.purchaserName || null,
        payerName: input.payerName || null,
        remark: input.remark || null,
        totalAmount,
        itemCount: items.length,
        createdById: actor.userId,
        updatedById: actor.userId,
        items: { create: items },
      },
      include: { items: true },
    });
    await writeRevision(tx, order, actor, "CREATE");
    return order;
  });

  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      return await create();
    } catch (error) {
      if (attempt < 2 && isUniqueFieldError(error, "code")) continue;
      throw error;
    }
  }
  throw new PurchaseOrderValidationError("采购单编号生成失败，请重试");
}

export async function updatePurchaseOrder(id: number, input: UpdateInput, actor: Actor) {
  return prismaTransaction(async (tx) => {
    const existing = await tx.purchaseOrder.findFirst({
      where: { id, deletedAt: null },
      include: { items: true },
    });
    if (!existing) throw new PurchaseOrderValidationError("采购单不存在");
    if (existing.status !== PURCHASE_ORDER_STATUS.NORMAL) throw new PurchaseOrderValidationError("已作废采购单不可编辑");
    if (existing.version !== input.version) throw new PurchaseOrderConflictError();

    const { store, supplier } = await validateReferences(tx, input.storeId, input.supplierId);
    const { items, totalAmount } = await buildPurchaseOrderItems(tx, input.items);
    await tx.purchaseOrder.update({
      where: { id: existing.id, version: existing.version },
      data: {
        purchaseDate: new Date(`${input.purchaseDate}T00:00:00.000Z`),
        storeId: store.id,
        storeName: store.name,
        supplierId: supplier.id,
        supplierName: supplier.name,
        documentNo: input.documentNo || null,
        purchaserName: input.purchaserName || null,
        payerName: input.payerName || null,
        remark: input.remark || null,
        totalAmount,
        itemCount: items.length,
        version: { increment: 1 },
        updatedById: actor.userId,
        items: { deleteMany: {}, create: items },
      },
    });
    const updated = await tx.purchaseOrder.findUniqueOrThrow({
      where: { id: existing.id },
      include: { items: true },
    });
    await writeRevision(tx, updated, actor, "UPDATE");
    return updated;
  });
}

export async function voidPurchaseOrder(id: number, input: VoidInput, actor: Actor) {
  return prismaTransaction(async (tx) => {
    const existing = await tx.purchaseOrder.findFirst({
      where: { id, deletedAt: null },
      include: { items: true },
    });
    if (!existing) throw new PurchaseOrderValidationError("采购单不存在");
    if (existing.status === PURCHASE_ORDER_STATUS.VOIDED) throw new PurchaseOrderValidationError("采购单已作废");
    if (existing.version !== input.version) throw new PurchaseOrderConflictError();

    await tx.purchaseOrder.update({
      where: { id: existing.id, version: existing.version },
      data: {
        status: PURCHASE_ORDER_STATUS.VOIDED,
        voidedReason: input.reason,
        voidedAt: new Date(),
        voidedById: actor.userId,
        updatedById: actor.userId,
        version: { increment: 1 },
      },
    });
    const updated = await tx.purchaseOrder.findUniqueOrThrow({
      where: { id: existing.id },
      include: { items: true },
    });
    await writeRevision(tx, updated, actor, "VOID", input.reason);
    return updated;
  });
}

export async function restorePurchaseOrder(id: number, input: RestoreInput, actor: Actor) {
  return prismaTransaction(async (tx) => {
    const existing = await tx.purchaseOrder.findFirst({
      where: { id, deletedAt: null },
      include: { items: true },
    });
    if (!existing) throw new PurchaseOrderValidationError("采购单不存在");
    if (existing.status !== PURCHASE_ORDER_STATUS.VOIDED) throw new PurchaseOrderValidationError("仅已作废采购单可撤销作废");
    if (existing.version !== input.version) throw new PurchaseOrderConflictError();

    await tx.purchaseOrder.update({
      where: { id: existing.id, version: existing.version },
      data: {
        status: PURCHASE_ORDER_STATUS.NORMAL,
        voidedReason: null,
        voidedAt: null,
        voidedById: null,
        version: { increment: 1 },
        updatedById: actor.userId,
      },
    });
    const updated = await tx.purchaseOrder.findUniqueOrThrow({
      where: { id: existing.id },
      include: { items: true },
    });
    await writeRevision(tx, updated, actor, "RESTORE", input.reason);
    return updated;
  });
}

export async function deletePurchaseOrder(id: number, input: DeleteInput, actor: Actor) {
  return prismaTransaction(async (tx) => {
    const existing = await tx.purchaseOrder.findFirst({
      where: { id, deletedAt: null },
      include: { items: true },
    });
    if (!existing) throw new PurchaseOrderValidationError("采购单不存在");
    if (existing.status !== PURCHASE_ORDER_STATUS.VOIDED) throw new PurchaseOrderValidationError("请先作废采购单后再删除");
    if (existing.version !== input.version) throw new PurchaseOrderConflictError();

    await tx.purchaseOrder.update({
      where: { id: existing.id, version: existing.version },
      data: {
        deletedAt: new Date(),
        version: { increment: 1 },
        updatedById: actor.userId,
      },
    });
    const updated = await tx.purchaseOrder.findUniqueOrThrow({
      where: { id: existing.id },
      include: { items: true },
    });
    await writeRevision(tx, updated, actor, "DELETE", input.reason);
    return updated;
  });
}

async function prismaTransaction<T>(work: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
  return prisma.$transaction(work);
}
