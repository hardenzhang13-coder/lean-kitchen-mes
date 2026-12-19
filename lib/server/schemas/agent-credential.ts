import { z } from "zod";
import { paginationQuerySchema } from "./common";

export const createAgentCredentialSchema = z.object({
  name: z.string().trim().min(1, "凭证名称不能为空").max(50, "凭证名称不能超过 50 字"),
  userId: z.number().int().positive("请选择绑定用户"),
  expiresAt: z.coerce.date().optional(),
  permissionCodes: z.array(z.string().min(1).max(100)).min(1, "至少选择一个 Agent 权限"),
});

export const updateAgentCredentialSchema = z.discriminatedUnion("action", [
  z.object({ action: z.enum(["activate", "deactivate", "revoke"]) }),
  z.object({
    action: z.literal("update_scope"),
    permissionCodes: z.array(z.string().min(1).max(100)).min(1, "至少选择一个 Agent 权限"),
  }),
]);

export const agentCredentialQuerySchema = paginationQuerySchema;
