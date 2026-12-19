import { getApiPermission, getPagePermission, isLegacyReadOnlyWrite } from "../api-permissions";
import { ROLE_PRESETS } from "../permissions";

describe("api-permissions 与预置角色契约", () => {
  it("未登记 API 与页面默认拒绝（映射 system.admin）", () => {
    expect(getApiPermission("/api/unknown-future-module", "GET")).toBe("system.admin");
    expect(getApiPermission("/api/unknown-future-module", "POST")).toBe("system.admin");
    expect(getPagePermission("/unknown-future-page")).toBe("system.admin");
  });

  it("历史只读表（酱料 / 内部生产单）写方法一律硬拒绝", () => {
    expect(isLegacyReadOnlyWrite("/api/sauce-ingredients", "POST")).toBe(true);
    expect(isLegacyReadOnlyWrite("/api/sauce-ingredients/1", "PUT")).toBe(true);
    expect(isLegacyReadOnlyWrite("/api/sauce-ingredients/1", "DELETE")).toBe(true);
    expect(isLegacyReadOnlyWrite("/api/sauce-ingredients", "GET")).toBe(false);

    expect(isLegacyReadOnlyWrite("/api/self-production-orders", "POST")).toBe(true);
    expect(isLegacyReadOnlyWrite("/api/self-production-orders/1", "DELETE")).toBe(true);
    expect(isLegacyReadOnlyWrite("/api/self-production-orders", "GET")).toBe(false);
  });

  it("食材批量导入与采购补建分离", () => {
    expect(getApiPermission("/api/ingredients/import", "POST")).toBe("ingredient.update");
    expect(getApiPermission("/api/ingredients", "POST")).toBe("ingredient.create");
    const purchasePreset = ROLE_PRESETS.find((r) => r.code === "purchase")!;
    expect(purchasePreset.permissions).toContain("ingredient.create");
    expect(purchasePreset.permissions).not.toContain("ingredient.update");
  });

  it("厨师长默认开放全部业务模块，不包含治理与系统权限", () => {
    const chef = ROLE_PRESETS.find((r) => r.code === "chef")!;
    expect(chef.permissions).toContain("purchase_order.view");
    expect(chef.permissions).toContain("dish.create");
    expect(chef.permissions).toContain("ingredient.update");
    expect(chef.permissions).toContain("outbound_order.create");
    expect(chef.permissions).toContain("schedule.confirm");
    expect(chef.permissions).not.toContain("system.admin");
    expect(chef.permissions).not.toContain("user.create");
    expect(chef.permissions).not.toContain("role.update");
    expect(chef.permissions).not.toContain("agent_credential.create");
  });

  it("设置页用户与 Agent 页面权限码与 API 同源", () => {
    expect(getPagePermission("/settings/users")).toBe("user.view");
    expect(getApiPermission("/api/users", "GET")).toBe("user.view");
    expect(getPagePermission("/settings/agent")).toBe("agent_credential.view");
    expect(getApiPermission("/api/agent/credentials", "GET")).toBe("agent_credential.view");
  });
});
