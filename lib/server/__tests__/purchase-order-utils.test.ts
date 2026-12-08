import type { PrismaClient } from "@prisma/client";
import {
  buildPurchaseOrderItems,
  buildPurchaseOrderWhere,
  buildPurchaseOrderItemWhere,
  generatePurchaseOrderCode,
  PurchaseOrderValidationError,
} from "@/lib/server/purchase-order-utils";

function createDb(ingredientOverrides: Record<string, unknown> = {}) {
  return {
    ingredient: {
      findMany: jest.fn().mockResolvedValue([{
        id: 1,
        name: "土豆",
        alias: "土豆别名",
        kind: "food",
        l2Code: "VEG-01",
        ingredientTypeL1: null,
        purchaseSpec: "5斤/袋",
        purchaseUnit: "袋",
        stockUnit: "斤",
        ...ingredientOverrides,
      }]),
    },
    unit: {
      findMany: jest.fn().mockResolvedValue([
        { name: "斤", gramsPerUnit: 500 },
        { name: "克", gramsPerUnit: 1 },
      ]),
    },
  } as unknown as PrismaClient;
}

describe("purchase order utils", () => {
  it("规格、采购单位和入库单位均从食材档案派生", async () => {
    const result = await buildPurchaseOrderItems(createDb(), [{
      ingredientId: 1,
      expenseCategory: "每日鲜采",
      qty: 2,
      amount: 10,
    }]);

    expect(result.totalAmount).toBe(10);
    expect(result.items[0]).toMatchObject({
      ingredientName: "土豆",
      spec: "5斤/袋",
      purchaseUnit: "袋",
      stockUnit: "斤",
      stockQtyPerPurchase: 5,
      stockQty: 10,
      gramsPerStockUnit: 500,
      totalGrams: 5000,
      unitPrice: 5,
      amount: 10,
      brand: null,
    });
  });

  it("品牌只取采购行输入，不把食材别名当品牌", async () => {
    const result = await buildPurchaseOrderItems(createDb(), [{
      ingredientId: 1,
      expenseCategory: "每日鲜采",
      qty: 1,
      unitPrice: 8,
      brand: "正品牌",
    }]);
    expect(result.items[0].brand).toBe("正品牌");
  });

  it("单价与金额同时传入时必须一致", async () => {
    await expect(buildPurchaseOrderItems(createDb(), [{
      ingredientId: 1,
      expenseCategory: "每日鲜采",
      qty: 2,
      unitPrice: 5,
      amount: 11,
    }])).rejects.toThrow("单价与金额不一致");
  });

  it("食材缺失或规格无法解析时拒绝保存", async () => {
    await expect(buildPurchaseOrderItems(createDb(), [{
      ingredientId: 999,
      expenseCategory: "每日鲜采",
      qty: 1,
      amount: 1,
    }])).rejects.toBeInstanceOf(PurchaseOrderValidationError);

    await expect(buildPurchaseOrderItems(createDb({ purchaseSpec: "无法解析" }), [{
      ingredientId: 1,
      expenseCategory: "每日鲜采",
      qty: 1,
      amount: 1,
    }])).rejects.toBeInstanceOf(PurchaseOrderValidationError);
  });

  it("列表筛选支持日期、状态、类别与关键词", () => {
    const where = buildPurchaseOrderWhere({
      startDate: "2026-12-01",
      endDate: "2026-12-07",
      status: "正常",
      category: "每日鲜采",
      q: "土豆",
    });
    expect(where.deletedAt).toBeNull();
    expect(where.status).toBe("正常");
    expect(where.purchaseDate).toMatchObject({
      gte: new Date("2026-12-01T00:00:00.000Z"),
      lte: new Date("2026-12-07T23:59:59.999Z"),
    });
    expect(where.items).toEqual({ some: { expenseCategory: "每日鲜采" } });
    expect(where.OR).toEqual(expect.arrayContaining([
      { items: { some: { ingredientName: { contains: "土豆" } } } },
    ]));
  });

  it("明细分筛把类别与食材关键词下推到明细，单据头关键词保留整单", () => {
    const where = buildPurchaseOrderItemWhere({ category: "调味品", q: "土豆" });
    expect(where.order).toEqual({ is: { deletedAt: null } });
    expect(where.AND).toEqual(expect.arrayContaining([
      { expenseCategory: "调味品" },
      { OR: expect.arrayContaining([{ ingredientName: { contains: "土豆" } }]) },
    ]));
  });

  it("采购单编号按最新记录生成，避免字符串排序在四位序号后失效", async () => {
    const db = {
      purchaseOrder: { findFirst: jest.fn().mockResolvedValue({ code: "PO-9999" }) },
    } as unknown as PrismaClient;
    await expect(generatePurchaseOrderCode(db)).resolves.toBe("PO-10000");
    expect(db.purchaseOrder.findFirst).toHaveBeenCalledWith(expect.objectContaining({ orderBy: { id: "desc" } }));
  });
});
