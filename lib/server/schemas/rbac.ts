import { z } from "zod";
import { paginationQuerySchema } from "./common";

const permissionCodesSchema = z.array(z.string().min(1).max(100)).min(1, "至少选择一个权限");

export const createRoleSchema = z.object({
  code: z.string().trim().min(2).max(50).regex(/^[a-z][a-z0-9_]*$/, "角色编码只能使用小写字母、数字和下划线").optional(),
  name: z.string().trim().min(1).max(50),
  description: z.string().trim().max(200).optional(),
  /** 省略时服务端应用 DEFAULT_NEW_ROLE_PERMISSIONS 默认最小权限 */
  permissionCodes: permissionCodesSchema.optional(),
});

export const updateRoleSchema = z.object({
  name: z.string().trim().min(1).max(50).optional(),
  description: z.string().trim().max(200).optional(),
  isActive: z.boolean().optional(),
  permissionCodes: permissionCodesSchema.optional(),
});

export const roleQuerySchema = paginationQuerySchema;
export const permissionQuerySchema = paginationQuerySchema;
