import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { e2ePrisma } from "./db";

const unitNamePrefix = `E2E单位-${randomUUID().slice(0, 8)}`;

test.afterEach(async () => {
  await e2ePrisma.unit.deleteMany({
    where: { name: { startsWith: unitNamePrefix } },
  });
});

test.afterAll(async () => {
  await e2ePrisma.$disconnect();
});

test("未登录访问受保护页面时回到登录页", async ({ page }) => {
  await page.goto("/settings/units");

  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole("heading", { name: "精益厨房KMES管理系统" })).toBeVisible();
  await expect(page.getByLabel("用户名", { exact: true })).toBeVisible();
});

test("管理员可在浏览器中完成单位新增、搜索、编辑和删除", async ({ page }) => {
  const originalName = `${unitNamePrefix}-原始`;
  const updatedName = `${unitNamePrefix}-已编辑`;

  await page.goto("/login");
  await page.getByLabel("用户名", { exact: true }).fill("e2e-admin");
  await page.getByLabel("密码", { exact: true }).fill("e2e-password-2026");
  await page.getByRole("button", { name: "安全登录" }).click();

  await expect(page).toHaveURL(/\/$/);
  await page.getByRole("link", { name: "设置", exact: true }).click();
  await expect(page).toHaveURL(/\/settings$/);
  await page.getByRole("link", { name: /^单位/ }).click();
  await expect(page).toHaveURL(/\/settings\/units$/);
  await expect(page.getByRole("heading", { name: "单位", exact: true })).toBeVisible();

  await page.getByRole("button", { name: "新增", exact: true }).click();
  const createDialog = page.getByRole("dialog", { name: "新增单位" });
  await createDialog.getByLabel(/^名称/).fill(originalName);
  await createDialog.getByRole("group", { name: "单位分类" }).getByRole("button", { name: "重量" }).click();
  await createDialog.getByLabel(/^换算克数/).fill("250");

  const createResponse = page.waitForResponse((response) =>
    response.url().endsWith("/api/units") && response.request().method() === "POST"
  );
  await createDialog.getByRole("button", { name: "保存", exact: true }).click();
  const created = await createResponse;
  expect(created.status()).toBe(201);
  const createdBody = await created.json();
  expect(createdBody).toMatchObject({ success: true, data: { name: originalName, category: "weight" } });
  expect(Number(createdBody.data.gramsPerUnit)).toBe(250);
  await expect(createDialog).toBeHidden();

  await page.getByPlaceholder("搜索名称或分类...").fill(originalName);
  const createdRow = page.getByRole("row").filter({ hasText: originalName });
  await expect(createdRow).toBeVisible();
  await expect(createdRow).toContainText("250");
  await expect
    .poll(async () => {
      const row = await e2ePrisma.unit.findUnique({ where: { name: originalName } });
      return row ? { category: row.category, gramsPerUnit: Number(row.gramsPerUnit) } : null;
    })
    .toEqual({ category: "weight", gramsPerUnit: 250 });

  await expect(page.getByRole("cell", { name: "斤", exact: true })).toBeHidden();

  await createdRow.getByRole("button", { name: "编辑", exact: true }).click();
  const editDialog = page.getByRole("dialog", { name: "编辑单位" });
  await editDialog.getByLabel(/^名称/).fill(updatedName);
  await editDialog.getByLabel(/^换算克数/).fill("375");

  const updateResponse = page.waitForResponse((response) =>
    response.url().match(/\/api\/units\/\d+$/) !== null && response.request().method() === "PUT"
  );
  await editDialog.getByRole("button", { name: "保存", exact: true }).click();
  const updated = await updateResponse;
  expect(updated.status()).toBe(200);
  const updatedBody = await updated.json();
  expect(updatedBody).toMatchObject({ success: true, data: { name: updatedName } });
  expect(Number(updatedBody.data.gramsPerUnit)).toBe(375);
  await expect(editDialog).toBeHidden();

  await page.getByPlaceholder("搜索名称或分类...").fill(updatedName);
  const updatedRow = page.getByRole("row").filter({ hasText: updatedName });
  await expect(updatedRow).toBeVisible();
  await expect(updatedRow).toContainText("375");
  await expect(page.getByRole("cell", { name: originalName, exact: true })).toHaveCount(0);
  await expect
    .poll(async () => {
      const row = await e2ePrisma.unit.findUnique({ where: { name: updatedName } });
      return row ? Number(row.gramsPerUnit) : null;
    })
    .toBe(375);

  await updatedRow.getByRole("button", { name: "删除", exact: true }).click();
  const deleteDialog = page.getByRole("dialog", { name: "确认删除" });
  await expect(deleteDialog).toContainText(updatedName);

  const deleteResponse = page.waitForResponse((response) =>
    response.url().match(/\/api\/units\/\d+$/) !== null && response.request().method() === "DELETE"
  );
  await deleteDialog.getByRole("button", { name: "删除", exact: true }).click();
  const deleted = await deleteResponse;
  expect(deleted.status()).toBe(200);
  await expect(deleted.json()).resolves.toEqual({ success: true, data: true });
  await expect(deleteDialog).toBeHidden();
  await expect(page.getByRole("cell", { name: updatedName, exact: true })).toHaveCount(0);
  await expect
    .poll(() => e2ePrisma.unit.count({ where: { name: updatedName } }))
    .toBe(0);
});
