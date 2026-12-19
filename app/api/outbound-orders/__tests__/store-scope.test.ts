import { NextRequest } from "next/server";
import { GET } from "../route";
import { prisma } from "@/lib/server/prisma";
import { assertProductionPlanAccess, assertStoreAccess, AuthorizationError } from "@/lib/server/authorization";

jest.mock("@/lib/server/prisma", () => ({
  prisma: {
    schedule: { findUnique: jest.fn() },
    outboundOrder: { findMany: jest.fn(), count: jest.fn() },
  },
}));
jest.mock("@/lib/server/api-auth", () => ({
  getUserFromRequest: jest.fn(() => ({ userId: 10, username: "store1", role: "切配 / 库管" })),
  logOperation: jest.fn(),
}));
jest.mock("@/lib/server/authorization", () => ({
  assertStoreAccess: jest.fn(),
  assertProductionPlanAccess: jest.fn(),
  getStoreScopeFilter: jest.fn(async () => ({ storeId: { in: [1] } })),
  AuthorizationError: class AuthorizationError extends Error {
    constructor(message: string, public readonly status = 403) { super(message); }
  },
}));
jest.mock("@/lib/server/outbound-utils", () => ({
  getOutboundLines: jest.fn(async () => []),
  getProductionBatchOutboundLines: jest.fn(async () => []),
  getSelfOrderOutboundLines: jest.fn(async () => []),
  getStockOutboundLines: jest.fn(async () => []),
}));

describe("GET /api/outbound-orders 报价门店范围守卫", () => {
  beforeEach(() => jest.clearAllMocks());

  it("跨店请求排程出库报价返回 403", async () => {
    (prisma.schedule.findUnique as jest.Mock).mockResolvedValue({ storeId: 2 });
    (assertStoreAccess as jest.Mock).mockRejectedValueOnce(new AuthorizationError("无权访问该门店数据", 403));

    const res = await GET(new NextRequest("http://localhost/api/outbound-orders?scheduleId=9"));
    expect(res.status).toBe(403);
  });

  it("跨店请求批次出库报价返回 403", async () => {
    (assertProductionPlanAccess as jest.Mock).mockRejectedValueOnce(new AuthorizationError("无权访问该切配计划关联的门店数据", 403));

    const res = await GET(new NextRequest("http://localhost/api/outbound-orders?productionPlanId=5"));
    expect(res.status).toBe(403);
  });
});
