import { NextRequest } from "next/server";
import { DELETE } from "../route";
import { POST as restore } from "../restore/route";
import { deletePurchaseOrder, restorePurchaseOrder } from "@/lib/server/purchase-order-service";
import { logOperation } from "@/lib/server/api-auth";

const updatedOrder = {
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
  totalAmount: 10,
  itemCount: 1,
  version: 3,
  voidedReason: null,
  voidedAt: null,
  createdById: 1,
  updatedById: 1,
  voidedById: null,
  createdAt: new Date("2026-12-17T00:00:00.000Z"),
  updatedAt: new Date("2026-12-17T00:00:00.000Z"),
  deletedAt: null,
  items: [],
};

jest.mock("@/lib/server/api-auth", () => ({
  getUserFromRequest: jest.fn(() => ({ userId: 1, username: "admin", name: "管理员" })),
  logOperation: jest.fn(),
}));

jest.mock("@/lib/server/purchase-order-service", () => ({
  deletePurchaseOrder: jest.fn(),
  restorePurchaseOrder: jest.fn(),
  PurchaseOrderConflictError: class extends Error {},
}));

jest.mock("@/lib/server/prisma", () => ({
  prisma: {
    purchaseOrder: { findFirst: jest.fn(async () => ({ storeId: 1 })) },
  },
}));

jest.mock("@/lib/server/authorization", () => ({
  assertStoreAccess: jest.fn(async () => undefined),
  AuthorizationError: class extends Error {},
}));

const request = (method: string, body: unknown) => new NextRequest("http://localhost/api/purchase-orders/1", {
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

describe("purchase order restore and delete routes", () => {
  beforeEach(() => jest.clearAllMocks());

  it("撤销作废写入操作日志并返回成功", async () => {
    (restorePurchaseOrder as jest.Mock).mockResolvedValue({ ...updatedOrder, status: "正常", version: 3 });
    const response = await restore(request("POST", { reason: "误操作", version: 2 }), { params: Promise.resolve({ id: "1" }) });
    expect(response.status).toBe(200);
    expect(restorePurchaseOrder).toHaveBeenCalledWith(1, { reason: "误操作", version: 2 }, { userId: 1, username: "admin", name: "管理员" });
    expect(logOperation).toHaveBeenCalled();
    await expect(response.json()).resolves.toMatchObject({
      success: true,
      data: { id: 1, status: "正常", version: 3, totalAmount: 10 },
    });
  });

  it("删除缺少原因时返回 400", async () => {
    const response = await DELETE(request("DELETE", { version: 2 }), { params: Promise.resolve({ id: "1" }) });
    expect(response.status).toBe(400);
    expect(deletePurchaseOrder).not.toHaveBeenCalled();
  });

  it("删除已作废采购单写入操作日志并返回成功", async () => {
    (deletePurchaseOrder as jest.Mock).mockResolvedValue({ ...updatedOrder, status: "已作废", version: 4 });
    const response = await DELETE(request("DELETE", { reason: "重复录入", version: 3 }), { params: Promise.resolve({ id: "1" }) });
    expect(response.status).toBe(200);
    expect(deletePurchaseOrder).toHaveBeenCalledWith(1, { reason: "重复录入", version: 3 }, { userId: 1, username: "admin", name: "管理员" });
    expect(logOperation).toHaveBeenCalled();
    await expect(response.json()).resolves.toMatchObject({
      success: true,
      data: { id: 1, status: "已作废", version: 4 },
    });
  });
});
