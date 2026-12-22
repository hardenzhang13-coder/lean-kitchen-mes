import { randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import { expect, test, type Page } from "@playwright/test";
import { e2ePrisma } from "./db";

const suffix = randomUUID().slice(0, 8);
const prefix = `E2E采购-${suffix}`;
const storeName = `${prefix}门店`;
const supplierName = `${prefix}供应商`;
const ingredientName = `${prefix}土豆`;
const buyerUsername = `e2e_buyer_${suffix}`;
const buyerPassword = "e2e-password-2026";

let storeId: number | null = null;
let supplierId: number | null = null;
let ingredientId: number | null = null;
let buyerUserId: number | null = null;
const createdOrderIds: number[] = [];

async function login(page: Page, username = "e2e-admin", password = "e2e-password-2026") {
  await page.context().clearCookies();
  await page.goto("/login");
  await page.getByLabel("用户名", { exact: true }).fill(username);
  await page.getByLabel("密码", { exact: true }).fill(password);
  await page.getByRole("button", { name: "安全登录" }).click();
  await expect(page).not.toHaveURL(/\/login$/, { timeout: 10_000 });
}

async function expectNoHorizontalOverflow(page: Page, widths = [1280, 1440, 1920]) {
  for (const width of widths) {
    await page.setViewportSize({ width, height: 900 });
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1))
      .toBe(true);
  }
}

async function openOrderDetail(page: Page, orderCode?: string) {
  await page.goto("/purchases?tab=orders");
  await page.getByPlaceholder("搜索单号、供应商、采购人").fill(orderCode ?? supplierName);
  const row = page.getByRole("row").filter({ hasText: orderCode ?? supplierName }).first();
  await expect(row).toBeVisible();
  await row.click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("单据信息", { exact: true })).toBeVisible();
  return dialog;
}

test.beforeAll(async () => {
  createdOrderIds.length = 0;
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

  const purchaseRole = await e2ePrisma.role.findUnique({ where: { code: "purchase" } });
  if (purchaseRole) {
    const passwordHash = await bcrypt.hash(buyerPassword, 10);
    const buyer = await e2ePrisma.user.create({
      data: {
        username: buyerUsername,
        password: passwordHash,
        name: "E2E 采购员",
        role: "采购",
        roleId: purchaseRole.id,
        storeScopeMode: "all",
      },
    });
    buyerUserId = buyer.id;
  }
});

test.afterAll(async () => {
  if (createdOrderIds.length > 0) {
    await e2ePrisma.operationLog.deleteMany({
      where: { entity: "PurchaseOrder", entityId: { in: createdOrderIds } },
    });
    await e2ePrisma.purchaseOrder.deleteMany({ where: { id: { in: createdOrderIds } } });
  }
  if (buyerUserId != null) {
    await e2ePrisma.operationLog.deleteMany({ where: { userId: buyerUserId } });
    await e2ePrisma.user.deleteMany({ where: { id: buyerUserId } });
  }
  if (ingredientId != null) await e2ePrisma.ingredient.deleteMany({ where: { id: ingredientId } });
  if (supplierId != null) await e2ePrisma.supplier.deleteMany({ where: { id: supplierId } });
  if (storeId != null) await e2ePrisma.store.deleteMany({ where: { id: storeId } });
  await e2ePrisma.$disconnect();
});

test("采购闭环：三档宽度、录单防错、连录、筛选清回全部、修订 Diff 与作废恢复", async ({ page }) => {
  test.setTimeout(120_000);
  await login(page);

  // 1. 验证采购主页面三个页签在 1280/1440/1920 下均无页面级横向溢出
  await page.goto("/purchases?tab=orders");
  await expect(page.getByRole("heading", { name: "采购管理" })).toBeVisible();
  await expectNoHorizontalOverflow(page);

  await page.getByRole("tab", { name: "采购台账", exact: true }).click();
  await expectNoHorizontalOverflow(page, [1280, 1440]);

  await page.getByRole("tab", { name: "采购汇总", exact: true }).click();
  await expectNoHorizontalOverflow(page, [1280, 1440]);

  // 2. 进入新建采购单，验证 1280 宽度与录单防错体验
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/purchases/new");
  await expectNoHorizontalOverflow(page, [1280, 1440, 1920]);
  await page.setViewportSize({ width: 1280, height: 900 });

  await page.getByRole("combobox", { name: "选择门店" }).click();
  await page.getByRole("option", { name: storeName, exact: true }).click();

  await page.getByRole("combobox", { name: "选择供应商" }).click();
  const supplierDialog = page.getByRole("dialog", { name: "选择供应商" });
  await supplierDialog.getByPlaceholder("搜索供应商名称、联系人、电话、备注...").fill(supplierName);
  await supplierDialog.getByRole("row").filter({ hasText: supplierName }).click();
  await supplierDialog.getByRole("button", { name: "确认选择" }).click();

  await page.getByLabel(/^单据编号/).fill("DN-CONT-001");
  await page.getByLabel(/^实际采购人/).fill("张师傅");
  await page.getByLabel(/^付款人/).fill("李会计");

  await page.getByRole("button", { name: "添加原料", exact: true }).click();
  const picker = page.getByRole("dialog", { name: "选择原料" });
  await picker.getByPlaceholder("搜索名称或编码").fill(ingredientName);
  await picker.getByRole("row").filter({ hasText: ingredientName }).click();
  await picker.getByRole("button", { name: "加入明细", exact: true }).click();
  await expect(picker).toBeHidden();

  const draftRow = page.getByRole("main").getByRole("row").filter({ hasText: ingredientName });
  const priceInput = draftRow.getByRole("textbox", { name: `单价 ${ingredientName}` });
  const qtyInput = draftRow.getByRole("textbox", { name: `数量 ${ingredientName}` });
  const amountInput = draftRow.getByRole("textbox", { name: `金额 ${ingredientName}` });

  // 自动聚焦数量框 + 采购单位后缀 + 参考价提示 + 1280px 输入框无挤压
  await expect(qtyInput).toBeFocused();
  await expect(draftRow.getByText("斤", { exact: true })).toBeVisible();
  await expect(draftRow.getByText("参考价，请核实")).toBeVisible();
  const qtyBox = await qtyInput.boundingBox();
  expect(qtyBox?.width ?? 0).toBeGreaterThanOrEqual(55);

  // 多小数点输入归一化防 NaN，修改单价后参考价提示消失
  await priceInput.fill("2.5.1");
  await expect(priceInput).toHaveValue("2.51");
  await expect(draftRow.getByText("参考价，请核实")).toBeHidden();
  await priceInput.fill("2");

  // 空数量点保存 -> 行级中文报错
  await page.getByRole("button", { name: "保存采购单", exact: true }).click();
  await expect(draftRow.getByText("请填写大于 0 的采购数量")).toBeVisible();

  await qtyInput.fill("2");
  await expect(amountInput).toHaveValue("4");

  // 删行防误点：点删除后可通过 toast「撤销」完整恢复
  await draftRow.getByRole("button", { name: `删除明细 ${ingredientName}` }).click();
  await expect(page.getByRole("row").filter({ hasText: ingredientName })).toHaveCount(0);
  await page.getByRole("button", { name: "撤销", exact: true }).click();
  const restoredRow = page.getByRole("row").filter({ hasText: ingredientName });
  await expect(restoredRow).toBeVisible();
  await expect(restoredRow.getByRole("textbox", { name: `数量 ${ingredientName}` })).toHaveValue("2");
  await expect(restoredRow.getByRole("textbox", { name: `单价 ${ingredientName}` })).toHaveValue("2");

  // 3. 保存并新增下一张：保留门店/供应商/采购人/付款人，清送货单号与明细
  const continueResponse = page.waitForResponse(
    (response) => response.url().endsWith("/api/purchase-orders") && response.request().method() === "POST"
  );
  await page.getByRole("button", { name: "保存并新增下一张", exact: true }).click();
  const firstCreated = await continueResponse;
  expect(firstCreated.status()).toBe(201);
  const firstBody = await firstCreated.json();
  createdOrderIds.push(firstBody.data.id);

  await expect(page).toHaveURL(/\/purchases\/new$/);
  await expect(page.getByLabel(/^实际采购人/)).toHaveValue("张师傅");
  await expect(page.getByLabel(/^付款人/)).toHaveValue("李会计");
  await expect(page.getByLabel(/^单据编号/)).toHaveValue("");
  await expect(page.getByText("还没有采购明细")).toBeVisible();

  // 4. 录入第二张单用于完整修订/Diff/作废/撤销作废闭环
  await page.getByRole("button", { name: "添加原料", exact: true }).click();
  const picker2 = page.getByRole("dialog", { name: "选择原料" });
  await picker2.getByPlaceholder("搜索名称或编码").fill(ingredientName);
  await picker2.getByRole("row").filter({ hasText: ingredientName }).click();
  await picker2.getByRole("button", { name: "加入明细", exact: true }).click();
  await expect(picker2).toBeHidden();
  const secondRow = page.getByRole("main").getByRole("row").filter({ hasText: ingredientName });
  await secondRow.getByRole("textbox", { name: `单价 ${ingredientName}` }).fill("2");
  await secondRow.getByRole("textbox", { name: `数量 ${ingredientName}` }).fill("2");

  const createResponse = page.waitForResponse(
    (response) => response.url().endsWith("/api/purchase-orders") && response.request().method() === "POST"
  );
  await page.getByRole("button", { name: "保存采购单", exact: true }).click();
  const created = await createResponse;
  expect(created.status()).toBe(201);
  const createdBody = await created.json();
  const orderId = createdBody.data.id as number;
  const orderCode = createdBody.data.code as string;
  createdOrderIds.push(orderId);
  expect(createdBody.data).toMatchObject({
    storeName,
    supplierName,
    status: "正常",
    version: 1,
    totalAmount: 4,
    items: [{ ingredientName, qty: 2, unitPrice: 2, amount: 4 }],
  });
  await expect(page).toHaveURL(/\/purchases\?tab=orders$/);

  // 5. 验证筛选器选定后可切回「全部门店」+ 列表展示单号列
  const storeFilter = page.getByRole("combobox", { name: "筛选门店" });
  await storeFilter.click();
  await page.getByRole("option", { name: storeName, exact: true }).click();
  await expect(storeFilter).toContainText(storeName);

  await storeFilter.click();
  await page.getByRole("option", { name: "全部门店", exact: true }).click();
  await expect(storeFilter).toContainText("全部门店");

  await page.getByPlaceholder("搜索单号、供应商、采购人").fill(orderCode);
  const orderRow = page.getByRole("row").filter({ hasText: orderCode });
  await expect(orderRow).toBeVisible();
  await orderRow.getByRole("button", { name: "编辑", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/purchases/${orderId}/edit$`));

  const editRow = page.getByRole("row").filter({ hasText: ingredientName });
  await editRow.getByRole("textbox", { name: `单价 ${ingredientName}` }).fill("3");
  await editRow.getByRole("textbox", { name: `数量 ${ingredientName}` }).fill("3");

  const updateResponse = page.waitForResponse(
    (response) => response.url().endsWith(`/api/purchase-orders/${orderId}`) && response.request().method() === "PATCH"
  );
  await page.getByRole("button", { name: "保存采购单", exact: true }).click();
  const updated = await updateResponse;
  expect(updated.status()).toBe(200);
  await expect(updated.json()).resolves.toMatchObject({
    success: true,
    data: { id: orderId, status: "正常", version: 2, totalAmount: 9 },
  });

  // 6. 详情作废、撤销作废与修订记录 Diff 对比验证
  let dialog = await openOrderDetail(page, orderCode);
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
  const v2Row = dialog.getByRole("row").filter({ hasText: /v2\s*修改/ });
  const v1Row = dialog.getByRole("row").filter({ hasText: /v1\s*创建/ });
  await expect(v1Row).toBeVisible();
  await expect(v2Row).toBeVisible();
  await expect(dialog.getByRole("row").filter({ hasText: /v3\s*作废/ })).toBeVisible();
  await expect(dialog.getByRole("row").filter({ hasText: /v4\s*撤销作废/ })).toBeVisible();

  // 点击 v2 查看旧值删除线 → 新值高亮对比
  await v2Row.click();
  await expect(dialog.getByText("版本对比 v1 → v2")).toBeVisible();
  await expect(dialog.getByText("明细修改 1 项")).toBeVisible();
  await expect(dialog.getByText("¥2.00")).toBeVisible();
  await expect(dialog.getByText("¥3.00")).toBeVisible();
  await dialog.getByRole("button", { name: "完整快照", exact: true }).click();
  await expect(dialog.getByText("采购单号", { exact: true })).toBeVisible();

  await v1Row.click();
  await expect(dialog.getByText("初始快照 v1")).toBeVisible();
  await dialog.getByRole("button", { name: "关闭", exact: true }).first().click();

  // 7. 数据库与操作日志断言
  const persisted = await e2ePrisma.purchaseOrder.findUnique({
    where: { id: orderId },
    include: { items: true, revisions: true },
  });
  expect(persisted).toMatchObject({ status: "正常", version: 4, itemCount: 1 });
  expect(Number(persisted?.totalAmount)).toBe(9);
  expect(Number(persisted?.items[0].qty)).toBe(3);
  expect(Number(persisted?.items[0].unitPrice)).toBe(3);
  expect(persisted?.revisions.map((revision) => revision.action)).toEqual(["CREATE", "UPDATE", "VOID", "RESTORE"]);

  const logs = await e2ePrisma.operationLog.findMany({
    where: { entity: "PurchaseOrder", entityId: orderId },
    orderBy: { id: "asc" },
  });
  expect(logs.map((log) => log.action)).toEqual(["CREATE", "UPDATE", "UPDATE", "UPDATE"]);

  // 8. 核对台账与汇总（两张单合计 4 + 9 = 13）
  await page.getByRole("tab", { name: "采购台账", exact: true }).click();
  await expect(page.getByRole("row").filter({ hasText: ingredientName }).first()).toBeVisible();

  await page.getByRole("tab", { name: "采购汇总", exact: true }).click();
  await expect(page.getByRole("heading", { name: "按供应商汇总" })).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: supplierName })).toContainText("¥13.00");

  // 9. 采购员角色 RBAC 界面显隐与后端权限边界
  if (buyerUserId != null) {
    await login(page, buyerUsername, buyerPassword);
    await page.goto("/purchases?tab=orders");
    await expect(page.getByRole("button", { name: "新增采购单", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "导出数据", exact: true })).toBeVisible();

    const buyerDialog = await openOrderDetail(page, orderCode);
    await expect(buyerDialog.getByRole("button", { name: "编辑", exact: true })).toBeVisible();
    await expect(buyerDialog.getByRole("button", { name: "作废", exact: true })).toHaveCount(0);

    const voidAttempt = await page.request.post(`/api/purchase-orders/${orderId}/void`, {
      data: { reason: "无权限测试", version: 4 },
    });
    expect(voidAttempt.status()).toBe(403);
  }
});
