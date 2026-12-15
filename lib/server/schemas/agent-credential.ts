import { z } from "zod";
import { paginationQuerySchema } from "./common";

export const createAgentCredentialSchema = z.object({
  name: z.string().trim().min(1, "凭证名称不能为空").max(50, "凭证名称不能超过 50 字"),
  userId: z.number().int().positive("请选择绑定用户"),
  expiresAt: z.coerce.date().optional(),
});

export const updateAgentCredentialSchema = z.object({
  action: z.enum(["activate", "deactivate", "revoke"]),
});

export const agentCredentialQuerySchema = paginationQuerySchema;
