import { createHash, randomBytes } from "node:crypto";
import { prisma } from "@/lib/server/prisma";
import { logger } from "@/lib/server/logger";
import { agentRateLimiter } from "@/lib/server/agent-rate-limit";
import { AGENT_TOKEN_PREFIX } from "@/lib/shared/agent-protocol";

/**
 * 外部 AI Agent 接入凭证的签发、校验与限流。
 *
 * 设计约束（见 docs/agent-collaboration-requirement-card.md §6）：
 * - 令牌只存哈希，明文仅在签发时显示一次，服务端不可反查；
 * - 每次请求解析为绑定用户的身份，复用 proxy.ts 的身份注入管道，
 *   使 access-control 判定与 logOperation 审计天然可用；
 * - 单令牌限流，防止令牌泄露后被用于批量抓取或写入。
 */

/** 令牌明文随机部分字节数（base64url 编码后约 32 字符）。 */
const TOKEN_SECRET_BYTES = 24;

/** 「最近使用时间」的写入节流窗口（毫秒）。 */
const TOUCH_THROTTLE_MS = 60_000;

export interface AgentPrincipal {
  credentialId: number;
  credentialName: string;
  userId: number;
  username: string;
  name: string | null;
  role: string | null;
  permissionCodes: string[];
  storeScopeMode: "all" | "assigned";
  storeIds: number[];
  /** 绑定用户的会话版本，与 session 路径的身份头保持同一形状。 */
  sessionVersion: number;
  /** 上次使用时间，用于节流「最近使用」写入。 */
  lastUsedAt: Date | null;
}

export type AgentAuthFailure =
  | "missing_token"
  | "invalid_token"
  | "inactive_credential"
  | "expired_credential"
  | "user_unavailable";

export const AGENT_AUTH_FAILURE_MESSAGE: Record<AgentAuthFailure, string> = {
  missing_token: "缺少 Agent 令牌",
  invalid_token: "Agent 令牌无效",
  inactive_credential: "Agent 令牌已停用或已吊销",
  expired_credential: "Agent 令牌已过期",
  user_unavailable: "Agent 令牌绑定的用户已停用或已删除",
};

/** 计算令牌哈希。 */
export function hashAgentToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

/**
 * 生成一枚新令牌。
 * @returns token 明文（仅此一次可见）、tokenHash 入库值、tokenPrefix 展示用前缀
 */
export function generateAgentToken(): {
  token: string;
  tokenHash: string;
  tokenPrefix: string;
} {
  const secret = randomBytes(TOKEN_SECRET_BYTES).toString("base64url");
  const token = `${AGENT_TOKEN_PREFIX}${secret}`;
  return {
    token,
    tokenHash: hashAgentToken(token),
    tokenPrefix: token.slice(0, AGENT_TOKEN_PREFIX.length + 6),
  };
}

/**
 * 从请求头取出令牌。
 * 主通道：`Authorization: Bearer <token>`（MCP 标准）；`X-Agent-Token` 作为调试便利。
 */
export function extractAgentToken(req: Request): string | null {
  const auth = req.headers.get("authorization");
  if (auth) {
    const matched = /^Bearer\s+(.+)$/i.exec(auth.trim());
    const candidate = matched?.[1]?.trim();
    if (candidate) return candidate;
  }
  const direct = req.headers.get("x-agent-token")?.trim();
  return direct ? direct : null;
}

/**
 * 校验令牌并解析出绑定身份。
 * @returns 成功返回 AgentPrincipal；失败返回失败原因
 */
export async function resolveAgentPrincipal(
  token: string
): Promise<AgentPrincipal | AgentAuthFailure> {
  const credential = await prisma.agentCredential.findUnique({
    where: { tokenHash: hashAgentToken(token) },
    select: {
      id: true,
      name: true,
      isActive: true,
      expiresAt: true,
      revokedAt: true,
      lastUsedAt: true,
      permissions: { select: { permission: { select: { code: true } } } },
      user: {
        select: {
          id: true,
          username: true,
          name: true,
          role: true,
          isActive: true,
          deletedAt: true,
          sessionVersion: true,
          storeScopeMode: true,
          storeScopes: { select: { storeId: true } },
          roleRef: {
            select: {
              name: true,
              isActive: true,
              deletedAt: true,
              permissions: { select: { permission: { select: { code: true } } } },
            },
          },
        },
      },
    },
  });

  if (!credential) return "invalid_token";
  if (!credential.isActive || credential.revokedAt) return "inactive_credential";
  if (credential.expiresAt && credential.expiresAt.getTime() <= Date.now()) {
    return "expired_credential";
  }
  if (!credential.user.isActive || credential.user.deletedAt) {
    return "user_unavailable";
  }
  const role = credential.user.roleRef;
  const userPermissions = new Set(
    role && role.isActive && role.deletedAt == null
      ? (role.permissions ?? []).map((item) => item.permission.code)
      : []
  );
  const permissionCodes = (credential.permissions ?? [])
    .map((item) => item.permission.code)
    .filter((code) => userPermissions.has(code));

  return {
    credentialId: credential.id,
    credentialName: credential.name,
    userId: credential.user.id,
    username: credential.user.username,
    name: credential.user.name,
    role: role?.name ?? credential.user.role,
    permissionCodes,
    storeScopeMode: credential.user.storeScopeMode === "assigned" ? "assigned" : "all",
    storeIds: (credential.user.storeScopes ?? []).map((item) => item.storeId),
    sessionVersion: credential.user.sessionVersion,
    lastUsedAt: credential.lastUsedAt,
  };
}

/**
 * 单令牌固定窗口限流。
 * @see {@link agentRateLimiter} 实现位于 lib/server/agent-rate-limit.ts
 */
export function checkAgentRateLimit(credentialId: number): {
  allowed: boolean;
  retryAfterSeconds: number;
} {
  return agentRateLimiter.consume(credentialId);
}

/**
 * 记录令牌最近使用时间。
 * 节流：同一枚令牌一分钟内最多写一次，避免每次请求都产生一条 UPDATE。
 */
export async function touchAgentCredential(
  credentialId: number,
  lastUsedAt: Date | null
): Promise<void> {
  const now = Date.now();
  if (lastUsedAt && now - lastUsedAt.getTime() < TOUCH_THROTTLE_MS) return;
  try {
    await prisma.agentCredential.update({
      where: { id: credentialId },
      data: { lastUsedAt: new Date() },
    });
  } catch (err) {
    logger.warn(
      { err, credentialId },
      "更新 Agent 凭证最近使用时间失败"
    );
  }
}
