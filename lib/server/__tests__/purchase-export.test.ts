import { prisma } from "@/lib/server/prisma";
import { buildPurchaseOrderExport } from "@/lib/server/purchase-export";
import { purchaseOrderExportQuerySchema } from "@/lib/server/schemas/purchase-order";

jest.mock("@/lib/server/prisma", () => ({
  prisma: {
    purchaseOrderItem: { findMany: jest.fn() },
  },
}));

const mockedFindMany = prisma.purchaseOrderItem.findMany as jest.Mock;

describe("purchase export", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockedFindMany.mockResolvedValue([{
      orderId: 1,
      ingredientName: "=1+1",
      expenseCategory: "每日鲜采",
      spec: "散称",
      qty: 1,
      purchaseUnit: "斤",
      unitPrice: 2,
      amount: 2,
      stockUnit: "斤",
      stockQty: 1,
      totalGrams: 500,
      order: {
        purchaseDate: new Date("2026-12-07T00:00:00.000Z"),
        storeName: "示例门店",
        supplierName: "示例供应商",
        code: "PO-0001",
        payerName: null,
        purchaserName: null,
        createdBy: null,
        status: "正常",
      },
    }]);
  });

  it("CSV 对公式注入内容加安全前缀", async () => {
    const query = purchaseOrderExportQuerySchema.parse({ type: "detail", status: "normal" });
    const result = await buildPurchaseOrderExport(query);
    expect(result.csv).toContain("'=1+1");
  });

  it("订单汇总只统计命中明细", async () => {
    const query = purchaseOrderExportQuerySchema.parse({ type: "order", status: "normal" });
    const result = await buildPurchaseOrderExport(query);
    expect(result.headers).toContain("命中明细数");
    expect(result.data[0]).toContain(1);
    expect(result.totalAmount).toBe(2);
  });
});
