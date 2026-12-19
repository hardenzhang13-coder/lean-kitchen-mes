import { NextRequest } from "next/server";
import { prisma } from "@/lib/server/prisma";
import { getUserFromRequest, logOperation } from "@/lib/server/api-auth";
import { hashAgentToken } from "@/lib/server/agent-auth";
import { GET, POST } from "../route";
import { PATCH } from "../[id]/route";

jest.mock("@/lib/server/prisma", () => ({
  prisma: {
    agentCredential: {
      findMany: jest.fn(),
      count: jest.fn(),
      create: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    user: { findFirst: jest.fn() },
    permission: { findMany: jest.fn() },
  },
}));

jest.mock("@/lib/server/api-auth", () => ({
  getUserFromRequest: jest.fn(() => ({ userId: 1, username: "admin", role: "系统管理员" })),
  logOperation: jest.fn(),
}));

jest.mock("@/lib/server/authorization", () => ({
  getAuthorizationContext: jest.fn(async () => ({
    permissions: new Set(["ingredient.view", "ingredient.create", "ingredient.update"]),
  })),
}));

const mockedPrisma = prisma as unknown as {
  agentCredential: {
    findMany: jest.Mock;
    count: jest.Mock;
    create: jest.Mock;
    findUnique: jest.Mock;
    update: jest.Mock;
  };
  user: { findFirst: jest.Mock };
  permission: { findMany: jest.Mock };
};

function request(method: string, body?: unknown) {
  return new NextRequest("http://localhost/api/agent/credentials", {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

describe("Agent 凭证 API", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (getUserFromRequest as jest.Mock).mockReturnValue({ userId: 1, username: "admin", role: "系统管理员" });
    (logOperation as jest.Mock).mockResolvedValue(undefined);
  });

  it("签发时返回一次明文令牌，入库只保存哈希", async () => {
    mockedPrisma.user.findFirst.mockResolvedValue({ id: 7 });
    mockedPrisma.permission.findMany.mockResolvedValue([{ id: 1, code: "ingredient.view" }, { id: 2, code: "ingredient.create" }]);
    mockedPrisma.agentCredential.create.mockImplementation(async ({ data }) => ({
      id: 1,
      name: data.name,
      tokenPrefix: data.tokenPrefix,
      userId: data.userId,
      isActive: true,
      expiresAt: null,
      lastUsedAt: null,
      revokedAt: null,
      createdAt: new Date(),
      user: { id: 7, username: "zhang", name: "张浩" },
    }));

    const response = await POST(request("POST", {
      name: "WorkBuddy",
      userId: 7,
      permissionCodes: ["ingredient.view", "ingredient.create"],
    }));
    const body = await response.json();

    expect(response.status).toBe(201);
    expect(body.success).toBe(true);
    expect(body.data.token).toMatch(/^kmes_/);
    expect(body.data.credential.tokenHash).toBeUndefined();
    const createArg = mockedPrisma.agentCredential.create.mock.calls[0][0];
    expect(createArg.data.tokenHash).toBe(hashAgentToken(body.data.token));
    expect(createArg.data.tokenHash).not.toBe(body.data.token);
  });

  it("列表不返回令牌哈希或明文", async () => {
    mockedPrisma.agentCredential.findMany.mockResolvedValue([{ id: 1, name: "WorkBuddy", tokenPrefix: "kmes_abc" }]);
    mockedPrisma.agentCredential.count.mockResolvedValue(1);

    const response = await GET(request("GET"));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.data[0].tokenHash).toBeUndefined();
    expect(body.data[0].token).toBeUndefined();
  });

  it("吊销凭证写入 revokedAt 并记录操作日志", async () => {
    mockedPrisma.agentCredential.findUnique.mockResolvedValue({ id: 1, name: "WorkBuddy" });
    mockedPrisma.agentCredential.update.mockResolvedValue({
      id: 1,
      name: "WorkBuddy",
      tokenPrefix: "kmes_abc",
      isActive: false,
      revokedAt: new Date(),
    });

    const response = await PATCH(request("PATCH", { action: "revoke" }), {
      params: Promise.resolve({ id: "1" }),
    });

    expect(response.status).toBe(200);
    expect(mockedPrisma.agentCredential.update).toHaveBeenCalledWith({
      where: { id: 1 },
      data: { isActive: false, revokedAt: expect.any(Date) },
    });
    expect(logOperation).toHaveBeenCalled();
  });

  it("Agent 权限超过绑定用户权限时拒绝签发并返回 400", async () => {
    mockedPrisma.user.findFirst.mockResolvedValue({ id: 7 });

    const response = await POST(request("POST", {
      name: "WorkBuddy-Over",
      userId: 7,
      permissionCodes: ["ingredient.view", "purchase_order.delete"],
    }));

    expect(response.status).toBe(400);
    expect(mockedPrisma.agentCredential.create).not.toHaveBeenCalled();
  });

  it("权限目录缺少对应记录时拒绝签发，避免静默丢权", async () => {
    mockedPrisma.user.findFirst.mockResolvedValue({ id: 7 });
    mockedPrisma.permission.findMany.mockResolvedValue([{ id: 1, code: "ingredient.view" }]);

    const response = await POST(request("POST", {
      name: "WorkBuddy-Missing",
      userId: 7,
      permissionCodes: ["ingredient.view", "ingredient.create"],
    }));

    expect(response.status).toBe(400);
    expect(mockedPrisma.agentCredential.create).not.toHaveBeenCalled();
  });
});
