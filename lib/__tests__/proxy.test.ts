import { NextRequest } from "next/server";
import { jwtVerify, SignJWT } from "jose";
import { prisma } from "@/lib/server/prisma";
import { SESSION_TTL_SECONDS } from "@/lib/shared/session-config";
import { proxy } from "@/proxy";
import { resolveAgentPrincipal, touchAgentCredential } from "@/lib/server/agent-auth";

jest.mock("jose", () => ({
  jwtVerify: jest.fn(),
  SignJWT: jest.fn(),
}));

jest.mock("@/lib/server/prisma", () => ({
  prisma: {
    user: {
      findUnique: jest.fn(),
    },
  },
}));

jest.mock("@/lib/server/agent-auth", () => ({
  AGENT_AUTH_FAILURE_MESSAGE: {
    missing_token: "缺少 Agent 令牌",
    invalid_token: "Agent 令牌无效",
    inactive_credential: "Agent 令牌已停用或已吊销",
    expired_credential: "Agent 令牌已过期",
    user_unavailable: "Agent 令牌绑定的用户已停用或已删除",
  },
  checkAgentRateLimit: jest.fn(() => ({ allowed: true, retryAfterSeconds: 0 })),
  extractAgentToken: jest.fn(() => "kmes_test"),
  resolveAgentPrincipal: jest.fn(),
  touchAgentCredential: jest.fn(async () => undefined),
}));

jest.mock("@/lib/server/authorization", () => {
  const apiPerms = jest.requireActual("@/lib/shared/api-permissions");
  const permsMod = jest.requireActual("@/lib/shared/permissions");
  const chefSet = new Set(["dashboard.view", "profile.view", "schedule.view", "schedule.create", "ingredient.view"]);
  const adminSet = new Set(permsMod.ALL_PERMISSION_CODES);
  return {
    authorizeApi: jest.fn(async (userId: number, pathname: string, method: string) => {
      if (apiPerms.isLegacyReadOnlyWrite(pathname, method)) return false;
      const set = userId === 2 ? chefSet : adminSet;
      return set.has(apiPerms.getApiPermission(pathname, method));
    }),
    authorizePage: jest.fn(async (userId: number, pathname: string) => {
      const required = apiPerms.getPagePermission(pathname);
      if (required == null) return true;
      const set = userId === 2 ? chefSet : adminSet;
      return set.has(required);
    }),
  };
});

const mockedJwtVerify = jwtVerify as jest.MockedFunction<typeof jwtVerify>;
const mockedPrisma = prisma as unknown as {
  user: { findUnique: jest.Mock };
};

function mockVerifyResult(payload: Record<string, unknown>): Awaited<ReturnType<typeof jwtVerify>> {
  return {
    payload: {
      exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS,
      ...payload,
    },
    protectedHeader: { alg: "HS256" },
    key: {} as CryptoKey,
  } as Awaited<ReturnType<typeof jwtVerify>>;
}

/** 滑动续期会用到的签发链：SignJWT 在测试里只需要能链式调用并返回 token */
function createSignerMock() {
  const signer = {
    setProtectedHeader: jest.fn(),
    setIssuedAt: jest.fn(),
    setExpirationTime: jest.fn(),
    sign: jest.fn(async () => "renewed-token"),
  };
  signer.setProtectedHeader.mockReturnValue(signer);
  signer.setIssuedAt.mockReturnValue(signer);
  signer.setExpirationTime.mockReturnValue(signer);
  return signer;
}

function createRequest(path: string, cookie?: string, method = "GET"): NextRequest {
  const url = new URL(path, "http://localhost:3000");
  return new NextRequest(url, {
    method,
    headers: cookie ? new Headers({ cookie: `session=${cookie}` }) : undefined,
  });
}

function activeUser(role = "系统管理员") {
  return {
    id: role === "厨师长" ? 2 : 1,
    username: "admin",
    name: "管理员",
    role,
    isActive: true,
    sessionVersion: 1,
    deletedAt: null,
  };
}

describe("proxy", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockedJwtVerify.mockReset();
    mockedPrisma.user.findUnique.mockReset();
    (resolveAgentPrincipal as jest.Mock).mockReset();
    (SignJWT as unknown as jest.Mock).mockImplementation(() => createSignerMock());
  });

  it("lets unauthenticated users open the login page", async () => {
    const res = await proxy(createRequest("/login"));
    expect(res.status).toBe(200);
  });

  it("redirects authenticated users away from the login page", async () => {
    mockedJwtVerify.mockResolvedValueOnce(mockVerifyResult({ userId: 1, sessionVersion: 1 }));
    mockedPrisma.user.findUnique.mockResolvedValueOnce(activeUser());
    const res = await proxy(createRequest("/login", "valid-token"));
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe("http://localhost:3000/");
  });

  it("bypasses authentication for auth APIs", async () => {
    const res = await proxy(createRequest("/api/auth/login"));
    expect(res.status).toBe(200);
  });

  it("leaves the health endpoint public", async () => {
    const res = await proxy(createRequest("/api/health"));
    expect(res.status).toBe(200);
  });

  it("returns 401 when a protected API has no token", async () => {
    const res = await proxy(createRequest("/api/schedules"));
    expect(res.status).toBe(401);
    expect((await res.json()).code).toBe("UNAUTHORIZED");
  });

  it("injects current database identity into API requests", async () => {
    mockedJwtVerify.mockResolvedValueOnce(
      mockVerifyResult({ userId: 1, role: "旧角色", sessionVersion: 1 })
    );
    mockedPrisma.user.findUnique.mockResolvedValueOnce(activeUser("系统管理员"));
    const res = await proxy(createRequest("/api/schedules", "valid-token"));
    expect(res.status).toBe(200);
    expect(res.headers.get("x-middleware-override-headers")).toContain("x-user-id");
    expect(res.headers.get("x-middleware-request-x-user-id")).toBe("1");
    expect(res.headers.get("x-middleware-request-x-user-role")).toBe(
      encodeURIComponent("系统管理员")
    );
    expect(res.headers.get("x-middleware-request-x-user-name")).toBe(
      encodeURIComponent("管理员")
    );
  });

  it("invalidates a disabled user session", async () => {
    mockedJwtVerify.mockResolvedValueOnce(mockVerifyResult({ userId: 1, sessionVersion: 1 }));
    mockedPrisma.user.findUnique.mockResolvedValueOnce({ ...activeUser(), isActive: false });
    const res = await proxy(createRequest("/api/schedules", "valid-token"));
    expect(res.status).toBe(401);
  });

  it("allows purchase APIs after the module launch", async () => {
    mockedJwtVerify.mockResolvedValueOnce(mockVerifyResult({ userId: 1, sessionVersion: 1 }));
    mockedPrisma.user.findUnique.mockResolvedValueOnce(activeUser());
    const res = await proxy(createRequest("/api/purchase-orders", "valid-token"));
    expect(res.status).toBe(200);
  });

  it("allows purchase deep links after the module launch", async () => {
    mockedJwtVerify.mockResolvedValueOnce(mockVerifyResult({ userId: 1, sessionVersion: 1 }));
    mockedPrisma.user.findUnique.mockResolvedValueOnce(activeUser());
    const res = await proxy(createRequest("/purchases/new", "valid-token"));
    expect(res.status).toBe(200);
    expect(res.headers.get("x-middleware-rewrite")).toBeNull();
  });

  it("prevents chefs from writing master data", async () => {
    mockedJwtVerify.mockResolvedValueOnce(mockVerifyResult({ userId: 2, sessionVersion: 1 }));
    mockedPrisma.user.findUnique.mockResolvedValueOnce(activeUser("厨师长"));
    const res = await proxy(createRequest("/api/dishes", "valid-token", "POST"));
    expect(res.status).toBe(403);
    expect((await res.json()).code).toBe("FORBIDDEN");
  });

  it("renews the session when the token is close to expiry", async () => {
    mockedJwtVerify.mockResolvedValueOnce(
      mockVerifyResult({
        userId: 1,
        sessionVersion: 1,
        exp: Math.floor(Date.now() / 1000) + 10 * 60,
      })
    );
    mockedPrisma.user.findUnique.mockResolvedValueOnce(activeUser());
    const res = await proxy(createRequest("/api/schedules", "valid-token"));
    expect(res.status).toBe(200);
    expect(res.headers.get("set-cookie")).toContain("session=renewed-token");
  });

  it("allows a machine token only on the MCP endpoint and injects its bound user", async () => {
    (resolveAgentPrincipal as jest.Mock).mockResolvedValue({
      credentialId: 9,
      credentialName: "WorkBuddy",
      userId: 7,
      username: "zhang",
      name: "张浩",
      role: "业务运营",
      permissionCodes: ["ingredient.view"],
      sessionVersion: 2,
      lastUsedAt: null,
    });
    const req = new NextRequest("http://localhost:3000/api/agent/mcp", {
      method: "POST",
      headers: { authorization: "Bearer kmes_test" },
    });

    const res = await proxy(req);

    expect(res.status).toBe(200);
    expect(res.headers.get("x-middleware-request-x-user-id")).toBe("7");
    expect(res.headers.get("x-middleware-request-x-user-role")).toBe(encodeURIComponent("业务运营"));
    expect(touchAgentCredential).toHaveBeenCalledWith(9, null);
  });

  it("does not allow a machine token to access business APIs", async () => {
    const req = new NextRequest("http://localhost:3000/api/ingredients", {
      headers: { authorization: "Bearer kmes_test" },
    });

    const res = await proxy(req);

    expect(res.status).toBe(401);
    expect(resolveAgentPrincipal).not.toHaveBeenCalled();
  });

  it("does not allow a machine token to access credential management", async () => {
    const req = new NextRequest("http://localhost:3000/api/agent/credentials", {
      headers: { authorization: "Bearer kmes_test" },
    });

    const res = await proxy(req);

    expect(res.status).toBe(401);
    expect(resolveAgentPrincipal).not.toHaveBeenCalled();
  });

  it("rejects an invalid machine token on the MCP endpoint", async () => {
    (resolveAgentPrincipal as jest.Mock).mockResolvedValue("invalid_token");
    const req = new NextRequest("http://localhost:3000/api/agent/mcp", {
      method: "POST",
      headers: { authorization: "Bearer kmes_bad" },
    });

    const res = await proxy(req);

    expect(res.status).toBe(401);
    expect((await res.json()).code).toBe("AGENT_TOKEN_INVALID");
  });
});
