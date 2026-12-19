import { prisma } from "@/lib/server/prisma";
import {
  assertStoreAccess,
  authorizeApi,
  authorizePage,
  getStoreScopeFilter,
} from "@/lib/server/authorization";

jest.mock("@/lib/server/prisma", () => ({
  prisma: { user: { findUnique: jest.fn() } },
}));

const mockedPrisma = prisma as unknown as { user: { findUnique: jest.Mock } };

function userFixture(overrides: Record<string, unknown> = {}) {
  return {
    id: 1,
    isActive: true,
    deletedAt: null,
    storeScopeMode: "assigned",
    roleRef: {
      id: 2,
      code: "chef",
      name: "厨师长",
      isActive: true,
      deletedAt: null,
      permissions: [
        { permission: { code: "schedule.view" } },
        { permission: { code: "schedule.create" } },
      ],
    },
    storeScopes: [{ storeId: 1 }],
    ...overrides,
  };
}

beforeEach(() => jest.clearAllMocks());

describe("RBAC authorization", () => {
  it("按权限码允许排程创建、拒绝采购查看", async () => {
    mockedPrisma.user.findUnique.mockResolvedValue(userFixture());

    await expect(authorizeApi(1, "/api/schedules", "POST")).resolves.toBe(true);
    await expect(authorizeApi(1, "/api/purchase-orders", "GET")).resolves.toBe(false);
  });

  it("页面权限与 API 使用同一权限码", async () => {
    mockedPrisma.user.findUnique.mockResolvedValue(userFixture());

    await expect(authorizePage(1, "/schedules")).resolves.toBe(true);
    await expect(authorizePage(1, "/purchases")).resolves.toBe(false);
  });

  it("指定门店范围只允许授权门店", async () => {
    mockedPrisma.user.findUnique.mockResolvedValue(userFixture());

    await expect(getStoreScopeFilter(1)).resolves.toEqual({ storeId: { in: [1] } });
    await expect(assertStoreAccess(1, 1)).resolves.toBeUndefined();
    await expect(assertStoreAccess(1, 2)).rejects.toThrow("无权访问该门店数据");
  });

  it("全门店模式不限制门店", async () => {
    mockedPrisma.user.findUnique.mockResolvedValue(userFixture({ storeScopeMode: "all" }));

    await expect(getStoreScopeFilter(1)).resolves.toEqual({});
    await expect(assertStoreAccess(1, 99)).resolves.toBeUndefined();
  });

  it("用户停用后全部拒绝", async () => {
    mockedPrisma.user.findUnique.mockResolvedValue(userFixture({ isActive: false }));

    await expect(authorizeApi(1, "/api/schedules", "GET")).resolves.toBe(false);
  });
});
