import { randomBytes } from "node:crypto";
import { NextRequest } from "next/server";
import { prisma } from "@/lib/server/prisma";
import { badRequest, conflict, created, internalError, paginated } from "@/lib/server/api-response";
import { createRoleSchema, roleQuerySchema } from "@/lib/server/schemas/rbac";
import { validateBody, validateQuery } from "@/lib/server/validate";
import { DEFAULT_NEW_ROLE_PERMISSIONS, findPermissionConsistencyIssues, isPermissionCode } from "@/lib/shared/permissions";
import { getUserFromRequest, logOperation } from "@/lib/server/api-auth";
import { logger } from "@/lib/server/logger";

const roleSelect = {
  id: true,
  code: true,
  name: true,
  description: true,
  isSystem: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
  permissions: { select: { permission: { select: { code: true } } } },
  _count: { select: { users: { where: { deletedAt: null } } } },
} as const;

export async function GET(req: NextRequest) {
  try {
    const validation = validateQuery(roleQuerySchema, new URL(req.url).searchParams);
    if (!validation.success) return validation.response;
    const { page, pageSize } = validation.data;
    const where = { deletedAt: null };
    const [rows, totalItems] = await Promise.all([
      prisma.role.findMany({
        where,
        orderBy: [{ isSystem: "desc" }, { id: "asc" }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: roleSelect,
      }),
      prisma.role.count({ where }),
    ]);
    return paginated(rows, { page, pageSize, totalItems, totalPages: Math.ceil(totalItems / pageSize) });
  } catch (err) {
    logger.error({ err }, "GET /api/roles failed");
    return internalError("获取角色列表失败");
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const validation = validateBody(createRoleSchema, body);
    if (!validation.success) return validation.response;
    const { code: rawCode, name, description, permissionCodes } = validation.data;
    const code = rawCode?.trim() || `role_${randomBytes(4).toString("hex")}`;
    const uniqueCodes = [...new Set(permissionCodes ?? DEFAULT_NEW_ROLE_PERMISSIONS)];
    const invalidCodes = uniqueCodes.filter((item) => !isPermissionCode(item));
    if (invalidCodes.length > 0) {
      return badRequest(`包含无效权限：${invalidCodes.join(", ")}`);
    }
    const inconsistentModules = findPermissionConsistencyIssues(uniqueCodes);
    if (inconsistentModules.length > 0) {
      return badRequest(`以下模块勾选了写权限但缺少「查看」：${inconsistentModules.join("、")}`);
    }
    const existing = await prisma.role.findUnique({ where: { code } });
    if (existing) return conflict("角色编码已存在");
    const permissions = await prisma.permission.findMany({
      where: { code: { in: uniqueCodes } },
      select: { id: true, code: true },
    });
    if (permissions.length !== uniqueCodes.length) {
      const found = new Set(permissions.map((p) => p.code));
      const missing = uniqueCodes.filter((item) => !found.has(item));
      return badRequest(`权限目录缺少以下权限，请先执行 seed：${missing.join(", ")}`);
    }
    const role = await prisma.role.create({
      data: {
        code,
        name,
        description,
        permissions: { create: permissions.map((item) => ({ permissionId: item.id })) },
      },
      select: roleSelect,
    });
    const user = getUserFromRequest(req);
    if (user) {
      await logOperation(req, {
        action: "CREATE",
        entity: "Role",
        entityId: role.id,
        description: `创建角色: ${role.name}（${role.code}，${permissions.length} 项权限）`,
      });
    }
    return created(role);
  } catch (err) {
    logger.error({ err }, "POST /api/roles failed");
    return internalError("创建角色失败");
  }
}
