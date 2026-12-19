import { prisma } from "@/lib/server/prisma";
import {
  extractAgentToken,
  generateAgentToken,
  hashAgentToken,
  resolveAgentPrincipal,
} from "../agent-auth";
import { AgentRateLimiter } from "../agent-rate-limit";

jest.mock("@/lib/server/prisma", () => ({
  prisma: {
    agentCredential: { findUnique: jest.fn() },
  },
}));

const mockedPrisma = prisma as unknown as {
  agentCredential: { findUnique: jest.Mock };
};

const ACTIVE_USER = {
  id: 7,
  username: "zhang",
  name: "张运营",
  role: "operations",
  isActive: true,
  deletedAt: null,
  sessionVersion: 3,
  storeScopeMode: "all",
  storeScopes: [],
  roleRef: {
    isActive: true,
    deletedAt: null,
    permissions: [
      { permission: { code: "ingredient.view" } },
      { permission: { code: "ingredient.create" } },
    ],
  },
};

function credentialFixture(overrides: Record<string, unknown> = {}) {
  return {
    id: 42,
    name: "WorkBuddy",
    isActive: true,
    expiresAt: null,
    revokedAt: null,
    lastUsedAt: null,
    permissions: [
      { permission: { code: "ingredient.view" } },
      { permission: { code: "ingredient.create" } },
      { permission: { code: "purchase_order.view" } },
    ],
    user: ACTIVE_USER,
    ...overrides,
  };
}

beforeEach(() => {
  jest.clearAllMocks();
});

describe("令牌生成与哈希", () => {
  it("生成带前缀的明文令牌，且哈希与明文一致", () => {
    const { token, tokenHash, tokenPrefix } = generateAgentToken();

    expect(token.startsWith("kmes_")).toBe(true);
    expect(tokenHash).toBe(hashAgentToken(token));
    expect(tokenPrefix.startsWith("kmes_")).toBe(true);
    expect(tokenPrefix.length).toBeLessThan(token.length);
  });

  it("每次生成的令牌互不相同", () => {
    const a = generateAgentToken();
    const b = generateAgentToken();

    expect(a.token).not.toBe(b.token);
    expect(a.tokenHash).not.toBe(b.tokenHash);
  });

  it("同一令牌哈希稳定，不同令牌哈希不同", () => {
    const { token } = generateAgentToken();

    expect(hashAgentToken(token)).toBe(hashAgentToken(token));
    expect(hashAgentToken(token)).not.toBe(hashAgentToken(`${token}x`));
  });
});

describe("从请求头提取令牌", () => {
  function requestWith(headers: Record<string, string>): Request {
    return new Request("https://kms.example.com/api/agent/mcp", { headers });
  }

  it("读取 Authorization: Bearer", () => {
    expect(
      extractAgentToken(requestWith({ authorization: "Bearer kmes_abc" }))
    ).toBe("kmes_abc");
  });

  it("Bearer 大小写不敏感", () => {
    expect(
      extractAgentToken(requestWith({ authorization: "bearer kmes_abc" }))
    ).toBe("kmes_abc");
  });

  it("回退到 X-Agent-Token", () => {
    expect(
      extractAgentToken(requestWith({ "x-agent-token": "kmes_xyz" }))
    ).toBe("kmes_xyz");
  });

  it("无任何令牌头时返回 null", () => {
    expect(extractAgentToken(requestWith({}))).toBeNull();
  });

  it("Authorization 格式非法且无备用头时返回 null", () => {
    expect(
      extractAgentToken(requestWith({ authorization: "Basic abc" }))
    ).toBeNull();
  });
});

describe("令牌解析", () => {
  it("令牌不存在时返回 invalid_token", async () => {
    mockedPrisma.agentCredential.findUnique.mockResolvedValue(null);

    await expect(resolveAgentPrincipal("kmes_missing")).resolves.toBe(
      "invalid_token"
    );
  });

  it("凭证停用时返回 inactive_credential", async () => {
    mockedPrisma.agentCredential.findUnique.mockResolvedValue(
      credentialFixture({ isActive: false })
    );

    await expect(resolveAgentPrincipal("kmes_x")).resolves.toBe(
      "inactive_credential"
    );
  });

  it("凭证已吊销时返回 inactive_credential", async () => {
    mockedPrisma.agentCredential.findUnique.mockResolvedValue(
      credentialFixture({ revokedAt: new Date() })
    );

    await expect(resolveAgentPrincipal("kmes_x")).resolves.toBe(
      "inactive_credential"
    );
  });

  it("凭证已过期时返回 expired_credential", async () => {
    mockedPrisma.agentCredential.findUnique.mockResolvedValue(
      credentialFixture({ expiresAt: new Date(Date.now() - 1000) })
    );

    await expect(resolveAgentPrincipal("kmes_x")).resolves.toBe(
      "expired_credential"
    );
  });

  it("绑定用户已停用时返回 user_unavailable", async () => {
    mockedPrisma.agentCredential.findUnique.mockResolvedValue(
      credentialFixture({
        user: { ...ACTIVE_USER, isActive: false },
      })
    );

    await expect(resolveAgentPrincipal("kmes_x")).resolves.toBe(
      "user_unavailable"
    );
  });

  it("绑定用户已删除时返回 user_unavailable", async () => {
    mockedPrisma.agentCredential.findUnique.mockResolvedValue(
      credentialFixture({
        user: { ...ACTIVE_USER, deletedAt: new Date() },
      })
    );

    await expect(resolveAgentPrincipal("kmes_x")).resolves.toBe(
      "user_unavailable"
    );
  });

  it("凭证有效时返回绑定用户的完整身份", async () => {
    mockedPrisma.agentCredential.findUnique.mockResolvedValue(
      credentialFixture()
    );

    const principal = await resolveAgentPrincipal("kmes_ok");

    expect(principal).toEqual({
      credentialId: 42,
      credentialName: "WorkBuddy",
      userId: 7,
      username: "zhang",
      name: "张运营",
      role: "operations",
      permissionCodes: ["ingredient.view", "ingredient.create"],
      storeScopeMode: "all",
      storeIds: [],
      sessionVersion: 3,
      lastUsedAt: null,
    });
  });

  it("令牌作用域与用户权限取交集，不能扩大权限", async () => {
    mockedPrisma.agentCredential.findUnique.mockResolvedValue(
      credentialFixture({
        permissions: [
          { permission: { code: "ingredient.view" } },
          { permission: { code: "purchase_order.view" } },
        ],
      })
    );

    const principal = await resolveAgentPrincipal("kmes_ok");

    expect(typeof principal === "object" ? principal.permissionCodes : []).toEqual(["ingredient.view"]);
  });

  it("按令牌哈希查询，不落明文", async () => {
    mockedPrisma.agentCredential.findUnique.mockResolvedValue(null);
    const { token, tokenHash } = generateAgentToken();

    await resolveAgentPrincipal(token);

    expect(mockedPrisma.agentCredential.findUnique).toHaveBeenCalledWith({
      where: { tokenHash },
      select: expect.any(Object),
    });
  });
});

describe("AgentRateLimiter", () => {
  it("未超限的请求放行", () => {
    const limiter = new AgentRateLimiter(3);
    const now = 1_000_000;

    expect(limiter.consume(1, now).allowed).toBe(true);
    expect(limiter.consume(1, now).allowed).toBe(true);
    expect(limiter.consume(1, now).allowed).toBe(true);
  });

  it("超过上限后拒绝并给出重试秒数", () => {
    const limiter = new AgentRateLimiter(2);
    const now = 1_000_000;

    limiter.consume(1, now);
    limiter.consume(1, now);
    const blocked = limiter.consume(1, now);

    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);
  });

  it("窗口滑过后恢复放行", () => {
    const limiter = new AgentRateLimiter(1);
    const now = 1_000_000;

    expect(limiter.consume(1, now).allowed).toBe(true);
    expect(limiter.consume(1, now).allowed).toBe(false);
    expect(limiter.consume(1, now + 60_001).allowed).toBe(true);
  });

  it("不同令牌互不影响", () => {
    const limiter = new AgentRateLimiter(1);
    const now = 1_000_000;

    expect(limiter.consume(1, now).allowed).toBe(true);
    expect(limiter.consume(1, now).allowed).toBe(false);
    expect(limiter.consume(2, now).allowed).toBe(true);
  });
});
