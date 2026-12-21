import {
  DEFAULT_NEW_ROLE_PERMISSIONS,
  findPermissionConsistencyIssues,
} from "@/lib/shared/permissions";

describe("角色权限一致性规则", () => {
  it("一致组合（写权限连同查看）返回空", () => {
    const codes = ["dashboard.view", "dish.view", "dish.update", "dish.publish", "purchase_order.void", "purchase_order.view"];
    expect(findPermissionConsistencyIssues(codes)).toEqual([]);
  });

  it("仅有查看权限返回空", () => {
    expect(findPermissionConsistencyIssues(["dashboard.view", "profile.view"])).toEqual([]);
  });

  it("写权限缺少同模块查看时返回模块名", () => {
    expect(findPermissionConsistencyIssues(["dish.view", "dish.update", "schedule.create"])).toEqual(["菜品排程"]);
  });

  it("多个模块同时缺查看时全部列出", () => {
    const issues = findPermissionConsistencyIssues(["dish.delete", "user.create"]);
    expect(issues).toContain("菜品档案");
    expect(issues).toContain("用户管理");
  });

  it("无查看动作的模块（系统）不参与约束", () => {
    expect(findPermissionConsistencyIssues(["system.admin", "system.upload"])).toEqual([]);
  });

  it("空组合返回空", () => {
    expect(findPermissionConsistencyIssues([])).toEqual([]);
  });

  it("默认新建角色权限集自身一致且仅含工作台与个人资料", () => {
    expect([...DEFAULT_NEW_ROLE_PERMISSIONS]).toEqual(["dashboard.view", "profile.view"]);
    expect(findPermissionConsistencyIssues(DEFAULT_NEW_ROLE_PERMISSIONS)).toEqual([]);
  });

  it("预置角色组合全部满足一致性", () => {
    // 六个预置角色的权限组合都必须能通过硬校验，否则 seed 后无法再保存任何角色
    for (const preset of [
      ["dashboard.view", "profile.view", "sold_record.view", "sold_record.create", "dish.view"],
      ["inventory.view", "outbound_order.view", "outbound_order.create", "outbound_order.void"],
      ["agent_credential.view", "agent_credential.revoke", "profile.view"],
    ]) {
      expect(findPermissionConsistencyIssues(preset)).toEqual([]);
    }
  });
});
