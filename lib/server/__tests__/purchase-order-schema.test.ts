import {
  createPurchaseOrderSchema,
  deletePurchaseOrderSchema,
  purchaseOrderExportQuerySchema,
  purchaseOrderQuerySchema,
  purchaseOrderSummaryQuerySchema,
  restorePurchaseOrderSchema,
} from "@/lib/server/schemas/purchase-order";

const validOrder = {
  purchaseDate: "2026-12-07",
  storeId: 1,
  supplierId: 2,
  items: [{ ingredientId: 3, expenseCategory: "每日鲜采", qty: 2, amount: 10 }],
};

describe("purchase order schemas", () => {
  it("拒绝不存在的日历日期", () => {
    expect(createPurchaseOrderSchema.safeParse({ ...validOrder, purchaseDate: "2026-02-30" }).success).toBe(false);
  });

  it("拒绝开始日期晚于结束日期的查询", () => {
    expect(purchaseOrderQuerySchema.safeParse({ startDate: "2026-12-07", endDate: "2026-12-06" }).success).toBe(false);
    expect(purchaseOrderSummaryQuerySchema.safeParse({ startDate: "2026-12-07", endDate: "2026-12-06" }).success).toBe(false);
    expect(purchaseOrderExportQuerySchema.safeParse({ startDate: "2026-12-07", endDate: "2026-12-06" }).success).toBe(false);
  });

  it("采购明细必须填写单价或金额", () => {
    expect(createPurchaseOrderSchema.safeParse({
      ...validOrder,
      items: [{ ingredientId: 3, expenseCategory: "每日鲜采", qty: 2 }],
    }).success).toBe(false);
  });

  it("忽略客户端传入的规格与单位，规格由食材档案锁定", () => {
    const result = createPurchaseOrderSchema.parse({
      ...validOrder,
      items: [{
        ingredientId: 3,
        expenseCategory: "每日鲜采",
        qty: 2,
        amount: 10,
        spec: "1斤/袋",
        purchaseUnit: "袋",
        stockUnit: "斤",
      }],
    });
    expect(result.items[0]).not.toHaveProperty("spec");
    expect(result.items[0]).not.toHaveProperty("purchaseUnit");
    expect(result.items[0]).not.toHaveProperty("stockUnit");
  });

  it("汇总默认只统计正常采购单", () => {
    const result = purchaseOrderSummaryQuerySchema.parse({ startDate: "2026-12-01", endDate: "2026-12-07" });
    expect(result.status).toBe("正常");
  });

  it("导出支持沿用当前列表的关键词", () => {
    const result = purchaseOrderExportQuerySchema.parse({ q: "土豆", preview: "1" });
    expect(result.q).toBe("土豆");
    expect(result.preview).toBe("1");
  });

  it("撤销作废和删除必须填写原因与版本", () => {
    expect(restorePurchaseOrderSchema.safeParse({ reason: "误操作", version: 2 }).success).toBe(true);
    expect(restorePurchaseOrderSchema.safeParse({ reason: "", version: 2 }).success).toBe(false);
    expect(deletePurchaseOrderSchema.safeParse({ reason: "重复录入", version: 3 }).success).toBe(true);
    expect(deletePurchaseOrderSchema.safeParse({ reason: "重复录入" }).success).toBe(false);
  });

  it("校验失败返回可读中文提示", () => {
    const emptyItems = createPurchaseOrderSchema.safeParse({ ...validOrder, items: [] });
    expect(emptyItems.success).toBe(false);
    if (!emptyItems.success) {
      expect(emptyItems.error.issues[0].message).toBe("请至少添加一条采购明细");
    }

    const zeroQty = createPurchaseOrderSchema.safeParse({
      ...validOrder,
      items: [{ ingredientId: 3, expenseCategory: "每日鲜采", qty: 0, amount: 0 }],
    });
    expect(zeroQty.success).toBe(false);
    if (!zeroQty.success) {
      expect(zeroQty.error.issues[0].message).toBe("采购数量必须大于 0");
    }
  });
});
