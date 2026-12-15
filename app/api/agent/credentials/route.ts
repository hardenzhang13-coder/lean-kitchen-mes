import { NextRequest } from "next/server";
import { prisma } from "@/lib/server/prisma";
import { getUserFromRequest, logOperation } from "@/lib/server/api-auth";
import { badRequest, created, internalError, paginated } from "@/lib/server/api-response";
import { createAgentCredentialSchema, agentCredentialQuerySchema } from "@/lib/server/schemas/agent-credential";
import { validateBody, validateQuery } from "@/lib/server/validate";
import { generateAgentToken } from "@/lib/server/agent-auth";
import { logger } from "@/lib/server/logger";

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
    const { name, userId, expiresAt } = validation.data;
    if (expiresAt && expiresAt.getTime() <= Date.now()) return badRequest("过期时间必须晚于当前时间");

    const boundUser = await prisma.user.findFirst({
      where: { id: userId, isActive: true, deletedAt: null },
      select: { id: true },
    });
    if (!boundUser) return badRequest("绑定用户不存在或已停用");

    const token = generateAgentToken();
    const credential = await prisma.agentCredential.create({
      data: {
        name,
        userId,
        tokenHash: token.tokenHash,
        tokenPrefix: token.tokenPrefix,
        expiresAt,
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
