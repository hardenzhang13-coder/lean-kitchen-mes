import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { e2ePrisma } from "./db";

const credentialName = `E2E-Agent-${randomUUID().slice(0, 8)}`;

test.afterEach(async () => {
  await e2ePrisma.agentCredential.deleteMany({ where: { name: { startsWith: credentialName } } });
});

test.afterAll(async () => {
  await e2ePrisma.$disconnect();
});

test("管理员可签发、复制并吊销 Agent 令牌", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/login");
  await page.getByLabel("用户名", { exact: true }).fill("e2e-admin");
  await page.getByLabel("密码", { exact: true }).fill("e2e-password-2026");
  await page.getByRole("button", { name: "安全登录" }).click();
  await expect(page).toHaveURL(/\/$/, { timeout: 10_000 });
  await page.goto("/settings/agent");

  await page.getByRole("button", { name: "签发令牌", exact: true }).click();
  const createDialog = page.getByRole("dialog", { name: "签发 Agent 令牌" });
  await expect(createDialog.locator("input[type=date]")).toHaveCount(0);
  await expect(createDialog.getByRole("button", { name: /^到期时间/ })).toBeVisible();
  await createDialog.getByLabel(/^凭证名称/).fill(credentialName);
  await createDialog.getByRole("combobox").click();
  await page.getByRole("option", { name: /E2E 管理员/ }).click();
  await createDialog.getByRole("checkbox").first().check();

  const createResponse = page.waitForResponse((response) =>
    response.url().endsWith("/api/agent/credentials") && response.request().method() === "POST"
  );
  await createDialog.getByRole("button", { name: "保存", exact: true }).click();
  const created = await createResponse;
  expect(created.status()).toBe(201);
  const createdBody = await created.json();
  expect(createdBody).toMatchObject({ success: true, data: { credential: { name: credentialName } } });
  expect(createdBody.data.token).toMatch(/^kmes_/);
  expect(createdBody.data.credential.tokenHash).toBeUndefined();

  const tokenDialog = page.getByRole("dialog", { name: "令牌已签发" });
  await expect(tokenDialog).toBeVisible();
  await expect(tokenDialog.getByRole("textbox")).toHaveValue(createdBody.data.token);
  await tokenDialog.getByRole("button", { name: "复制", exact: true }).click();
  await expect(page.getByText("令牌已复制", { exact: true })).toBeVisible();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(createdBody.data.token);

  await page.evaluate(() => {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: async () => {
          throw new DOMException("Clipboard access denied", "NotAllowedError");
        },
      },
    });
  });
  await tokenDialog.getByRole("button", { name: "复制", exact: true }).click();
  await expect(tokenDialog.getByRole("alert")).toHaveText(
    "自动复制失败，令牌已选中，请使用系统复制快捷键。"
  );
  await expect(tokenDialog.getByRole("textbox")).toBeFocused();
  await expect
    .poll(() =>
      tokenDialog.getByRole("textbox").evaluate((input: HTMLInputElement) => ({
        start: input.selectionStart,
        end: input.selectionEnd,
        length: input.value.length,
      }))
    )
    .toEqual({ start: 0, end: createdBody.data.token.length, length: createdBody.data.token.length });
  await tokenDialog.getByRole("button", { name: "我已保存" }).click();
  await expect(tokenDialog).toBeHidden();

  const row = page.getByRole("row").filter({ hasText: credentialName });
  await expect(row).toBeVisible();
  await expect
    .poll(async () => {
      const credential = await e2ePrisma.agentCredential.findFirst({ where: { name: credentialName } });
      return credential ? { active: credential.isActive, hasHash: Boolean(credential.tokenHash) } : null;
    })
    .toEqual({ active: true, hasHash: true });

  await row.getByRole("button", { name: "吊销", exact: true }).click();
  const revokeDialog = page.getByRole("dialog", { name: "确认吊销令牌" });
  const revokeResponse = page.waitForResponse((response) =>
    response.url().match(/\/api\/agent\/credentials\/\d+$/) !== null && response.request().method() === "PATCH"
  );
  await revokeDialog.getByRole("button", { name: "确认", exact: true }).click();
  const revoked = await revokeResponse;
  expect(revoked.status()).toBe(200);
  await expect(revoked.json()).resolves.toMatchObject({ success: true, data: { isActive: false } });
  await expect(row).toBeHidden();
  await expect
    .poll(async () => {
      const credential = await e2ePrisma.agentCredential.findFirst({ where: { name: credentialName } });
      return credential?.revokedAt != null;
    })
    .toBe(true);
});
