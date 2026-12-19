import { isPermissionCode, type PermissionCode } from "@/lib/shared/permissions";

const WRITE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

type PermissionModule =
  | "user"
  | "role"
  | "purchase_order"
  | "schedule"
  | "production_plan"
  | "outbound_order"
  | "dish"
  | "ingredient"
  | "net_ingredient"
  | "seasoning_product"
  | "ingredient_category"
  | "ingredient_type"
  | "dish_category"
  | "portion_profile"
  | "net_packaging"
  | "unit"
  | "store"
  | "supplier";

function actionPermission(module: PermissionModule, method: string, actions?: { confirm?: boolean; void?: boolean }): PermissionCode {
  const upper = method.toUpperCase();
  const resolve = (action: string): PermissionCode => {
    const code = `${module}.${action}`;
    return isPermissionCode(code) ? code : "system.admin";
  };
  if (upper === "GET" || upper === "HEAD" || upper === "OPTIONS") return resolve("view");
  if (upper === "DELETE") return resolve("delete");
  if (upper === "POST") {
    if (actions?.confirm) return resolve("confirm");
    if (actions?.void) return resolve("void");
    return resolve("create");
  }
  return resolve("update");
}

export function isLegacyReadOnlyWrite(pathname: string, method: string): boolean {
  if (!WRITE_METHODS.has(method.toUpperCase())) return false;
  return (
    pathname.startsWith("/api/sauce-ingredients") ||
    pathname.startsWith("/api/self-production-orders")
  );
}

export function getApiPermission(pathname: string, method: string): PermissionCode {
  const upper = method.toUpperCase();
  const isWrite = WRITE_METHODS.has(upper);

  if (pathname.startsWith("/api/auth/")) return "profile.view";
  if (pathname === "/api/users/profile") return "profile.view";
  if (pathname.startsWith("/api/users")) return actionPermission("user", method);
  if (pathname.startsWith("/api/permissions")) return "role.view";
  if (pathname.startsWith("/api/roles")) return actionPermission("role", method);
  if (pathname.startsWith("/api/agent/credentials")) {
    if (upper === "POST") return "agent_credential.create";
    if (upper === "PATCH" || upper === "PUT") return "agent_credential.update";
    if (upper === "DELETE") return "agent_credential.revoke";
    return "agent_credential.view";
  }
  if (pathname === "/api/agent/mcp") return "system.admin";
  if (pathname.startsWith("/api/dashboard")) return "dashboard.view";

  if (pathname.startsWith("/api/purchase-orders")) {
    if (pathname.endsWith("/export")) return "purchase_order.export";
    if (pathname.endsWith("/restore")) return "purchase_order.restore";
    if (pathname.endsWith("/void")) return "purchase_order.void";
    return actionPermission("purchase_order", method);
  }
  if (pathname.startsWith("/api/schedules")) {
    if (pathname.endsWith("/sold-records")) return isWrite ? "sold_record.create" : "sold_record.view";
    if (pathname.endsWith("/activate")) return "schedule.confirm";
    if (pathname.endsWith("/void")) return "schedule.confirm";
    return actionPermission("schedule", method);
  }
  if (pathname.startsWith("/api/production-plans")) {
    if (pathname.endsWith("/activate") || pathname.endsWith("/complete") || pathname.endsWith("/void")) {
      return "production_plan.confirm";
    }
    return actionPermission("production_plan", method);
  }
  if (pathname.startsWith("/api/outbound-orders")) {
    if (pathname.endsWith("/void")) return "outbound_order.void";
    return actionPermission("outbound_order", method);
  }
  if (pathname.startsWith("/api/prepped-stock")) return "inventory.view";
  if (pathname.startsWith("/api/dishes")) {
    if (pathname.endsWith("/status")) return "dish.publish";
    if (pathname.endsWith("/copy") || pathname.endsWith("/scale") || pathname.endsWith("/scale/preview")) {
      return "dish.create";
    }
    return actionPermission("dish", method);
  }
  if (pathname === "/api/ingredients/import") return "ingredient.update";
  if (pathname.startsWith("/api/ingredients")) return actionPermission("ingredient", method);
  if (pathname.startsWith("/api/net-ingredients")) return actionPermission("net_ingredient", method);
  if (pathname.startsWith("/api/seasoning-products")) return actionPermission("seasoning_product", method);
  if (pathname.startsWith("/api/ingredient-categories")) return actionPermission("ingredient_category", method);
  if (pathname.startsWith("/api/ingredient-types")) return actionPermission("ingredient_type", method);
  if (pathname.startsWith("/api/dish-categories")) return actionPermission("dish_category", method);
  if (pathname.startsWith("/api/portion-profiles")) return actionPermission("portion_profile", method);
  if (pathname.startsWith("/api/net-packagings")) return actionPermission("net_packaging", method);
  if (pathname.startsWith("/api/units")) return actionPermission("unit", method);
  if (pathname.startsWith("/api/stores")) return actionPermission("store", method);
  if (pathname.startsWith("/api/suppliers")) return actionPermission("supplier", method);
  if (pathname.startsWith("/api/sauce-ingredients") || pathname.startsWith("/api/self-production-orders")) {
    return "system.admin";
  }
  if (pathname === "/api/upload") return "system.upload";
  return "system.admin";
}

export function getPagePermission(pathname: string): PermissionCode | null {
  if (pathname === "/forbidden") return null;
  if (pathname === "/") return "dashboard.view";
  if (pathname.startsWith("/settings/profile")) return "profile.view";
  if (pathname.startsWith("/settings/users")) return "user.view";
  if (pathname.startsWith("/settings/roles")) return "role.view";
  if (pathname.startsWith("/settings/agent")) return "agent_credential.view";
  if (pathname.startsWith("/settings/classes")) return "ingredient_category.view";
  if (pathname.startsWith("/settings/categories")) return "dish_category.view";
  if (pathname.startsWith("/settings/portions")) return "portion_profile.view";
  if (pathname.startsWith("/settings/net-packagings")) return "net_packaging.view";
  if (pathname.startsWith("/settings/units")) return "unit.view";
  if (pathname.startsWith("/settings/stores")) return "store.view";
  if (pathname.startsWith("/settings/suppliers")) return "supplier.view";
  if (pathname.startsWith("/settings")) return "settings.view";
  if (pathname.startsWith("/purchases")) return "purchase_order.view";
  if (pathname.startsWith("/schedules")) return "schedule.view";
  if (pathname.startsWith("/production-plans")) return "production_plan.view";
  if (pathname.startsWith("/inventory")) return "inventory.view";
  if (pathname.startsWith("/dishes")) return "dish.view";
  if (pathname.startsWith("/ingredients")) return "ingredient.view";
  if (pathname.startsWith("/ui-kit")) return "system.admin";
  return "system.admin";
}
