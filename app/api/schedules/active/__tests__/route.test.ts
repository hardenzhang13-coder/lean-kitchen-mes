import { NextRequest } from "next/server";
import { GET } from "../route";
import { prisma } from "@/lib/server/prisma";
import { getStoreScopeFilter } from "@/lib/server/authorization";

jest.mock("@/lib/server/prisma", () => ({
  prisma: { schedule: { findMany: jest.fn(async () => []) } },
}));
jest.mock("@/lib/server/api-auth", () => ({
  getUserFromRequest: jest.fn(() => ({ userId: 10, username: "store1", role: "店长" })),
}));
jest.mock("@/lib/server/authorization", () => ({
  getStoreScopeFilter: jest.fn(async () => ({ storeId: { in: [1] } })),
  AuthorizationError: class AuthorizationError extends Error {
    constructor(message: string, public readonly status = 403) { super(message); }
  },
}));

describe("GET /api/schedules/active store scope", () => {
  it("将门店范围过滤条件透传至 Prisma where", async () => {
    const res = await GET(new NextRequest("http://localhost/api/schedules/active"));
    expect(res.status).toBe(200);
    expect(getStoreScopeFilter).toHaveBeenCalledWith(10);
    expect((prisma.schedule.findMany as jest.Mock)).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ storeId: { in: [1] } }),
      })
    );
  });
});
