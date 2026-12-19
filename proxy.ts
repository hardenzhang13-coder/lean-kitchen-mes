import { jwtVerify, SignJWT } from "jose";
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { SESSION_SECRET } from "@/lib/server/env-check";
import { prisma } from "@/lib/server/prisma";
import { logger } from "@/lib/server/logger";
import { authorizeApi, authorizePage } from "@/lib/server/authorization";
import {
  SESSION_RENEW_AHEAD_SECONDS,
  SESSION_TTL_SECONDS,
} from "@/lib/shared/session-config";
import {
  AGENT_AUTH_FAILURE_MESSAGE,
  checkAgentRateLimit,
  extractAgentToken,
  resolveAgentPrincipal,
  touchAgentCredential,
} from "@/lib/server/agent-auth";
import { AGENT_API_PREFIX } from "@/lib/shared/agent-protocol";

interface SessionTokenPayload {
  userId: number;
  username: string;
  name?: string | null;
  role?: string | null;
  sessionVersion: number;
  exp?: number;
}

interface CurrentUser {
  id: number;
  username: string;
  name: string | null;
  role: string | null;
  sessionVersion: number;
}

type SessionResult =
  | { status: "ok"; user: CurrentUser; renewedToken?: string }
  | { status: "unauthenticated" }
  | { status: "unavailable" };

function cookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.FORCE_HTTPS === "true",
    sameSite: "lax" as const,
    maxAge: SESSION_TTL_SECONDS,
    path: "/",
  };
}

function jsonError(message: string, code: string, status: number): NextResponse {
  return NextResponse.json({ success: false, error: message, code }, { status });
}

function finalize(
  response: NextResponse,
  result: Extract<SessionResult, { status: "ok" }>
): NextResponse {
  if (result.renewedToken) {
    response.cookies.set("session", result.renewedToken, cookieOptions());
  }
  return response;
}

async function resolveSession(req: NextRequest): Promise<SessionResult> {
  const token = req.cookies.get("session")?.value;
  if (!token) return { status: "unauthenticated" };

  let payload: SessionTokenPayload;
  try {
    const verified = await jwtVerify(token, SESSION_SECRET, { clockTolerance: 60 });
    payload = verified.payload as unknown as SessionTokenPayload;
  } catch {
    return { status: "unauthenticated" };
  }

  if (!payload.userId || !payload.sessionVersion) {
    return { status: "unauthenticated" };
  }

  try {
    const user = await prisma.user.findUnique({
      where: { id: payload.userId },
      select: {
        id: true,
        username: true,
        name: true,
        role: true,
        roleRef: { select: { name: true } },
        isActive: true,
        sessionVersion: true,
        deletedAt: true,
      },
    });
    if (
      !user ||
      !user.isActive ||
      user.deletedAt ||
      user.sessionVersion !== payload.sessionVersion
    ) {
      return { status: "unauthenticated" };
    }

    const current: CurrentUser = {
      id: user.id,
      username: user.username,
      name: user.name,
      role: user.roleRef?.name ?? user.role,
      sessionVersion: user.sessionVersion,
    };

    let renewedToken: string | undefined;
    const remaining = (payload.exp ?? 0) - Math.floor(Date.now() / 1000);
    if (remaining < SESSION_RENEW_AHEAD_SECONDS) {
      renewedToken = await new SignJWT({
        userId: current.id,
        username: current.username,
        name: current.name,
        role: current.role,
        sessionVersion: current.sessionVersion,
      })
        .setProtectedHeader({ alg: "HS256" })
        .setIssuedAt()
        .setExpirationTime(Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS)
        .sign(SESSION_SECRET);
    }

    return { status: "ok", user: current, renewedToken };
  } catch (err) {
    logger.error({ err }, "proxy session lookup failed");
    return { status: "unavailable" };
  }
}

function requestWithIdentity(req: NextRequest, user: CurrentUser): Headers {
  const headers = new Headers(req.headers);
  headers.set("x-user-id", String(user.id));
  headers.set("x-username", encodeURIComponent(user.username));
  headers.set("x-user-name", encodeURIComponent(user.name ?? ""));
  headers.set("x-user-role", encodeURIComponent(user.role ?? ""));
  headers.set("x-user-session-version", String(user.sessionVersion));
  return headers;
}

/**
 * 机器令牌通道：只放行 MCP 端点。
 *
 * 令牌解析为绑定用户后，复用同一套身份注入头，因此下游的 access-control 判定、
 * getUserFromRequest 与 logOperation 与人工操作完全一致——Agent 的每次写入都记在
 * 它所代表的人名下。
 *
 * 带机器令牌访问凭证管理或任何业务 API 一律 401：Agent 的权限面必须小于对应用户的手工权限面。
 */
async function handleAgentRequest(req: NextRequest): Promise<NextResponse> {
  const token = extractAgentToken(req);
  if (!token) {
    return jsonError(
      AGENT_AUTH_FAILURE_MESSAGE.missing_token,
      "AGENT_TOKEN_MISSING",
      401
    );
  }

  let principal: Awaited<ReturnType<typeof resolveAgentPrincipal>>;
  try {
    principal = await resolveAgentPrincipal(token);
  } catch (err) {
    logger.error({ err }, "Agent 令牌解析失败");
    return jsonError("认证服务暂时不可用", "AUTH_SERVICE_UNAVAILABLE", 503);
  }

  if (typeof principal === "string") {
    return jsonError(
      AGENT_AUTH_FAILURE_MESSAGE[principal],
      "AGENT_TOKEN_INVALID",
      401
    );
  }

  const limit = checkAgentRateLimit(principal.credentialId);
  if (!limit.allowed) {
    return NextResponse.json(
      {
        success: false,
        error: "请求过于频繁，请稍后再试",
        code: "RATE_LIMITED",
        retryAfterSeconds: limit.retryAfterSeconds,
      },
      {
        status: 429,
        headers: { "Retry-After": String(limit.retryAfterSeconds) },
      }
    );
  }

  if (principal.permissionCodes.length === 0) {
    return jsonError("无权限", "FORBIDDEN", 403);
  }

  void touchAgentCredential(principal.credentialId, principal.lastUsedAt);

  const headers = requestWithIdentity(req, {
    id: principal.userId,
    username: principal.username,
    name: principal.name,
    role: principal.role,
    sessionVersion: principal.sessionVersion,
  });
  headers.set("x-agent-credential-id", String(principal.credentialId));
  headers.set("x-agent-credential-name", encodeURIComponent(principal.credentialName));
  return NextResponse.next({ request: { headers } });
}

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const isLoginPage = pathname === "/login";

  if (pathname.startsWith("/api/auth/")) {
    // 必须把原始请求头透传下去：Next 16 Turbopack dev 下裸 next() 会丢失请求体，
    // 导致 /api/auth/* 的路由处理器收不到请求而被判 404（本地登录接口不可用）。
    return NextResponse.next({ request: { headers: req.headers } });
  }
  if (pathname === "/api/health") {
    return NextResponse.next();
  }

  // 机器令牌通道：只放行 MCP 端点，凭证管理仍使用人工会话。
  if (pathname === `${AGENT_API_PREFIX}mcp`) {
    return handleAgentRequest(req);
  }

  const result = await resolveSession(req);

  if (isLoginPage) {
    if (result.status === "ok") {
      return NextResponse.redirect(new URL("/", req.url));
    }
    return NextResponse.next();
  }

  if (result.status === "unavailable") {
    return jsonError("认证服务暂时不可用", "AUTH_SERVICE_UNAVAILABLE", 503);
  }

  if (result.status === "unauthenticated") {
    const response = pathname.startsWith("/api/")
      ? jsonError("Unauthorized", "UNAUTHORIZED", 401)
      : NextResponse.redirect(new URL("/login", req.url));
    response.cookies.delete("session");
    return response;
  }

  const { user } = result;
  if (pathname.startsWith("/api/")) {
    if (!(await authorizeApi(user.id, pathname, req.method))) {
      return finalize(jsonError("无权限", "FORBIDDEN", 403), result);
    }
    return finalize(
      NextResponse.next({ request: { headers: requestWithIdentity(req, user) } }),
      result
    );
  }

  if (!(await authorizePage(user.id, pathname))) {
    return finalize(NextResponse.rewrite(new URL("/forbidden", req.url)), result);
  }

  return finalize(
    NextResponse.next({ request: { headers: requestWithIdentity(req, user) } }),
    result
  );
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.).*)"],
};
