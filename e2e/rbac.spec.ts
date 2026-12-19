import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { e2ePrisma } from "./db";

const suffix = randomUUID().slice(0, 8);
const roleName = `E2E-排程角色-${suffix}`;
const roleCode = `e2e_schedule_${suffix}`;
const username = `e2e_rbac_${suffix}`;
const password = "e2e-password-2026";

test.afterAll(async () => {
  const user = await e2ePrisma.user.findUnique({ where: { username } });
  if (user) {
    await e2ePrisma.operationLog.deleteMany({ where: { userId: user.id } });
    await e2ePrisma.user.delete({ where: { id: user.id } });
  }
  await e2ePrisma.role.deleteMany({ where: { code: roleCode } });
  await e2ePrisma.$disconnect();
});

test("管理员配置角色后，新用户按功能权限访问侧边栏与页面", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("用户名", { exact: true }).fill("e2e-admin");
  await page.getByLabel("密码", { exact: true }).fill("e2e-password-2026");
  await page.getByRole("button", { name: "安全登录" }).click();
  await expect(page).toHaveURL(/\/$/, { timeout: 10_000 });

  await page.goto("/settings/roles");
  await page.getByRole("button", { name: "新建角色", exact: true }).click();
  const roleDialog = page.getByRole("dialog", { name: "新建角色" });
  await roleDialog.getByLabel(/^角色编码/).fill(roleCode);
  await roleDialog.getByLabel(/^角色名称/).fill(roleName);
  await roleDialog.locator("section").filter({ hasText: "工作台" }).getByRole("checkbox").first().check();
  await roleDialog.locator("section").filter({ hasText: "菜品排程" }).getByRole("checkbox").first().check();
  await roleDialog.getByRole("button", { name: "保存", exact: true }).click();
  await expect(page.getByRole("row").filter({ hasText: roleName })).toBeVisible();

  await page.goto("/settings/users");
  await page.getByRole("button", { name: "新增用户", exact: true }).click();
  const userDialog = page.getByRole("dialog", { name: "新增用户" });
  await userDialog.getByLabel(/^账号/).fill(username);
  await userDialog.getByLabel(/^姓名/).fill("E2E 排程用户");
  const roleButton = userDialog.getByRole("button", { name: roleName, exact: true });
  await roleButton.click();
  await expect(roleButton).toHaveAttribute("aria-pressed", "true");
  await userDialog.getByLabel(/^密码/).fill(password);
  await userDialog.getByRole("button", { name: "保存", exact: true }).click();
  await expect(page.getByRole("row").filter({ hasText: username })).toBeVisible();
  const createdUser = await e2ePrisma.user.findUnique({ where: { username } });
  expect(createdUser?.roleId).not.toBeNull();
  const rolePermissions = await e2ePrisma.rolePermission.findMany({
    where: { roleId: createdUser?.roleId ?? 0 },
    include: { permission: { select: { code: true } } },
  });
  expect(rolePermissions.map((item) => item.permission.code)).toEqual(
    expect.arrayContaining(["dashboard.view", "schedule.view"])
  );

  await page.context().clearCookies();
  await page.goto("/login");
  await page.getByLabel("用户名", { exact: true }).fill(username);
  await page.getByLabel("密码", { exact: true }).fill(password);
  await page.getByRole("button", { name: "安全登录" }).click();
  await expect(page).toHaveURL(/\/$/, { timeout: 10_000 });

  const nav = page.getByRole("navigation");
  await expect(nav.getByRole("link", { name: "工作台" })).toBeVisible();
  await expect(nav.getByRole("link", { name: "排菜" })).toBeVisible();
  await expect(nav.getByRole("link", { name: "采购" })).toHaveCount(0);

  await nav.getByRole("link", { name: "排菜" }).click();
  await expect(page.getByRole("heading", { name: "排菜", exact: true })).toBeVisible();

  await page.goto("/purchases");
  await expect(page.getByText("无访问权限", { exact: true })).toBeVisible();
});
