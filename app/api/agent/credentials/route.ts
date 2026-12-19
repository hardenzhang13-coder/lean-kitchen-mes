import { NextRequest } from "next/server";
import { prisma } from "@/lib/server/prisma";
import { getUserFromRequest, logOperation } from "@/lib/server/api-auth";
import { badRequest, created, internalError, paginated } from "@/lib/server/api-response";
import { createAgentCredentialSchema, agentCredentialQuerySchema } from "@/lib/server/schemas/agent-credential";
import { validateBody, validateQuery } from "@/lib/server/validate";
import { generateAgentToken } from "@/lib/server/agent-auth";
import { logger } from "@/lib/server/logger";
import { getAuthorizationContext } from "@/lib/server/authorization";
import { isPermissionCode } from "@/lib/shared/permissions";

const credentialSelect = {
  id: true,
  name: true,
  tokenPrefix: true,
  userId: true,
  isActive: true,
  expiresAt: true,
  lastUsedAt: true,
  revokedAt: true,
  createdAt: true,
  user: { select: { id: true, username: true, name: true } },
  permissions: { select: { permission: { select: { code: true } } } },
} as const;

export async function GET(req: NextRequest) {
  try {
    const validation = validateQuery(agentCredentialQuerySchema, new URL(req.url).searchParams);
    if (!validation.success) return validation.response;
    const { page, pageSize } = validation.data;
    const where = { revokedAt: null };
    const [rows, totalItems] = await Promise.all([
      prisma.agentCredential.findMany({
        where,
        orderBy: { id: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: credentialSelect,
      }),
      prisma.agentCredential.count({ where }),
    ]);
    return paginated(rows, { page, pageSize, totalItems, totalPages: Math.ceil(totalItems / pageSize) });
  } catch (err) {
    logger.error({ err }, "获取 Agent 凭证失败");
    return internalError("获取 Agent 凭证失败");
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = getUserFromRequest(req);
    if (!user) return badRequest("登录已过期");
    const body = await req.json();
    const validation = validateBody(createAgentCredentialSchema, body);
    if (!validation.success) return validation.response;
    const { name, userId, expiresAt, permissionCodes } = validation.data;
    if (expiresAt && expiresAt.getTime() <= Date.now()) return badRequest("过期时间必须晚于当前时间");

    const boundUser = await prisma.user.findFirst({
      where: { id: userId, isActive: true, deletedAt: null },
      select: { id: true },
    });
    if (!boundUser) return badRequest("绑定用户不存在或已停用");
    if (permissionCodes.some((code) => !isPermissionCode(code))) return badRequest("包含无效 Agent 权限");
    const authorization = await getAuthorizationContext(userId);
    if (!authorization) return badRequest("绑定用户不可用");
    const allowedCodes = permissionCodes.filter((code) => authorization.permissions.has(code));
    if (allowedCodes.length !== new Set(permissionCodes).size) {
      return badRequest("Agent 权限不能超过绑定用户权限");
    }
    const uniqueAllowed = [...new Set(allowedCodes)];
    const permissionRows = await prisma.permission.findMany({
      where: { code: { in: uniqueAllowed } },
      select: { id: true, code: true },
    });
    if (permissionRows.length !== uniqueAllowed.length) {
      const found = new Set(permissionRows.map((p) => p.code));
      const missing = uniqueAllowed.filter((item) => !found.has(item));
      return badRequest(`权限目录缺少以下权限，请先执行 seed：${missing.join(", ")}`);
    }

    const token = generateAgentToken();
    const credential = await prisma.agentCredential.create({
      data: {
        name,
        userId,
        tokenHash: token.tokenHash,
        tokenPrefix: token.tokenPrefix,
        expiresAt,
        permissions: { create: permissionRows.map((item) => ({ permissionId: item.id })) },
      },
      select: credentialSelect,
    });
    await logOperation(req, {
      action: "CREATE",
      entity: "AgentCredential",
      entityId: credential.id,
      description: `签发 Agent 凭证: ${credential.name}（用户 ${credential.user.username}）`,
    });
    return created({ credential, token: token.token });
  } catch (err) {
    logger.error({ err }, "签发 Agent 凭证失败");
    return internalError("签发 Agent 凭证失败");
  }
}
