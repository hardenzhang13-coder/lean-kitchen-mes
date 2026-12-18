import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { e2ePrisma } from "./db";

const suffix = randomUUID().slice(0, 8);
const prefix = `E2E采购-${suffix}`;
const storeName = `${prefix}门店`;
const supplierName = `${prefix}供应商`;
const ingredientName = `${prefix}土豆`;

let storeId: number | null = null;
let supplierId: number | null = null;
let ingredientId: number | null = null;
let orderId: number | null = null;

async function login(page: Page) {
  await page.goto("/login");
  await page.getByLabel("用户名", { exact: true }).fill("e2e-admin");
  await page.getByLabel("密码", { exact: true }).fill("e2e-password-2026");
  await page.getByRole("button", { name: "安全登录" }).click();
  await expect(page).toHaveURL(/\/$/, { timeout: 10_000 });
}

async function openOrderDetail(page: Page) {
  await page.goto("/purchases?tab=orders");
  await page.getByPlaceholder("搜索单号、供应商、采购人").fill(supplierName);
  const row = page.getByRole("row").filter({ hasText: supplierName });
  await expect(row).toBeVisible();
  await row.click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("单据信息", { exact: true })).toBeVisible();
  return dialog;
}

test.beforeAll(async () => {
  const store = await e2ePrisma.store.create({
    data: {
      code: `E2E-ST-${suffix}`,
      name: storeName,
      scenario: "单人份",
      isSystem: false,
    },
  });
  storeId = store.id;

  const supplier = await e2ePrisma.supplier.create({
    data: { name: supplierName, contact: "E2E", phone: "13800000000" },
  });
  supplierId = supplier.id;

  const ingredient = await e2ePrisma.ingredient.create({
    data: {
      code: `E2E-ING-${suffix}`,
      name: ingredientName,
      kind: "food",
      l2Code: "VEG-LEF",
      purchaseSpec: "散称",
      purchaseUnit: "斤",
      stockUnit: "斤",
      unitsPerPurchase: 1,
      latestRefPrice: 2,
      defaultSupplierId: supplier.id,
    },
  });
  ingredientId = ingredient.id;
});

test.afterAll(async () => {
  if (orderId != null) {
    await e2ePrisma.operationLog.deleteMany({ where: { entity: "PurchaseOrder", entityId: orderId } });
    await e2ePrisma.purchaseOrder.deleteMany({ where: { id: orderId } });
  }
  if (ingredientId != null) await e2ePrisma.ingredient.deleteMany({ where: { id: ingredientId } });
  if (supplierId != null) await e2ePrisma.supplier.deleteMany({ where: { id: supplierId } });
  if (storeId != null) await e2ePrisma.store.deleteMany({ where: { id: storeId } });
  await e2ePrisma.$disconnect();
});

test("采购闭环：创建、修订、作废、撤销作废、台账与汇总", async ({ page }) => {
  test.setTimeout(120_000);
  await login(page);
  await page.goto("/purchases/new");

  await page.getByRole("combobox", { name: "选择门店" }).click();
  await page.getByRole("option", { name: storeName, exact: true }).click();

  await page.getByRole("combobox", { name: "选择供应商" }).click();
  const supplierDialog = page.getByRole("dialog", { name: "选择供应商" });
  await supplierDialog.getByPlaceholder("搜索供应商名称、联系人、电话、备注...").fill(supplierName);
  await supplierDialog.getByRole("row").filter({ hasText: supplierName }).click();
  await supplierDialog.getByRole("button", { name: "确认选择" }).click();

  await page.getByRole("button", { name: "添加原料", exact: true }).click();
  const picker = page.getByRole("dialog", { name: "选择原料" });
  await picker.getByPlaceholder("搜索名称或编码").fill(ingredientName);
  await picker.getByRole("row").filter({ hasText: ingredientName }).click();
  await picker.getByRole("button", { name: "加入明细", exact: true }).click();
  const draftRow = page.getByRole("row").filter({ hasText: ingredientName });
  await draftRow.getByRole("textbox").nth(0).fill("2");
  await draftRow.getByRole("textbox").nth(1).fill("2");

  const createResponse = page.waitForResponse(
    (response) => response.url().endsWith("/api/purchase-orders") && response.request().method() === "POST"
  );
  await page.getByRole("button", { name: "保存采购单", exact: true }).click();
  const created = await createResponse;
  expect(created.status()).toBe(201);
  const createdBody = await created.json();
  orderId = createdBody.data.id;
  expect(createdBody.data).toMatchObject({
    storeName,
    supplierName,
    status: "正常",
    version: 1,
    totalAmount: 4,
    items: [{ ingredientName, qty: 2, unitPrice: 2, amount: 4 }],
  });
  await expect(page).toHaveURL(/\/purchases\?tab=orders$/);

  await page.getByPlaceholder("搜索单号、供应商、采购人").fill(supplierName);
  const orderRow = page.getByRole("row").filter({ hasText: supplierName });
  await expect(orderRow).toBeVisible();
  await orderRow.getByRole("button", { name: "编辑", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/purchases/${orderId}/edit$`));
  const editRow = page.getByRole("row").filter({ hasText: ingredientName });
  await editRow.getByRole("textbox").nth(1).fill("3");

  const updateResponse = page.waitForResponse(
    (response) => response.url().endsWith(`/api/purchase-orders/${orderId}`) && response.request().method() === "PATCH"
  );
  await page.getByRole("button", { name: "保存采购单", exact: true }).click();
  const updated = await updateResponse;
  expect(updated.status()).toBe(200);
  await expect(updated.json()).resolves.toMatchObject({
    success: true,
    data: { id: orderId, status: "正常", version: 2, totalAmount: 6 },
  });

  let dialog = await openOrderDetail(page);
  await dialog.getByRole("button", { name: "作废", exact: true }).click();
  const voidDialog = page.getByRole("dialog", { name: "作废采购单" });
  await voidDialog.getByPlaceholder("请填写操作原因").fill(`${prefix}作废`);
  const voidResponse = page.waitForResponse(
    (response) => response.url().endsWith(`/api/purchase-orders/${orderId}/void`) && response.request().method() === "POST"
  );
  await voidDialog.getByRole("button", { name: "确认作废", exact: true }).click();
  const voided = await voidResponse;
  expect(voided.status()).toBe(200);
  await expect(voided.json()).resolves.toMatchObject({
    success: true,
    data: { id: orderId, status: "已作废", version: 3, voidedReason: `${prefix}作废` },
  });
  await expect(voidDialog).toBeHidden();

  dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "撤销作废", exact: true }).click();
  const restoreDialog = page.getByRole("dialog", { name: "撤销作废" });
  await restoreDialog.getByPlaceholder("请填写操作原因").fill(`${prefix}恢复`);
  const restoreResponse = page.waitForResponse(
    (response) => response.url().endsWith(`/api/purchase-orders/${orderId}/restore`) && response.request().method() === "POST"
  );
  await restoreDialog.getByRole("button", { name: "确认撤销作废", exact: true }).click();
  const restored = await restoreResponse;
  expect(restored.status()).toBe(200);
  await expect(restored.json()).resolves.toMatchObject({
    success: true,
    data: { id: orderId, status: "正常", version: 4, voidedReason: null },
  });
  await expect(restoreDialog).toBeHidden();

  dialog = page.getByRole("dialog");
  await dialog.getByRole("tab", { name: /修订记录/ }).click();
  await expect(dialog.getByRole("row").filter({ hasText: /v1\s*创建/ })).toBeVisible();
  await expect(dialog.getByRole("row").filter({ hasText: /v2\s*修改/ })).toBeVisible();
  await expect(dialog.getByRole("row").filter({ hasText: /v3\s*作废/ })).toBeVisible();
  await expect(dialog.getByRole("row").filter({ hasText: /v4\s*撤销作废/ })).toBeVisible();
  await dialog.getByRole("button", { name: "关闭", exact: true }).first().click();

  const persisted = await e2ePrisma.purchaseOrder.findUnique({
    where: { id: orderId! },
    include: { items: true, revisions: true },
  });
  expect(persisted).toMatchObject({ status: "正常", version: 4, itemCount: 1 });
  expect(Number(persisted?.totalAmount)).toBe(6);
  expect(Number(persisted?.items[0].qty)).toBe(3);
  expect(persisted?.revisions.map((revision) => revision.action)).toEqual(["CREATE", "UPDATE", "VOID", "RESTORE"]);

  const logs = await e2ePrisma.operationLog.findMany({
    where: { entity: "PurchaseOrder", entityId: orderId! },
    orderBy: { id: "asc" },
  });
  expect(logs.map((log) => log.action)).toEqual(["CREATE", "UPDATE", "UPDATE", "UPDATE"]);

  await page.getByRole("tab", { name: "采购台账", exact: true }).click();
  const ledgerRow = page.getByRole("row").filter({ hasText: ingredientName });
  await expect(ledgerRow).toBeVisible();
  await expect(ledgerRow).toContainText("3 斤");
  await expect(ledgerRow).toContainText("¥6.00");

  await page.getByRole("tab", { name: "采购汇总", exact: true }).click();
  await expect(page.getByText("¥6.00", { exact: true }).first()).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: supplierName })).toContainText("¥6.00");
});
