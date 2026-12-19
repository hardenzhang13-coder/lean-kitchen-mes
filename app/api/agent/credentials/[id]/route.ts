import { NextRequest } from "next/server";
import { prisma } from "@/lib/server/prisma";
import { getUserFromRequest, logOperation } from "@/lib/server/api-auth";
import { badRequest, internalError, notFound, success } from "@/lib/server/api-response";
import { updateAgentCredentialSchema } from "@/lib/server/schemas/agent-credential";
import { validateBody } from "@/lib/server/validate";
import { logger } from "@/lib/server/logger";
import { getAuthorizationContext } from "@/lib/server/authorization";
import { isPermissionCode } from "@/lib/shared/permissions";

function parseId(value: string): number | null {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = getUserFromRequest(req);
    if (!user) return badRequest("登录已过期");
    const { id } = await params;
    const credentialId = parseId(id);
    if (!credentialId) return badRequest("凭证 ID 无效");
    const body = await req.json();
    const validation = validateBody(updateAgentCredentialSchema, body);
    if (!validation.success) return validation.response;

    const existing = await prisma.agentCredential.findUnique({ where: { id: credentialId } });
    if (!existing) return notFound("Agent 凭证不存在");

    if (validation.data.action === "update_scope") {
      const codes = validation.data.permissionCodes;
      if (codes.some((code) => !isPermissionCode(code))) return badRequest("包含无效 Agent 权限");
      const authorization = await getAuthorizationContext(existing.userId);
      if (!authorization) return badRequest("绑定用户不可用");
      const allowedCodes = codes.filter((code) => authorization.permissions.has(code));
      if (allowedCodes.length !== new Set(codes).size) return badRequest("Agent 权限不能超过绑定用户权限");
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
      await prisma.$transaction(async (tx) => {
        await tx.agentCredentialPermission.deleteMany({ where: { credentialId } });
        if (permissionRows.length > 0) {
          await tx.agentCredentialPermission.createMany({
            data: permissionRows.map((item) => ({ credentialId, permissionId: item.id })),
            skipDuplicates: true,
          });
        }
      });
      await logOperation(req, {
        action: "UPDATE",
        entity: "AgentCredential",
        entityId: credentialId,
        description: `更新 Agent 凭证作用域: ${existing.name}（${allowedCodes.join(", ")}）`,
      });
      return success({ id: credentialId, permissionCodes: allowedCodes });
    }

    const credential = await prisma.agentCredential.update({
      where: { id: credentialId },
      data: validation.data.action === "activate"
        ? { isActive: true, revokedAt: null }
        : validation.data.action === "deactivate"
          ? { isActive: false }
          : { isActive: false, revokedAt: new Date() },
    });
    await logOperation(req, {
      action: "UPDATE",
      entity: "AgentCredential",
      entityId: credential.id,
      description: `${validation.data.action} Agent 凭证: ${credential.name}`,
    });
    return success({
      id: credential.id,
      name: credential.name,
      tokenPrefix: credential.tokenPrefix,
      isActive: credential.isActive,
      revokedAt: credential.revokedAt,
    });
  } catch (err) {
    logger.error({ err }, "更新 Agent 凭证失败");
    return internalError("更新 Agent 凭证失败");
  }
}
