import { NextRequest } from "next/server";
import { prisma } from "@/lib/server/prisma";
import { POST } from "../route";
import { DELETE, PUT } from "../[id]/route";

jest.mock("@/lib/server/prisma", () => ({
  prisma: {
    role: {
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    permission: { findMany: jest.fn() },
    rolePermission: { deleteMany: jest.fn(), createMany: jest.fn() },
    user: { updateMany: jest.fn() },
    $transaction: jest.fn(async (cb: (tx: unknown) => unknown) => cb(prisma)),
  },
}));

jest.mock("@/lib/server/api-auth", () => ({
  getUserFromRequest: jest.fn(() => ({ userId: 1, username: "admin", role: "系统管理员" })),
  logOperation: jest.fn(async () => undefined),
}));

const mockedPrisma = prisma as unknown as {
  role: { findUnique: jest.Mock; create: jest.Mock; update: jest.Mock };
  permission: { findMany: jest.Mock };
  user: { updateMany: jest.Mock };
};

const req = (method: string, body?: unknown) =>
  new NextRequest("http://localhost/api/roles/1", {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

describe("roles API 防护", () => {
  beforeEach(() => jest.clearAllMocks());

  it("禁止重命名系统管理员角色", async () => {
    mockedPrisma.role.findUnique.mockResolvedValue({
      id: 1,
      code: "admin",
      name: "系统管理员",
      isSystem: true,
      isActive: true,
      deletedAt: null,
      _count: { users: 1 },
    });
    const res = await PUT(req("PUT", { name: "超级老板" }), {
      params: Promise.resolve({ id: "1" }),
    });
    expect(res.status).toBe(400);
    expect(mockedPrisma.role.update).not.toHaveBeenCalled();
  });

  it("禁止停用仍有在用用户的角色", async () => {
    mockedPrisma.role.findUnique.mockResolvedValue({
      id: 2,
      code: "chef",
      name: "厨师长",
      isSystem: true,
      isActive: true,
      deletedAt: null,
      _count: { users: 2 },
    });
    const res = await PUT(req("PUT", { isActive: false }), {
      params: Promise.resolve({ id: "2" }),
    });
    expect(res.status).toBe(400);
    expect(mockedPrisma.role.update).not.toHaveBeenCalled();
  });

  it("禁止删除系统预置角色与被引用角色", async () => {
    mockedPrisma.role.findUnique.mockResolvedValueOnce({
      id: 2, code: "chef", name: "厨师长", isSystem: true, deletedAt: null, _count: { users: 0 },
    });
    expect((await DELETE(req("DELETE"), { params: Promise.resolve({ id: "2" }) })).status).toBe(400);

    mockedPrisma.role.findUnique.mockResolvedValueOnce({
      id: 8, code: "custom", name: "测试", isSystem: false, deletedAt: null, _count: { users: 1 },
    });
    expect((await DELETE(req("DELETE"), { params: Promise.resolve({ id: "8" }) })).status).toBe(400);
  });

  it("创建角色时若权限表缺失记录则返回 400", async () => {
    mockedPrisma.role.findUnique.mockResolvedValue(null);
    mockedPrisma.permission.findMany.mockResolvedValue([{ id: 1, code: "dashboard.view" }]);
    const res = await POST(req("POST", {
      code: "custom_test",
      name: "测试角色",
      permissionCodes: ["dashboard.view", "schedule.view"],
    }));
    expect(res.status).toBe(400);
    expect(mockedPrisma.role.create).not.toHaveBeenCalled();
  });

  it("创建角色时未传 code 自动生成编码", async () => {
    mockedPrisma.role.findUnique.mockResolvedValue(null);
    mockedPrisma.permission.findMany.mockResolvedValue([{ id: 1, code: "dashboard.view" }]);
    mockedPrisma.role.create.mockImplementation(async ({ data }: { data: { code: string; name: string } }) => ({
      id: 9,
      code: data.code,
      name: data.name,
      description: null,
      isSystem: false,
      isActive: true,
      permissions: [{ permission: { code: "dashboard.view" } }],
      _count: { users: 0 },
    }));
    const res = await POST(req("POST", {
      name: "切配主管",
      permissionCodes: ["dashboard.view"],
    }));
    expect(res.status).toBe(201);
    const createdArgs = mockedPrisma.role.create.mock.calls[0][0] as { data: { code: string; name: string } };
    expect(createdArgs.data.code).toMatch(/^role_[0-9a-f]{8}$/);
    expect(createdArgs.data.name).toBe("切配主管");
  });

  it("创建角色未传权限时应用服务端默认最小权限", async () => {
    mockedPrisma.role.findUnique.mockResolvedValue(null);
    mockedPrisma.permission.findMany.mockResolvedValue([
      { id: 1, code: "dashboard.view" },
      { id: 2, code: "profile.view" },
    ]);
    mockedPrisma.role.create.mockImplementation(async ({ data }: { data: { code: string; name: string } }) => ({
      id: 9,
      code: data.code,
      name: data.name,
      description: null,
      isSystem: false,
      isActive: true,
      permissions: [],
      _count: { users: 0 },
    }));
    const res = await POST(req("POST", { name: "测试默认权限" }));
    expect(res.status).toBe(201);
    const createdArgs = mockedPrisma.role.create.mock.calls[0][0] as {
      data: { permissions: { create: Array<{ permissionId: number }> } };
    };
    expect(createdArgs.data.permissions.create).toHaveLength(2);
  });

  it("创建角色权限组合缺少模块查看时返回 400", async () => {
    mockedPrisma.role.findUnique.mockResolvedValue(null);
    const res = await POST(req("POST", {
      name: "坏组合",
      permissionCodes: ["dish.view", "dish.update", "schedule.create"],
    }));
    expect(res.status).toBe(400);
    expect(mockedPrisma.role.create).not.toHaveBeenCalled();
  });

  it("更新角色权限组合缺少模块查看时返回 400", async () => {
    mockedPrisma.role.findUnique.mockResolvedValue({
      id: 3, code: "custom", name: "测试", description: null, isSystem: false, isActive: true, deletedAt: null, _count: { users: 0 },
    });
    mockedPrisma.permission.findMany.mockResolvedValue([{ id: 1, code: "dish.update" }]);
    const res = await PUT(req("PUT", { permissionCodes: ["dish.update"] }), {
      params: Promise.resolve({ id: "3" }),
    });
    expect(res.status).toBe(400);
    expect(mockedPrisma.role.update).not.toHaveBeenCalled();
  });

  it("重命名非 admin 角色时同步更新 users.role 快照", async () => {
    mockedPrisma.role.findUnique
      .mockResolvedValueOnce({
        id: 5, code: "stockkeeper", name: "切配 / 库管", description: null, isSystem: false, isActive: true, deletedAt: null, _count: { users: 1 },
      })
      .mockResolvedValueOnce({
        id: 5, code: "stockkeeper", name: "中央库管", description: null, isSystem: false, isActive: true, permissions: [], _count: { users: 1 },
      });
    const res = await PUT(req("PUT", { name: "中央库管" }), {
      params: Promise.resolve({ id: "5" }),
    });
    expect(res.status).toBe(200);
    expect(mockedPrisma.user.updateMany).toHaveBeenCalledWith({
      where: { roleId: 5 },
      data: { role: "中央库管" },
    });
  });
});
