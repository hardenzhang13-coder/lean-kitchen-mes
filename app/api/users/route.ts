import { NextRequest } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/server/prisma";
import { getUserFromRequest, logOperation } from "@/lib/server/api-auth";
import { badRequest, created, internalError, paginated, unauthorized } from "@/lib/server/api-response";
import { paginationQuerySchema } from "@/lib/server/schemas/common";
import { createUserSchema } from "@/lib/server/schemas/auth";
import { validateBody, validateQuery } from "@/lib/server/validate";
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

export async function GET(req: NextRequest) {
  try {
    const user = getUserFromRequest(req);
    if (!user) return unauthorized();

    const { searchParams } = new URL(req.url);
    const validation = validateQuery(paginationQuerySchema, searchParams);
    if (!validation.success) return validation.response;

    const { page, pageSize } = validation.data;
    const skip = (page - 1) * pageSize;

    const [rows, totalItems] = await Promise.all([
      prisma.user.findMany({
        where: { deletedAt: null },
        orderBy: { id: "asc" },
        select: publicFields,
        skip,
        take: pageSize,
      }),
      prisma.user.count({ where: { deletedAt: null } }),
    ]);

    const totalPages = Math.ceil(totalItems / pageSize);
    return paginated(rows, { page, pageSize, totalItems, totalPages });
  } catch (err) {
    logger.error({ err }, "GET /api/users failed");
    return internalError("获取用户失败");
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = getUserFromRequest(req);
    if (!user) return unauthorized();

    const body = await req.json();
    const validation = validateBody(createUserSchema, body);
    if (!validation.success) return validation.response;

    const { username, password, name, role, roleId, storeScopeMode, storeIds } = validation.data;
    const resolvedRole = await resolveRoleForUser(roleId, role);
    if (!resolvedRole) return badRequest("角色不存在或已停用");
    if (storeScopeMode === "assigned" && (!storeIds || storeIds.length === 0)) {
      return badRequest("指定门店范围时至少选择一家门店");
    }
    const uniqueStoreIds = storeIds ? [...new Set(storeIds)] : [];
    if (uniqueStoreIds.length > 0) {
      const count = await prisma.store.count({
        where: { id: { in: uniqueStoreIds }, deletedAt: null, isActive: true },
      });
      if (count !== uniqueStoreIds.length) return badRequest("包含无效门店");
    }

    const existing = await prisma.user.findUnique({ where: { username: username.trim() } });
    if (existing) return badRequest("账号已存在");

    const hashed = await bcrypt.hash(password.trim(), 10);
    const row = await prisma.user.create({
      data: {
        username: username.trim(),
        password: hashed,
        name: name.trim(),
        role: resolvedRole.name,
        roleId: resolvedRole.id,
        storeScopeMode: storeScopeMode ?? "all",
        storeScopes: storeScopeMode === "assigned" && uniqueStoreIds.length > 0
          ? { create: uniqueStoreIds.map((storeId) => ({ storeId })) }
          : undefined,
      },
      select: publicFields,
    });

    await logOperation(req, {
      action: "CREATE",
      entity: "User",
      entityId: row.id,
      description: `创建用户: ${row.name} (${row.username})，角色 ${resolvedRole.name}`,
    });

    return created(row);
  } catch (err) {
    logger.error({ err }, "POST /api/users failed");
    return internalError("创建用户失败");
  }
}
