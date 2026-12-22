import {
  diffPurchaseOrderRevisions,
  type PurchaseRevisionSnapshot,
} from "@/lib/shared/purchase-revision-diff";

const baseSnapshot: PurchaseRevisionSnapshot = {
  code: "PO-0001",
  purchaseDate: "2026-12-20",
  storeName: "总店",
  supplierName: "华东蔬菜",
  documentNo: "DN-100",
  purchaserName: "张师傅",
  payerName: "李会计",
  remark: "早市鲜菜",
  status: "正常",
  totalAmount: 50,
  itemCount: 2,
  version: 1,
  items: [
    {
      id: 1,
      ingredientId: 101,
      ingredientName: "土豆",
      expenseCategory: "每日鲜采",
      spec: "散称",
      qty: 10,
      purchaseUnit: "斤",
      unitPrice: 2,
      amount: 20,
    },
    {
      id: 2,
      ingredientId: 102,
      ingredientName: "青椒",
      expenseCategory: "每日鲜采",
      spec: "散称",
      qty: 5,
      purchaseUnit: "斤",
      unitPrice: 6,
      amount: 30,
    },
  ],
};

describe("diffPurchaseOrderRevisions", () => {
  it("首版无前版时返回初始快照标记，不产生虚假变更", () => {
    const diff = diffPurchaseOrderRevisions(baseSnapshot, null);
    expect(diff.isInitial).toBe(true);
    expect(diff.fromVersion).toBeNull();
    expect(diff.toVersion).toBe(1);
    expect(diff.headerChanges).toHaveLength(0);
    expect(diff.items.every((item) => item.kind === "unchanged")).toBe(true);
    expect(diff.summary.totalChangeCount).toBe(0);
  });

  it("单头变更与状态切换精确记录旧值与新值", () => {
    const nextSnapshot: PurchaseRevisionSnapshot = {
      ...baseSnapshot,
      supplierName: "城北农批",
      remark: "补送差价",
      status: "已作废",
      version: 2,
    };
    const diff = diffPurchaseOrderRevisions(nextSnapshot, baseSnapshot);
    expect(diff.isInitial).toBe(false);
    expect(diff.fromVersion).toBe(1);
    expect(diff.toVersion).toBe(2);
    expect(diff.headerChanges).toEqual([
      { key: "supplierName", label: "供应商", before: "华东蔬菜", after: "城北农批", format: "text" },
      { key: "remark", label: "备注", before: "早市鲜菜", after: "补送差价", format: "text" },
      { key: "status", label: "状态", before: "正常", after: "已作废", format: "status" },
    ]);
    expect(diff.summary.headerChangedCount).toBe(3);
    expect(diff.summary.modifiedCount).toBe(0);
  });

  it("明细按 ingredientId 对齐并识别改价、改量、新增与删除", () => {
    const nextSnapshot: PurchaseRevisionSnapshot = {
      ...baseSnapshot,
      totalAmount: 78,
      itemCount: 2,
      version: 2,
      items: [
        {
          id: 10,
          ingredientId: 101,
          ingredientName: "土豆",
          expenseCategory: "每日鲜采",
          spec: "散称",
          qty: 12,
          purchaseUnit: "斤",
          unitPrice: 2.5,
          amount: 30,
        },
        {
          id: 11,
          ingredientId: 103,
          ingredientName: "西红柿",
          expenseCategory: "每日鲜采",
          spec: "散称",
          qty: 8,
          purchaseUnit: "斤",
          unitPrice: 6,
          amount: 48,
        },
      ],
    };
    const diff = diffPurchaseOrderRevisions(nextSnapshot, baseSnapshot);

    const potato = diff.items.find((item) => item.ingredientName === "土豆");
    const tomato = diff.items.find((item) => item.ingredientName === "西红柿");
    const pepper = diff.items.find((item) => item.ingredientName === "青椒");

    expect(potato?.kind).toBe("modified");
    expect(potato?.unitPrice).toEqual({ changed: true, before: 2, after: 2.5 });
    expect(potato?.qty).toEqual({ changed: true, before: 10, after: 12 });
    expect(potato?.amount).toEqual({ changed: true, before: 20, after: 30 });

    expect(tomato?.kind).toBe("added");
    expect(tomato?.amount.after).toBe(48);

    expect(pepper?.kind).toBe("removed");
    expect(pepper?.amount.before).toBe(30);

    expect(diff.summary).toMatchObject({
      addedCount: 1,
      removedCount: 1,
      modifiedCount: 1,
      priceChangedCount: 1,
      qtyChangedCount: 1,
    });
  });

  it("旧快照无 ingredientId 时退化按原料名与出现顺序匹配", () => {
    const prevLegacy: PurchaseRevisionSnapshot = {
      ...baseSnapshot,
      items: [
        { ingredientName: "土豆", expenseCategory: "每日鲜采", spec: "散称", qty: 5, purchaseUnit: "斤", unitPrice: 2, amount: 10 },
      ],
    };
    const currLegacy: PurchaseRevisionSnapshot = {
      ...baseSnapshot,
      version: 2,
      totalAmount: 15,
      itemCount: 1,
      items: [
        { ingredientName: "土豆", expenseCategory: "每日鲜采", spec: "散称", qty: 5, purchaseUnit: "斤", unitPrice: 3, amount: 15 },
      ],
    };
    const diff = diffPurchaseOrderRevisions(currLegacy, prevLegacy);
    expect(diff.items).toHaveLength(1);
    expect(diff.items[0].kind).toBe("modified");
    expect(diff.items[0].unitPrice).toEqual({ changed: true, before: 2, after: 3 });
  });
});
