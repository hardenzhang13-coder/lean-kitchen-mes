import type { Prisma } from "@prisma/client";

type PurchaseOrderWithItems = Prisma.PurchaseOrderGetPayload<{
  include: { items: true };
}>;

type PurchaseOrderItemRecord = PurchaseOrderWithItems["items"][number];

function toNumberOrNull(value: Prisma.Decimal | null): number | null {
  return value == null ? null : Number(value);
}

export function serializePurchaseOrderItem(item: PurchaseOrderItemRecord) {
  return {
    id: item.id,
    orderId: item.orderId,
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
    stockQtyPerPurchase: toNumberOrNull(item.stockQtyPerPurchase),
    stockQty: toNumberOrNull(item.stockQty),
    gramsPerStockUnit: toNumberOrNull(item.gramsPerStockUnit),
    totalGrams: toNumberOrNull(item.totalGrams),
    conversionNote: item.conversionNote,
    remark: item.remark,
    sortOrder: item.sortOrder,
  };
}

export function serializePurchaseOrder(order: PurchaseOrderWithItems) {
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
    createdById: order.createdById,
    updatedById: order.updatedById,
    voidedById: order.voidedById,
    createdAt: order.createdAt.toISOString(),
    updatedAt: order.updatedAt.toISOString(),
    deletedAt: order.deletedAt?.toISOString() ?? null,
    items: order.items.map(serializePurchaseOrderItem),
  };
}
