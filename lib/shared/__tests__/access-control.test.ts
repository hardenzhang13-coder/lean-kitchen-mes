import { canAccessApi, canAccessPage } from "../access-control";

describe("access control", () => {
  it("allows operations to write master data but not schedules", () => {
    expect(canAccessApi("/api/dishes", "POST", "业务运营")).toBe(true);
    expect(canAccessApi("/api/schedules", "POST", "业务运营")).toBe(false);
    expect(canAccessApi("/api/self-production-orders", "POST", "业务运营")).toBe(false);
    expect(canAccessApi("/api/self-production-orders", "GET", "业务运营")).toBe(true);
  });

  it("allows chefs to manage schedules but not master data", () => {
    expect(canAccessApi("/api/schedules", "POST", "厨师长")).toBe(true);
    expect(canAccessApi("/api/self-production-orders/1/activate", "PUT", "厨师长")).toBe(false);
    expect(canAccessApi("/api/self-production-orders", "GET", "厨师长")).toBe(true);
    expect(canAccessApi("/api/ingredients", "POST", "厨师长")).toBe(false);
    expect(canAccessApi("/api/ingredients", "GET", "厨师长")).toBe(true);
  });

  it("restricts user and settings pages to the expected roles", () => {
    expect(canAccessPage("/settings/users", "业务运营")).toBe(false);
    expect(canAccessPage("/settings", "业务运营")).toBe(true);
    expect(canAccessPage("/settings/profile", "厨师长")).toBe(true);
    expect(canAccessPage("/schedules", "厨师长")).toBe(true);
    // 业务运营可查看排程与计划单进度，但写操作仍限 admin/chef（见上一条用例）
    expect(canAccessPage("/schedules", "业务运营")).toBe(true);
    expect(canAccessPage("/production-plans", "业务运营")).toBe(true);
  });

  it("allows purchase users to run procurement and create missing master data", () => {
    expect(canAccessPage("/purchases", "采购")).toBe(true);
    expect(canAccessPage("/purchases/new", "采购")).toBe(true);
    expect(canAccessPage("/purchases", "厨师长")).toBe(false);
    expect(canAccessPage("/inventory", "采购")).toBe(false);
    expect(canAccessApi("/api/purchase-orders", "POST", "采购")).toBe(true);
    expect(canAccessApi("/api/ingredients", "POST", "采购")).toBe(true);
    expect(canAccessApi("/api/suppliers", "POST", "采购")).toBe(true);
    expect(canAccessApi("/api/ingredients/1", "PATCH", "采购")).toBe(false);
    expect(canAccessApi("/api/inventory", "GET", "采购")).toBe(false);
  });

  it("restricts purchase restore and delete to admin and operations", () => {
    expect(canAccessApi("/api/purchase-orders/1/restore", "POST", "系统管理员")).toBe(true);
    expect(canAccessApi("/api/purchase-orders/1/restore", "POST", "业务运营")).toBe(true);
    expect(canAccessApi("/api/purchase-orders/1/restore", "POST", "采购")).toBe(false);
    expect(canAccessApi("/api/purchase-orders/1", "DELETE", "系统管理员")).toBe(true);
    expect(canAccessApi("/api/purchase-orders/1", "DELETE", "业务运营")).toBe(true);
    expect(canAccessApi("/api/purchase-orders/1", "DELETE", "采购")).toBe(false);
  });
});
