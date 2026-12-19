import { NextRequest } from "next/server";
import bcrypt from "bcryptjs";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/server/prisma";
import { getUserFromRequest, logOperation } from "@/lib/server/api-auth";
import { badRequest, internalError, notFound, success, unauthorized } from "@/lib/server/api-response";
import { updateUserSchema } from "@/lib/server/schemas/auth";
import { validateBody } from "@/lib/server/validate";
import { resolveRoleForUser } from "@/lib/server/authorization";
import { logger } from "@/lib/server/logger";

const publicFields = {
  id: true,
  username: true,
  name: true,
  role: true,
  roleId: true,
  storeScopeMode: true,
  roleRef: { select: { id: true, code: true, name: true } },
  storeScopes: { select: { storeId: true } },
  isActive: true,
  createdAt: true,
  updatedAt: true,
};

function parseId(value: string): number | null {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = getUserFromRequest(req);
    if (!user) return unauthorized();
    const { id } = await params;
    const targetId = parseId(id);
    if (!targetId) return badRequest("用户 ID 无效");

    const row = await prisma.user.findUnique({
      where: { id: targetId, deletedAt: null },
      select: publicFields,
    });
    if (!row) return notFound("用户不存在");
    return success(row);
  } catch (err) {
    logger.error({ err }, "GET /api/users/[id] failed");
    return internalError("获取用户失败");
  }
}

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = getUserFromRequest(req);
    if (!user) return unauthorized();
    const { id } = await params;
    const targetId = parseId(id);
    if (!targetId) return badRequest("用户 ID 无效");

    const body = await req.json();
    const validation = validateBody(updateUserSchema, body);
    if (!validation.success) return validation.response;

    const { username, name, role, roleId, password, isActive, storeScopeMode, storeIds } = validation.data;

    if (name !== undefined && !name.trim()) return badRequest("姓名不能为空");

    const resolvedRole = roleId !== undefined || role !== undefined
      ? await resolveRoleForUser(roleId, role)
      : null;
    if ((roleId !== undefined || role !== undefined) && !resolvedRole) {
      return badRequest("角色不存在或已停用");
    }
    if (storeScopeMode === "assigned" && (!storeIds || storeIds.length === 0)) {
      return badRequest("指定门店范围时至少选择一家门店");
    }
    const uniqueStoreIds = storeIds ? [...new Set(storeIds)] : undefined;
    if (uniqueStoreIds && uniqueStoreIds.length > 0) {
      const count = await prisma.store.count({
        where: { id: { in: uniqueStoreIds }, deletedAt: null, isActive: true },
      });
      if (count !== uniqueStoreIds.length) return badRequest("包含无效门店");
    }
    if (targetId === user.userId && isActive === false) {
      return badRequest("不能停用当前登录用户");
    }

    const existing = await prisma.user.findUnique({
      where: { id: targetId, deletedAt: null },
      include: { roleRef: { select: { code: true, name: true } } },
    });
    if (!existing) return notFound("用户不存在");

    const losesAdmin = existing.roleRef?.code === "admin" &&
      (isActive === false || (resolvedRole != null && resolvedRole.id !== existing.roleId));
    if (losesAdmin) {
      if (targetId === user.userId && resolvedRole != null && resolvedRole.id !== existing.roleId) {
        return badRequest("不能将当前管理员账号降权");
      }
      const otherAdmins = await prisma.user.count({
        where: {
          id: { not: targetId },
          isActive: true,
          deletedAt: null,
          roleRef: { code: "admin", isActive: true, deletedAt: null },
        },
      });
      if (otherAdmins === 0) return badRequest("系统至少保留一个有效管理员");
    }

    if (username !== undefined && username.trim() !== existing.username) {
      const duplicate = await prisma.user.findUnique({ where: { username: username.trim() } });
      if (duplicate) return badRequest("账号已存在");
    }

    const data: Prisma.UserUpdateInput = {};
    if (username !== undefined) data.username = username.trim();
    if (name !== undefined) data.name = name.trim();
    if (resolvedRole) {
      data.role = resolvedRole.name;
      data.roleRef = { connect: { id: resolvedRole.id } };
    }
    if (password?.trim()) data.password = await bcrypt.hash(password.trim(), 10);
    if (isActive !== undefined) data.isActive = isActive;
    if (storeScopeMode !== undefined) data.storeScopeMode = storeScopeMode;

    const scopeChanged = storeScopeMode !== undefined || storeIds !== undefined;
    if (
      username !== undefined ||
      role !== undefined ||
      roleId !== undefined ||
      scopeChanged ||
      password?.trim() ||
      isActive !== undefined
    ) {
      data.sessionVersion = { increment: 1 };
    }

    const row = await prisma.$transaction(async (tx) => {
      await tx.user.update({ where: { id: targetId }, data });
      if (scopeChanged) {
        await tx.userStoreScope.deleteMany({ where: { userId: targetId } });
        if (storeScopeMode === "assigned" && uniqueStoreIds && uniqueStoreIds.length > 0) {
          await tx.userStoreScope.createMany({
            data: uniqueStoreIds.map((storeId) => ({ userId: targetId, storeId })),
            skipDuplicates: true,
          });
        }
      }
      return tx.user.findUnique({ where: { id: targetId }, select: publicFields });
    });
    if (!row) return notFound("用户不存在");

    const changes: string[] = [];
    if (resolvedRole && resolvedRole.id !== existing.roleId) {
      changes.push(`角色「${existing.roleRef?.name ?? existing.role ?? "-"}」→「${resolvedRole.name}」`);
    }
    if (scopeChanged) {
      changes.push(storeScopeMode === "assigned" ? `门店范围设为 ${uniqueStoreIds?.length ?? 0} 家` : "门店范围设为全部门店");
    }
    if (isActive !== undefined && isActive !== existing.isActive) changes.push(isActive ? "启用" : "停用");
    if (password?.trim()) changes.push("重置密码");
    if (name !== undefined && name.trim() !== existing.name) changes.push("更新姓名");
    if (username !== undefined && username.trim() !== existing.username) changes.push("更新账号");

    await logOperation(req, {
      action: "UPDATE",
      entity: "User",
      entityId: row.id,
      description: `更新用户 ${row.name} (${row.username})${changes.length > 0 ? `：${changes.join("、")}` : ""}`,
    });

    return success(row);
  } catch (err) {
    logger.error({ err }, "PUT /api/users/[id] failed");
    return internalError("更新用户失败");
  }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = getUserFromRequest(req);
    if (!user) return unauthorized();
    const { id } = await params;
    const numericId = parseId(id);
    if (!numericId) return badRequest("用户 ID 无效");

    if (numericId === user.userId) return badRequest("不能删除当前登录用户");

    const existing = await prisma.user.findUnique({
      where: { id: numericId, deletedAt: null },
      include: { roleRef: { select: { code: true } } },
    });
    if (!existing) return notFound("用户不存在");

    if (existing.roleRef?.code === "admin") {
      const otherAdmins = await prisma.user.count({
        where: {
          id: { not: numericId },
          isActive: true,
          deletedAt: null,
          roleRef: { code: "admin", isActive: true, deletedAt: null },
        },
      });
      if (otherAdmins === 0) return badRequest("系统至少保留一个有效管理员");
    }

    await prisma.user.update({
      where: { id: numericId },
      data: {
        isActive: false,
        deletedAt: new Date(),
        sessionVersion: { increment: 1 },
      },
    });

    await logOperation(req, {
      action: "DELETE",
      entity: "User",
      entityId: numericId,
      description: `停用用户: ${existing.name} (${existing.username})`,
    });

    return success({ success: true });
  } catch (err) {
    logger.error({ err }, "DELETE /api/users/[id] failed");
    return internalError("删除用户失败");
  }
}
