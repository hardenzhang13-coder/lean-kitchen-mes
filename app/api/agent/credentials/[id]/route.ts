import { NextRequest } from "next/server";
import { prisma } from "@/lib/server/prisma";
import { getUserFromRequest, logOperation } from "@/lib/server/api-auth";
import { badRequest, internalError, notFound, success } from "@/lib/server/api-response";
import { updateAgentCredentialSchema } from "@/lib/server/schemas/agent-credential";
import { validateBody } from "@/lib/server/validate";
import { logger } from "@/lib/server/logger";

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
