import { NextRequest } from "next/server";
import { prisma } from "@/lib/server/prisma";
import { badRequest, internalError, notFound, success } from "@/lib/server/api-response";
import { updateRoleSchema } from "@/lib/server/schemas/rbac";
import { validateBody } from "@/lib/server/validate";
import { findPermissionConsistencyIssues, isPermissionCode } from "@/lib/shared/permissions";
import { getUserFromRequest, logOperation } from "@/lib/server/api-auth";
import { logger } from "@/lib/server/logger";

function parseId(value: string): number | null {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}

/** 角色详情：含绑定用户清单（停用 / 删除前的核对与右栏「绑定 N 人」弹窗共用） */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const roleId = parseId(id);
    if (!roleId) return badRequest("角色 ID 无效");
    const role = await prisma.role.findFirst({
      where: { id: roleId, deletedAt: null },
      select: {
        id: true,
        code: true,
        name: true,
        description: true,
        isSystem: true,
        isActive: true,
        users: {
          where: { deletedAt: null },
          select: { id: true, username: true, name: true, isActive: true },
          orderBy: { id: "asc" },
        },
      },
    });
    if (!role) return notFound("角色不存在");
    return success(role);
  } catch (err) {
    logger.error({ err }, "GET /api/roles/[id] failed");
    return internalError("获取角色详情失败");
  }
}

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const roleId = parseId(id);
    if (!roleId) return badRequest("角色 ID 无效");
    const body = await req.json();
    const validation = validateBody(updateRoleSchema, body);
    if (!validation.success) return validation.response;
    const { name, description, isActive, permissionCodes } = validation.data;

    const existing = await prisma.role.findUnique({
      where: { id: roleId },
      include: { _count: { select: { users: { where: { deletedAt: null } } } } },
    });
    if (!existing || existing.deletedAt) return notFound("角色不存在");

    if (existing.code === "admin") {
      if (isActive === false || permissionCodes != null) {
        return badRequest("系统管理员角色不可停用或修改权限");
      }
      if (name !== undefined && name !== existing.name) {
        return badRequest("系统管理员角色不可重命名");
      }
    }
    if (isActive === false && existing.isActive && existing._count.users > 0) {
      return badRequest(`角色仍被 ${existing._count.users} 名用户使用，请先调整用户角色后再停用`);
    }

    let resolvedPermissionIds: number[] | null = null;
    if (permissionCodes) {
      const uniqueCodes = [...new Set(permissionCodes)];
      const invalidCodes = uniqueCodes.filter((item) => !isPermissionCode(item));
      if (invalidCodes.length > 0) {
        return badRequest(`包含无效权限：${invalidCodes.join(", ")}`);
      }
      const permissions = await prisma.permission.findMany({
        where: { code: { in: uniqueCodes } },
        select: { id: true, code: true },
      });
      if (permissions.length !== uniqueCodes.length) {
        const found = new Set(permissions.map((p) => p.code));
        const missing = uniqueCodes.filter((item) => !found.has(item));
        return badRequest(`权限目录缺少以下权限，请先执行 seed：${missing.join(", ")}`);
      }
      const inconsistentModules = findPermissionConsistencyIssues(uniqueCodes);
      if (inconsistentModules.length > 0) {
        return badRequest(`以下模块勾选了写权限但缺少「查看」：${inconsistentModules.join("、")}`);
      }
      resolvedPermissionIds = permissions.map((item) => item.id);
    }

    const renamed = name !== undefined && name !== existing.name;
    const role = await prisma.$transaction(async (tx) => {
      await tx.role.update({
        where: { id: roleId },
        data: { name, description, isActive },
      });
      if (renamed) {
        await tx.user.updateMany({ where: { roleId }, data: { role: name } });
      }
      if (resolvedPermissionIds) {
        await tx.rolePermission.deleteMany({ where: { roleId } });
        if (resolvedPermissionIds.length > 0) {
          await tx.rolePermission.createMany({
            data: resolvedPermissionIds.map((permissionId) => ({ roleId, permissionId })),
            skipDuplicates: true,
          });
        }
      }
      return tx.role.findUnique({
        where: { id: roleId },
        select: {
          id: true,
          code: true,
          name: true,
          description: true,
          isSystem: true,
          isActive: true,
          permissions: { select: { permission: { select: { code: true } } } },
          _count: { select: { users: { where: { deletedAt: null } } } },
        },
      });
    });

    const user = getUserFromRequest(req);
    if (user) {
      const changes: string[] = [];
      if (renamed) changes.push(`改名「${existing.name}」→「${name}」`);
      if (description !== undefined && description !== existing.description) changes.push("更新说明");
      if (isActive !== undefined && isActive !== existing.isActive) changes.push(isActive ? "启用" : "停用");
      if (resolvedPermissionIds) changes.push(`更新权限（${resolvedPermissionIds.length} 项）`);
      await logOperation(req, {
        action: "UPDATE",
        entity: "Role",
        entityId: roleId,
        description: `更新角色 ${existing.code}：${changes.length > 0 ? changes.join("、") : "保存"}`,
      });
    }
    return success(role);
  } catch (err) {
    logger.error({ err }, "PUT /api/roles/[id] failed");
    return internalError("更新角色失败");
  }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const roleId = parseId(id);
    if (!roleId) return badRequest("角色 ID 无效");
    const existing = await prisma.role.findUnique({
      where: { id: roleId },
      include: { _count: { select: { users: { where: { deletedAt: null } } } } },
    });
    if (!existing || existing.deletedAt) return notFound("角色不存在");
    if (existing.isSystem) return badRequest("系统预置角色不可删除");
    if (existing._count.users > 0) return badRequest("角色仍被用户使用，不可删除");
    await prisma.role.update({ where: { id: roleId }, data: { deletedAt: new Date(), isActive: false } });
    const user = getUserFromRequest(req);
    if (user) {
      await logOperation(req, {
        action: "DELETE",
        entity: "Role",
        entityId: roleId,
        description: `删除角色: ${existing.name}（${existing.code}）`,
      });
    }
    return success({ success: true });
  } catch (err) {
    logger.error({ err }, "DELETE /api/roles/[id] failed");
    return internalError("删除角色失败");
  }
}
