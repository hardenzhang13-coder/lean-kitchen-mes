import { prisma } from "@/lib/server/prisma";
import { createPurchaseOrder, deletePurchaseOrder, restorePurchaseOrder, updatePurchaseOrder, voidPurchaseOrder } from "@/lib/server/purchase-order-service";
import { buildPurchaseOrderItems, generatePurchaseOrderCode } from "@/lib/server/purchase-order-utils";

jest.mock("@/lib/server/prisma", () => ({
  prisma: { $transaction: jest.fn() },
}));

jest.mock("@/lib/server/purchase-order-utils", () => ({
  ...jest.requireActual("@/lib/server/purchase-order-utils"),
  buildPurchaseOrderItems: jest.fn(),
  generatePurchaseOrderCode: jest.fn(),
}));

const mockedTransaction = prisma.$transaction as jest.Mock;
const mockedBuildItems = buildPurchaseOrderItems as jest.Mock;
const mockedCode = generatePurchaseOrderCode as jest.Mock;
const actor = { userId: 1, username: "admin", name: "管理员" };

type ExistingOrder = { id: number; version: number; status: string; voidedReason?: string | null };

function createTx(existing?: ExistingOrder) {
  return {
    store: { findFirst: jest.fn().mockResolvedValue({ id: 1, name: "门店快照" }) },
    supplier: { findUnique: jest.fn().mockResolvedValue({ id: 2, name: "供应商快照" }) },
    purchaseOrder: {
      findFirst: jest.fn().mockResolvedValue(existing ?? null),
      create: jest.fn().mockImplementation(({ data }) => Promise.resolve({ id: 10, version: 1, ...data, items: data.items.create })),
      update: jest.fn().mockResolvedValue({}),
      findUniqueOrThrow: jest.fn().mockImplementation(({ where }) => Promise.resolve({
        id: where.id,
        code: "PO-0001",
        purchaseDate: new Date("2026-12-07T00:00:00.000Z"),
        storeId: 1,
        storeName: "门店快照",
        supplierId: 2,
        supplierName: "供应商快照",
        documentNo: null,
        purchaserName: null,
        payerName: null,
        remark: null,
        status: existing?.status ?? "正常",
        totalAmount: 10,
        itemCount: 1,
        version: existing ? existing.version + 1 : 1,
        voidedReason: existing?.voidedReason ?? null,
        voidedAt: null,
        items: [],
      })),
    },
    purchaseOrderRevision: { create: jest.fn().mockResolvedValue({}) },
  };
}

const input = {
  purchaseDate: "2026-12-07",
  storeId: 1,
  supplierId: 2,
  items: [{ ingredientId: 3, expenseCategory: "每日鲜采" as const, qty: 1, amount: 10 }],
};

describe("purchase order service revisions", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockedBuildItems.mockResolvedValue({ items: [], totalAmount: 10 });
    mockedCode.mockResolvedValue("PO-0001");
  });

  it("创建采购单时写入门店快照和 CREATE 修订", async () => {
    const tx = createTx();
    mockedTransaction.mockImplementation((work) => work(tx));
    await createPurchaseOrder(input, actor);
    expect(tx.purchaseOrder.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ storeName: "门店快照" }),
    }));
    expect(tx.purchaseOrderRevision.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ action: "CREATE", version: 1, actorName: "管理员" }),
    }));
  });

  it("修改采购单时写入新版本修订", async () => {
    const tx = createTx({ id: 10, version: 1, status: "正常" });
    mockedTransaction.mockImplementation((work) => work(tx));
    await updatePurchaseOrder(10, { ...input, version: 1 }, actor);
    expect(tx.purchaseOrderRevision.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ action: "UPDATE", version: 2 }),
    }));
  });

  it("作废采购单时写入 VOID 修订和原因", async () => {
    const tx = createTx({ id: 10, version: 1, status: "正常" });
    mockedTransaction.mockImplementation((work) => work(tx));
    await voidPurchaseOrder(10, { version: 1, reason: "录入错误" }, actor);
    expect(tx.purchaseOrderRevision.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ action: "VOID", version: 2, reason: "录入错误" }),
    }));
  });

  it("撤销作废恢复状态并写入 RESTORE 修订", async () => {
    const tx = createTx({ id: 10, version: 2, status: "已作废", voidedReason: "录入错误" });
    mockedTransaction.mockImplementation((work) => work(tx));
    await restorePurchaseOrder(10, { version: 2, reason: "误操作" }, actor);
    expect(tx.purchaseOrder.update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 10, version: 2 },
      data: expect.objectContaining({ status: "正常", voidedReason: null, voidedAt: null, voidedById: null }),
    }));
    expect(tx.purchaseOrderRevision.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ action: "RESTORE", version: 3, reason: "误操作" }),
    }));
  });

  it("删除已作废采购单时软删除并写入 DELETE 修订", async () => {
    const tx = createTx({ id: 10, version: 2, status: "已作废" });
    mockedTransaction.mockImplementation((work) => work(tx));
    await deletePurchaseOrder(10, { version: 2, reason: "重复录入" }, actor);
    expect(tx.purchaseOrder.update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 10, version: 2 },
      data: expect.objectContaining({ deletedAt: expect.any(Date) }),
    }));
    expect(tx.purchaseOrderRevision.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ action: "DELETE", version: 3, reason: "重复录入" }),
    }));
  });

  it("正常采购单不允许直接删除", async () => {
    const tx = createTx({ id: 10, version: 1, status: "正常" });
    mockedTransaction.mockImplementation((work) => work(tx));
    await expect(deletePurchaseOrder(10, { version: 1, reason: "删除" }, actor)).rejects.toThrow("请先作废采购单后再删除");
    expect(tx.purchaseOrder.update).not.toHaveBeenCalled();
  });
});
