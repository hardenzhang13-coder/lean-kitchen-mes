import { NextRequest } from "next/server";
import { GET } from "../route";
import { prisma } from "@/lib/server/prisma";
import { assertStoreAccess, AuthorizationError } from "@/lib/server/authorization";

jest.mock("@/lib/server/prisma", () => ({
  prisma: {
    purchaseOrder: { findFirst: jest.fn() },
    purchaseOrderRevision: { findMany: jest.fn(), count: jest.fn() },
  },
}));

jest.mock("@/lib/server/api-auth", () => ({
  getUserFromRequest: jest.fn(() => ({ userId: 1, username: "zhang", role: "系统管理员" })),
}));

jest.mock("@/lib/server/authorization", () => ({
  assertStoreAccess: jest.fn(async () => undefined),
  AuthorizationError: class AuthorizationError extends Error {
    constructor(message: string, public readonly status = 403) {
      super(message);
    }
  },
}));

const mockedPrisma = prisma as unknown as {
  purchaseOrder: { findFirst: jest.Mock };
  purchaseOrderRevision: { findMany: jest.Mock; count: jest.Mock };
};
const mockedAssertStoreAccess = assertStoreAccess as jest.Mock;

describe("purchase order revisions route", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockedAssertStoreAccess.mockResolvedValue(undefined);
  });

  it("历史修订记录优先展示操作人姓名", async () => {
    mockedPrisma.purchaseOrder.findFirst.mockResolvedValue({ id: 1, storeId: 1 });
    mockedPrisma.purchaseOrderRevision.findMany.mockResolvedValue([{
      id: 1,
      actorName: "zhang",
      actorUser: { name: "张浩", username: "zhang" },
    }]);
    mockedPrisma.purchaseOrderRevision.count.mockResolvedValue(1);

    const response = await GET(
      new NextRequest("http://localhost/api/purchase-orders/1/revisions?page=1&pageSize=100"),
      { params: Promise.resolve({ id: "1" }) }
    );
    const json = await response.json();

    expect(response.status).toBe(200);
    expect(mockedAssertStoreAccess).toHaveBeenCalledWith(1, 1);
    expect(json.data[0].actorName).toBe("张浩");
  });

  it("跨门店读取修订记录返回 403", async () => {
    mockedPrisma.purchaseOrder.findFirst.mockResolvedValue({ id: 2, storeId: 2 });
    mockedAssertStoreAccess.mockRejectedValueOnce(new AuthorizationError("无权访问该门店数据", 403));

    const response = await GET(
      new NextRequest("http://localhost/api/purchase-orders/2/revisions?page=1&pageSize=100"),
      { params: Promise.resolve({ id: "2" }) }
    );

    expect(response.status).toBe(403);
    expect(mockedPrisma.purchaseOrderRevision.findMany).not.toHaveBeenCalled();
  });
});
