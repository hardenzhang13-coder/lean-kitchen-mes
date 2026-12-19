import { prisma } from "@/lib/server/prisma";
import { getApiPermission, getPagePermission, isLegacyReadOnlyWrite } from "@/lib/shared/api-permissions";

export interface AuthorizationContext {
  userId: number;
  roleId: number | null;
  roleCode: string | null;
  roleName: string | null;
  permissions: Set<string>;
  storeScopeMode: "all" | "assigned";
  storeIds: number[];
}

export class AuthorizationError extends Error {
  constructor(message: string, public readonly status = 403) {
    super(message);
    this.name = "AuthorizationError";
  }
}

export async function getAuthorizationContext(userId: number): Promise<AuthorizationContext | null> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      isActive: true,
      deletedAt: true,
      storeScopeMode: true,
      roleRef: {
        select: {
          id: true,
          code: true,
          name: true,
          isActive: true,
          deletedAt: true,
          permissions: { select: { permission: { select: { code: true } } } },
        },
      },
      storeScopes: { select: { storeId: true } },
    },
  });

  if (!user || !user.isActive || user.deletedAt) return null;
  const role = user.roleRef;
  const roleActive = role != null && role.isActive && role.deletedAt == null;

  return {
    userId: user.id,
    roleId: roleActive ? role.id : null,
    roleCode: roleActive ? role.code : null,
    roleName: roleActive ? role.name : null,
    permissions: new Set(
      roleActive ? role.permissions.map((item) => item.permission.code) : []
    ),
    storeScopeMode: user.storeScopeMode === "assigned" ? "assigned" : "all",
    storeIds: user.storeScopes.map((item) => item.storeId),
  };
}

export async function hasPermission(userId: number, permissionCode: string): Promise<boolean> {
  const context = await getAuthorizationContext(userId);
  return context?.permissions.has(permissionCode) ?? false;
}

export async function authorizeApi(
  userId: number,
  pathname: string,
  method: string
): Promise<boolean> {
  if (isLegacyReadOnlyWrite(pathname, method)) return false;
  const context = await getAuthorizationContext(userId);
  if (!context) return false;
  return context.permissions.has(getApiPermission(pathname, method));
}

export async function authorizePage(userId: number, pathname: string): Promise<boolean> {
  const context = await getAuthorizationContext(userId);
  if (!context) return false;
  const permission = getPagePermission(pathname);
  return permission == null || context.permissions.has(permission);
}

export async function assertStoreAccess(userId: number, storeId: number): Promise<void> {
  const context = await getAuthorizationContext(userId);
  if (!context) throw new AuthorizationError("未登录或账号已停用", 401);
  if (context.storeScopeMode === "all") return;
  if (!context.storeIds.includes(storeId)) {
    throw new AuthorizationError("无权访问该门店数据");
  }
}

export async function getStoreScopeFilter(userId: number): Promise<{ storeId?: { in: number[] } }> {
  const context = await getAuthorizationContext(userId);
  if (!context) throw new AuthorizationError("未登录或账号已停用", 401);
  if (context.storeScopeMode === "all") return {};
  return { storeId: { in: context.storeIds } };
}

/**
 * 切配计划单（跨店汇总单）的门店范围过滤：
 * - 全部门店用户不做限制；
 * - 指定门店用户仅可访问关联排程命中授权门店的计划单（纯手工无排程计划归属中央厨房，不向单店开放）。
 */
export async function getProductionPlanScopeFilter(userId: number): Promise<{
  schedules?: { some: { schedule: { storeId: { in: number[] } } } };
}> {
  const context = await getAuthorizationContext(userId);
  if (!context) throw new AuthorizationError("未登录或账号已停用", 401);
  if (context.storeScopeMode === "all") return {};
  return { schedules: { some: { schedule: { storeId: { in: context.storeIds } } } } };
}

export async function assertProductionPlanAccess(userId: number, planId: number): Promise<void> {
  const context = await getAuthorizationContext(userId);
  if (!context) throw new AuthorizationError("未登录或账号已停用", 401);
  if (context.storeScopeMode === "all") return;
  const links = await prisma.productionPlanSchedule.findMany({
    where: { planId },
    select: { schedule: { select: { storeId: true } } },
  });
  const allowed = links.some((link) => context.storeIds.includes(link.schedule.storeId));
  if (!allowed) {
    throw new AuthorizationError("无权访问该切配计划关联的门店数据");
  }
}

export const LEGACY_ROLE_CODE_BY_NAME: Record<string, string> = {
  系统管理员: "admin",
  业务运营: "operations",
  厨师长: "chef",
  采购: "purchase",
  "切配 / 库管": "stockkeeper",
  店长: "store_manager",
};

export async function resolveRoleForUser(roleId?: number, roleName?: string) {
  if (roleId != null) {
    return prisma.role.findFirst({
      where: { id: roleId, isActive: true, deletedAt: null },
      select: { id: true, code: true, name: true },
    });
  }
  if (!roleName) return null;
  const code = LEGACY_ROLE_CODE_BY_NAME[roleName];
  return code
    ? prisma.role.findFirst({
        where: { code, isActive: true, deletedAt: null },
        select: { id: true, code: true, name: true },
      })
    : null;
}

export async function getAgentPermissionCodes(userId: number, credentialId: number): Promise<string[]> {
  const context = await getAuthorizationContext(userId);
  if (!context) return [];
  const rows = await prisma.agentCredentialPermission.findMany({
    where: { credentialId },
    select: { permission: { select: { code: true } } },
  });
  return rows
    .map((row) => row.permission.code)
    .filter((code) => context.permissions.has(code));
}
