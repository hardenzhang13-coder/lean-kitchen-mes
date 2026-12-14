import { expect, test } from "@playwright/test";

async function login(page: import("@playwright/test").Page) {
  await page.goto("/login");
  await page.getByLabel("用户名", { exact: true }).fill("e2e-admin");
  await page.getByLabel("密码", { exact: true }).fill("e2e-password-2026");
  await page.getByRole("button", { name: "安全登录" }).click();
  await expect(page).toHaveURL(/\/$/);
}

test("UI-Kit 渲染真实按钮状态并在三档宽度无页面溢出", async ({ page }) => {
  await login(page);
  await page.goto("/ui-kit");

  await expect(page.getByRole("heading", { name: "交互视觉基线" })).toBeVisible();
  await expect(page.getByRole("button", { name: "主操作示例" })).toBeEnabled();
  await page.getByRole("tab", { name: "v2 材质" }).click();

  for (const name of ["主操作", "描边", "次级", "幽灵", "危险", "警示"]) {
    await expect(page.getByRole("button", { name, exact: true })).toBeEnabled();
  }
  await expect(page.getByRole("button", { name: "禁用", exact: true })).toBeDisabled();

  for (const width of [1280, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1))
      .toBe(true);
  }
});

test("UI-Kit 弹窗尺寸符合语义契约", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await login(page);
  await page.goto("/ui-kit");
  await page.getByRole("tab", { name: "表单与操作" }).click();

  const sizes = [
    { name: "compact", width: 400 },
    { name: "form", width: 560 },
    { name: "wide", width: 880 },
    { name: "workbench", width: 1200 },
  ] as const;

  for (const size of sizes) {
    await page.getByRole("button", { name: size.name, exact: true }).click();
    const dialog = page.getByRole("dialog", { name: `弹窗尺寸：${size.name}` });
    await expect(dialog).toBeVisible();
    await expect
      .poll(() => dialog.evaluate((element) => getComputedStyle(element).maxWidth))
      .toBe(`${size.width}px`);
    await expect
      .poll(async () => {
        const box = await dialog.boundingBox();
        return box ? Math.abs(box.width - size.width) : Number.POSITIVE_INFINITY;
      })
      .toBeLessThanOrEqual(3);
    await dialog.getByRole("button", { name: "取消", exact: true }).click();
    await expect(dialog).toBeHidden();
  }
});

test("UI-Kit 表单标签和未保存拦截符合契约", async ({ page }) => {
  await login(page);
  await page.goto("/ui-kit");
  await page.getByRole("tab", { name: "表单与操作" }).click();
  await page.getByRole("button", { name: "新增示例", exact: true }).click();

  const dialog = page.getByRole("dialog", { name: "新增单位" });
  const nameInput = dialog.getByLabel(/^名称/);
  await expect(nameInput).toBeVisible();
  await nameInput.fill("测试单位");
  await dialog.getByRole("button", { name: "取消", exact: true }).click();

  const discard = page.getByRole("dialog", { name: "放弃未保存的修改？" });
  await expect(discard).toBeVisible();
  await discard.getByRole("button", { name: "继续编辑", exact: true }).click();
  await expect(discard).toBeHidden();
  await expect(nameInput).toHaveValue("测试单位");

  await dialog.getByRole("button", { name: "保存", exact: true }).click();
  await expect(dialog).toBeHidden();
});
