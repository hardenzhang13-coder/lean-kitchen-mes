import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { e2ePrisma } from "./db";

const runId = randomUUID().slice(0, 8);
const storePrefix = `E2E门店-${runId}`;
const supplierPrefix = `E2E供应商-${runId}`;
const packagingPrefix = `E2E包装-${runId}`;

async function login(page: Page) {
  await page.goto("/login");
  await page.getByLabel("用户名", { exact: true }).fill("e2e-admin");
  await page.getByLabel("密码", { exact: true }).fill("e2e-password-2026");
  await page.getByRole("button", { name: "安全登录" }).click();
  await expect(page).toHaveURL(/\/$/, { timeout: 10_000 });
}

test.afterEach(async () => {
  await Promise.all([
    e2ePrisma.store.deleteMany({ where: { name: { startsWith: storePrefix } } }),
    e2ePrisma.supplier.deleteMany({ where: { name: { startsWith: supplierPrefix } } }),
    e2ePrisma.netPackaging.deleteMany({ where: { name: { startsWith: packagingPrefix } } }),
  ]);
});

test.afterAll(async () => {
  await e2ePrisma.$disconnect();
});

test("门店契约：新增、搜索、编辑、删除", async ({ page }) => {
  const name = `${storePrefix}-原始`;
  const updatedName = `${storePrefix}-已编辑`;
  await login(page);
  await page.goto("/settings/stores");

  await page.getByRole("button", { name: "新增门店", exact: true }).click();
  const createDialog = page.getByRole("dialog", { name: "新增门店" });
  await createDialog.getByLabel(/^门店名称/).fill(name);
  await createDialog.getByRole("combobox").click();
  await page.getByRole("option", { name: "单人份", exact: true }).click();
  await createDialog.getByLabel(/^负责人/).fill("验收负责人");

  const createResponse = page.waitForResponse((response) =>
    response.url().endsWith("/api/stores") && response.request().method() === "POST"
  );
  await createDialog.getByRole("button", { name: "保存", exact: true }).click();
  const created = await createResponse;
  expect(created.status()).toBe(201);
  const createdBody = await created.json();
  expect(createdBody).toMatchObject({ success: true, data: { name, scenario: "单人份" } });
  await expect(createDialog).toBeHidden();

  await page.getByPlaceholder("搜索名称、编号或负责人...").fill(name);
  const row = page.getByRole("row").filter({ hasText: name });
  await expect(row).toBeVisible();
  await expect
    .poll(() => e2ePrisma.store.count({ where: { name, scenario: "单人份" } }))
    .toBe(1);

  await row.getByRole("button", { name: "编辑", exact: true }).click();
  const editDialog = page.getByRole("dialog", { name: "编辑门店" });
  await editDialog.getByLabel(/^门店名称/).fill(updatedName);
  const updateResponse = page.waitForResponse((response) =>
    response.url().match(/\/api\/stores\/\d+$/) !== null && response.request().method() === "PUT"
  );
  await editDialog.getByRole("button", { name: "保存", exact: true }).click();
  const updated = await updateResponse;
  expect(updated.status()).toBe(200);
  await expect(updated.json()).resolves.toMatchObject({ success: true, data: { name: updatedName } });

  await page.getByPlaceholder("搜索名称、编号或负责人...").fill(updatedName);
  const updatedRow = page.getByRole("row").filter({ hasText: updatedName });
  await expect(updatedRow).toBeVisible();
  await updatedRow.getByRole("button", { name: "删除", exact: true }).click();
  const deleteDialog = page.getByRole("dialog", { name: "确认删除" });
  const deleteResponse = page.waitForResponse((response) =>
    response.url().match(/\/api\/stores\/\d+$/) !== null && response.request().method() === "DELETE"
  );
  await deleteDialog.getByRole("button", { name: "删除", exact: true }).click();
  const deleted = await deleteResponse;
  expect(deleted.status()).toBe(200);
  await expect(deleted.json()).resolves.toMatchObject({ success: true, data: { id: expect.any(Number) } });
  await expect
    .poll(async () => {
      const row = await e2ePrisma.store.findFirst({ where: { name: updatedName } });
      return row?.deletedAt != null;
    })
    .toBe(true);
});

test("供应商契约：新增、搜索、部分更新、删除", async ({ page }) => {
  const name = `${supplierPrefix}-原始`;
  await login(page);
  await page.goto("/settings/suppliers");

  await page.getByRole("button", { name: "新增", exact: true }).click();
  const createDialog = page.getByRole("dialog", { name: "新增供应商" });
  await createDialog.getByLabel(/^名称/).fill(name);
  await createDialog.getByLabel(/^联系人/).fill("张师傅");
  await createDialog.getByLabel(/^电话/).fill("13800000000");

  const createResponse = page.waitForResponse((response) =>
    response.url().endsWith("/api/suppliers") && response.request().method() === "POST"
  );
  await createDialog.getByRole("button", { name: "保存", exact: true }).click();
  const created = await createResponse;
  expect(created.status()).toBe(201);
  await expect(created.json()).resolves.toMatchObject({ success: true, data: { name, contact: "张师傅" } });

  await page.getByPlaceholder("搜索名称、联系人或电话...").fill(name);
  const row = page.getByRole("row").filter({ hasText: name });
  await expect(row).toBeVisible();
  await row.getByRole("button", { name: "编辑", exact: true }).click();
  const editDialog = page.getByRole("dialog", { name: "编辑供应商" });
  await editDialog.getByLabel(/^电话/).fill("13900000000");
  const updateResponse = page.waitForResponse((response) =>
    response.url().match(/\/api\/suppliers\/\d+$/) !== null && response.request().method() === "PUT"
  );
  await editDialog.getByRole("button", { name: "保存", exact: true }).click();
  const updated = await updateResponse;
  expect(updated.status()).toBe(200);
  await expect(updated.json()).resolves.toMatchObject({
    success: true,
    data: { name, contact: "张师傅", phone: "13900000000" },
  });

  await expect(row).toContainText("13900000000");
  await row.getByRole("button", { name: "删除", exact: true }).click();
  const deleteDialog = page.getByRole("dialog", { name: "确认删除" });
  const deleteResponse = page.waitForResponse((response) =>
    response.url().match(/\/api\/suppliers\/\d+$/) !== null && response.request().method() === "DELETE"
  );
  await deleteDialog.getByRole("button", { name: "删除", exact: true }).click();
  const deleted = await deleteResponse;
  expect(deleted.status()).toBe(200);
  await expect(deleted.json()).resolves.toEqual({ success: true, data: true });
  await expect
    .poll(() => e2ePrisma.supplier.count({ where: { name } }))
    .toBe(0);
});

test("净菜包装契约：新增、搜索、启停、编辑、删除", async ({ page }) => {
  const name = `${packagingPrefix}-原始`;
  const updatedSize = "60cm×50cm";
  await login(page);
  await page.goto("/settings/net-packagings");

  await page.getByRole("button", { name: "新增包装", exact: true }).click();
  const createDialog = page.getByRole("dialog", { name: "新增净菜包装" });
  await createDialog.getByLabel(/^包装名称/).fill(name);
  await createDialog.getByLabel(/^包装尺寸/).fill("50cm×40cm");
  const createResponse = page.waitForResponse((response) =>
    response.url().endsWith("/api/net-packagings") && response.request().method() === "POST"
  );
  await createDialog.getByRole("button", { name: "保存", exact: true }).click();
  const created = await createResponse;
  expect(created.status()).toBe(201);
  await expect(created.json()).resolves.toMatchObject({ success: true, data: { name, size: "50cm×40cm" } });

  await page.getByPlaceholder("搜索包装名称或尺寸...").fill(name);
  const row = page.getByRole("row").filter({ hasText: name });
  await expect(row).toBeVisible();
  await row.getByRole("button", { name: "停用", exact: true }).click();
  await expect(row).toContainText("已停用");
  await row.getByRole("button", { name: "启用", exact: true }).click();
  await expect(row).toContainText("启用中");

  await row.getByRole("button", { name: "编辑", exact: true }).click();
  const editDialog = page.getByRole("dialog", { name: "编辑净菜包装" });
  await editDialog.getByLabel(/^包装尺寸/).fill(updatedSize);
  const updateResponse = page.waitForResponse((response) =>
    response.url().match(/\/api\/net-packagings\/\d+$/) !== null && response.request().method() === "PUT"
  );
  await editDialog.getByRole("button", { name: "保存", exact: true }).click();
  const updated = await updateResponse;
  expect(updated.status()).toBe(200);
  await expect(updated.json()).resolves.toMatchObject({ success: true, data: { name, size: updatedSize } });

  await page.getByPlaceholder("搜索包装名称或尺寸...").fill(updatedSize);
  const updatedRow = page.getByRole("row").filter({ hasText: name });
  await expect(updatedRow).toContainText(updatedSize);
  await updatedRow.getByRole("button", { name: "删除", exact: true }).click();
  const deleteDialog = page.getByRole("dialog", { name: "确认删除" });
  const deleteResponse = page.waitForResponse((response) =>
    response.url().match(/\/api\/net-packagings\/\d+$/) !== null && response.request().method() === "DELETE"
  );
  await deleteDialog.getByRole("button", { name: "删除", exact: true }).click();
  const deleted = await deleteResponse;
  expect(deleted.status()).toBe(200);
  await expect(deleted.json()).resolves.toMatchObject({ success: true, data: { id: expect.any(Number) } });
  await expect
    .poll(async () => {
      const row = await e2ePrisma.netPackaging.findUnique({ where: { name_size: { name, size: updatedSize } } });
      return row?.deletedAt != null;
    })
    .toBe(true);
});
