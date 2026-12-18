import { Prisma } from "@prisma/client";
import { serializePurchaseOrder, serializePurchaseOrderItem } from "@/lib/server/purchase-order-serializer";

const item = {
  id: 11,
  orderId: 1,
  ingredientId: 3,
  ingredientName: "土豆",
  ingredientKind: "food",
  ingredientCategory: "VEG-LEF",
  brand: null,
  expenseCategory: "每日鲜采",
  spec: "散称",
  qty: new Prisma.Decimal("2.500"),
  purchaseUnit: "斤",
  unitPrice: new Prisma.Decimal("3.2500"),
  amount: new Prisma.Decimal("8.13"),
  stockUnit: "斤",
  stockQtyPerPurchase: new Prisma.Decimal("1.0000"),
  stockQty: new Prisma.Decimal("2.500"),
  gramsPerStockUnit: new Prisma.Decimal("500.00"),
  totalGrams: new Prisma.Decimal("1250.00"),
  conversionNote: null,
  remark: null,
  sortOrder: 0,
  createdAt: new Date("2026-12-17T00:00:00.000Z"),
  updatedAt: new Date("2026-12-17T00:00:00.000Z"),
};

describe("purchase order serializer", () => {
  it("将采购明细 Decimal 字段稳定序列化为 number", () => {
    const result = serializePurchaseOrderItem(item);
    expect(result).toMatchObject({
      qty: 2.5,
      unitPrice: 3.25,
      amount: 8.13,
      stockQtyPerPurchase: 1,
      stockQty: 2.5,
      gramsPerStockUnit: 500,
      totalGrams: 1250,
    });
  });

  it("将可空换算字段保留为 null", () => {
    const result = serializePurchaseOrderItem({
      ...item,
      stockQtyPerPurchase: null,
      stockQty: null,
      gramsPerStockUnit: null,
      totalGrams: null,
    });
    expect(result).toMatchObject({
      stockQtyPerPurchase: null,
      stockQty: null,
      gramsPerStockUnit: null,
      totalGrams: null,
    });
  });

  it("采购单日期、金额和明细使用同一 JSON 契约", () => {
    const result = serializePurchaseOrder({
      id: 1,
      code: "PO-0001",
      purchaseDate: new Date("2026-12-17T00:00:00.000Z"),
      storeId: 1,
      storeName: "门店",
      supplierId: 2,
      supplierName: "供应商",
      documentNo: null,
      purchaserName: null,
      payerName: null,
      remark: null,
      status: "正常",
      totalAmount: new Prisma.Decimal("8.13"),
      itemCount: 1,
      version: 2,
      voidedReason: null,
      voidedAt: null,
      createdById: 1,
      updatedById: 1,
      voidedById: null,
      createdAt: new Date("2026-12-17T00:00:00.000Z"),
      updatedAt: new Date("2026-12-17T00:00:00.000Z"),
      deletedAt: null,
      items: [item],
    });
    expect(result).toMatchObject({
      purchaseDate: "2026-12-17",
      totalAmount: 8.13,
      version: 2,
      items: [{ qty: 2.5, unitPrice: 3.25, amount: 8.13 }],
    });
  });
});
