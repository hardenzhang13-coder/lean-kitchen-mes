import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { e2ePrisma } from "./db";

const suffix = randomUUID().slice(0, 8);
const prefix = `E2E核心流-${suffix}`;
const storeName = `${prefix}门店`;
const netName = `${prefix}净菜`;
const dishName = `${prefix}菜品`;

let storeId: number | null = null;
let netIngredientId: number | null = null;
let dishId: number | null = null;
let scheduleId: number | null = null;
let planId: number | null = null;
let outboundId: number | null = null;

async function login(page: Page) {
  await page.goto("/login");
  await page.getByLabel("用户名", { exact: true }).fill("e2e-admin");
  await page.getByLabel("密码", { exact: true }).fill("e2e-password-2026");
  await page.getByRole("button", { name: "安全登录" }).click();
  await expect(page).toHaveURL(/\/$/, { timeout: 10_000 });
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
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

  const net = await e2ePrisma.netIngredient.create({
    data: {
      code: `E2E-NET-${suffix}`,
      name: netName,
      packageSpec: 500,
      unitPrice: 12,
      l2Code: "VEG-LEF",
      portion: "单人份",
      yieldRate: 100,
    },
  });
  netIngredientId = net.id;

  const dish = await e2ePrisma.dish.create({
    data: {
      code: `E2E-DISH-${suffix}`,
      name: dishName,
      status: "published",
      portion: "单人份",
      price: 25,
      netDetails: {
        create: {
          role: "main",
          netIngId: net.id,
          amountG: 500,
        },
      },
    },
  });
  dishId = dish.id;
});

test.afterAll(async () => {
  if (outboundId != null) {
    await e2ePrisma.outboundOrder.deleteMany({ where: { id: outboundId } });
  }
  if (netIngredientId != null) {
    await e2ePrisma.preppedStockLedger.deleteMany({ where: { sourceId: netIngredientId } });
    await e2ePrisma.preppedStockBatch.deleteMany({ where: { sourceId: netIngredientId } });
    await e2ePrisma.preppedStock.deleteMany({ where: { sourceId: netIngredientId } });
  }
  if (planId != null) {
    await e2ePrisma.productionPlan.deleteMany({ where: { id: planId } });
  }
  if (scheduleId != null) {
    await e2ePrisma.schedule.deleteMany({ where: { id: scheduleId } });
  }
  if (dishId != null) {
    await e2ePrisma.dish.deleteMany({ where: { id: dishId } });
  }
  if (netIngredientId != null) {
    await e2ePrisma.netIngredient.deleteMany({ where: { id: netIngredientId } });
  }
  if (storeId != null) {
    await e2ePrisma.store.deleteMany({ where: { id: storeId } });
  }
  await e2ePrisma.$disconnect();
});

test("核心业务流：排程到切配入库、出库与作废回滚", async ({ page }) => {
  test.setTimeout(120_000);
  await login(page);

  await page.goto("/schedules");
  await page.getByRole("button", { name: "去排菜", exact: true }).click();
  const scheduleDialog = page.getByRole("dialog", { name: "去排菜" });
  await scheduleDialog.getByRole("combobox").click();
  await page.getByRole("option", { name: storeName, exact: true }).click();
  await scheduleDialog.getByLabel("搜索菜品名称或编码").fill(dishName);
  await scheduleDialog.getByRole("button", { name: new RegExp(escapeRegExp(dishName)) }).click();
  await scheduleDialog.getByRole("spinbutton", { name: `${dishName} 份数`, exact: true }).fill("2");

  const createScheduleResponse = page.waitForResponse(
    (response) => response.url().endsWith("/api/schedules") && response.request().method() === "POST"
  );
  await scheduleDialog.getByRole("button", { name: "完成排菜", exact: true }).click();
  const createdSchedule = await createScheduleResponse;
  expect(createdSchedule.status()).toBe(201);
  const createdScheduleBody = await createdSchedule.json();
  scheduleId = createdScheduleBody.data.id;
  expect(scheduleId).toEqual(expect.any(Number));
  await expect(page).toHaveURL(new RegExp(`/schedules/${scheduleId}$`));

  const pendingSchedule = await e2ePrisma.schedule.findUnique({
    where: { id: scheduleId! },
    include: { items: true, cuttingOrders: true },
  });
  expect(pendingSchedule).toMatchObject({ status: "待生效", storeId });
  expect(pendingSchedule?.items).toHaveLength(1);
  expect(pendingSchedule?.items[0]).toMatchObject({ dishId, quantity: 2 });
  expect(pendingSchedule?.cuttingOrders).toHaveLength(1);
  expect(Number(pendingSchedule?.cuttingOrders[0].requiredQty)).toBe(1000);

  await page.getByRole("button", { name: "确认生产", exact: true }).click();
  const activateScheduleDialog = page.getByRole("dialog", { name: "确认生产" });
  const activateScheduleResponse = page.waitForResponse(
    (response) =>
      response.url().endsWith(`/api/schedules/${scheduleId}/activate`) &&
      response.request().method() === "PUT"
  );
  await activateScheduleDialog.getByRole("button", { name: "确认并进入生产" }).click();
  expect((await activateScheduleResponse).status()).toBe(200);
  await expect
    .poll(() => e2ePrisma.schedule.findUnique({ where: { id: scheduleId! }, select: { status: true } }))
    .toMatchObject({ status: "进行中" });

  await page.getByRole("button", { name: "纳入切配计划单", exact: true }).first().click();
  const planDialog = page.getByRole("dialog", { name: "新建切配计划" });
  await expect(planDialog).toBeVisible();
  await planDialog.getByRole("textbox").first().fill(`${prefix}备注`);
  await planDialog.getByRole("button", { name: "确认切配量", exact: true }).click();
  const confirmPlanDialog = page.getByRole("dialog", { name: "确认切配量" });
  await expect(confirmPlanDialog.getByRole("heading", { name: "确认切配量" })).toBeVisible();

  const createPlanResponse = page.waitForResponse(
    (response) => response.url().endsWith("/api/production-plans") && response.request().method() === "POST"
  );
  await confirmPlanDialog.getByRole("button", { name: "确认切配计划", exact: true }).click();
  const createdPlan = await createPlanResponse;
  expect(createdPlan.status()).toBe(201);
  const createdPlanBody = await createdPlan.json();
  planId = createdPlanBody.data.id;
  expect(planId).toEqual(expect.any(Number));
  await expect(confirmPlanDialog).toBeHidden();

  await page.goto(`/production-plans/${planId}`);
  await page.getByRole("button", { name: "确认切配计划", exact: true }).click();
  const activatePlanDialog = page.getByRole("dialog", { name: "确认切配计划" });
  const activatePlanResponse = page.waitForResponse(
    (response) =>
      response.url().endsWith(`/api/production-plans/${planId}/activate`) &&
      response.request().method() === "PUT"
  );
  await activatePlanDialog.getByRole("button", { name: "确认并进入切配" }).click();
  expect((await activatePlanResponse).status()).toBe(200);
  await expect
    .poll(() => e2ePrisma.productionPlan.findUnique({ where: { id: planId! }, select: { status: true } }))
    .toMatchObject({ status: "进行中" });

  await page.getByRole("button", { name: "完成切配", exact: true }).click();
  const completeDialog = page.getByRole("dialog", { name: "完成切配确认" });
  const completeRow = completeDialog.getByRole("row").filter({ hasText: netName });
  await completeRow.getByRole("spinbutton").fill("2");
  const completeResponse = page.waitForResponse(
    (response) =>
      response.url().endsWith(`/api/production-plans/${planId}/complete`) &&
      response.request().method() === "PUT"
  );
  await completeDialog.getByRole("button", { name: "提交并入库" }).click();
  const completed = await completeResponse;
  expect(completed.status()).toBe(200);
  await expect(completed.json()).resolves.toMatchObject({
    success: true,
    data: { status: "已完成", inPortions: 2 },
  });
  await expect(completeDialog).toBeHidden();

  await expect
    .poll(async () => {
      const plan = await e2ePrisma.productionPlan.findUnique({ where: { id: planId! }, select: { status: true } });
      const schedule = await e2ePrisma.schedule.findUnique({ where: { id: scheduleId! }, select: { status: true } });
      const stock = await e2ePrisma.preppedStock.findUnique({
        where: { sourceType_sourceId: { sourceType: "net", sourceId: netIngredientId! } },
      });
      return { plan: plan?.status, schedule: schedule?.status, portions: Number(stock?.currentPortions), qty: Number(stock?.currentQty) };
    })
    .toEqual({ plan: "已完成", schedule: "已完成", portions: 2, qty: 1000 });

  const stockInLedger = await e2ePrisma.preppedStockLedger.findFirst({
    where: { sourceId: netIngredientId!, changeType: "stock_in", bizId: planId! },
  });
  expect(Number(stockInLedger?.changePortions)).toBe(2);
  expect(Number(stockInLedger?.changeQty)).toBe(1000);

  await page.goto("/inventory/outbound/new");
  await page.getByLabel("搜索收货门店").fill(storeName);
  await page.getByRole("button", { name: new RegExp(escapeRegExp(storeName)) }).click();
  const scheduleTitle = pendingSchedule?.title ?? "";
  await page.getByLabel("搜索排程单").fill(scheduleTitle);
  await page.getByRole("button", { name: new RegExp(escapeRegExp(scheduleTitle)) }).click();
  await page.getByRole("button", { name: "下一步", exact: true }).click();
  await page.getByLabel(`${netName} 本次出库数`).fill("1");

  const createOutboundResponse = page.waitForResponse(
    (response) => response.url().endsWith("/api/outbound-orders") && response.request().method() === "POST"
  );
  await page.getByRole("button", { name: "确认出库", exact: true }).click();
  const createdOutbound = await createOutboundResponse;
  expect(createdOutbound.status()).toBe(201);
  const createdOutboundBody = await createdOutbound.json();
  outboundId = createdOutboundBody.data.id;
  expect(outboundId).toEqual(expect.any(Number));
  await expect(page).toHaveURL(new RegExp(`/inventory/outbound/${outboundId}$`));
  await expect(page.getByText("已出库", { exact: true })).toBeVisible();

  await expect
    .poll(async () => {
      const order = await e2ePrisma.outboundOrder.findUnique({ where: { id: outboundId! }, select: { status: true, totalPortions: true } });
      const stock = await e2ePrisma.preppedStock.findUnique({
        where: { sourceType_sourceId: { sourceType: "net", sourceId: netIngredientId! } },
      });
      return { status: order?.status, total: Number(order?.totalPortions), portions: Number(stock?.currentPortions), qty: Number(stock?.currentQty) };
    })
    .toEqual({ status: "confirmed", total: 1, portions: 1, qty: 500 });

  const stockOutLedger = await e2ePrisma.preppedStockLedger.findFirst({
    where: { sourceId: netIngredientId!, changeType: "stock_out", bizId: outboundId! },
  });
  expect(Number(stockOutLedger?.changePortions)).toBe(1);
  expect(Number(stockOutLedger?.changeQty)).toBe(500);

  await page.getByRole("button", { name: "作废", exact: true }).click();
  const voidDialog = page.getByRole("dialog", { name: "作废出库单" });
  await voidDialog.getByPlaceholder("请填写作废原因（必填）").fill(`${prefix}作废验收`);
  const voidResponse = page.waitForResponse(
    (response) =>
      response.url().endsWith(`/api/outbound-orders/${outboundId}/void`) &&
      response.request().method() === "POST"
  );
  await voidDialog.getByRole("button", { name: "确认作废并回滚库存" }).click();
  expect((await voidResponse).status()).toBe(200);
  await expect(voidDialog).toBeHidden();
  await expect(page.getByText("已作废", { exact: true })).toBeVisible();
  await expect(page.getByText(`${prefix}作废验收`, { exact: false })).toBeVisible();

  await expect
    .poll(async () => {
      const order = await e2ePrisma.outboundOrder.findUnique({ where: { id: outboundId! }, select: { status: true, voidReason: true } });
      const stock = await e2ePrisma.preppedStock.findUnique({
        where: { sourceType_sourceId: { sourceType: "net", sourceId: netIngredientId! } },
      });
      return { status: order?.status, reason: order?.voidReason, portions: Number(stock?.currentPortions), qty: Number(stock?.currentQty) };
    })
    .toEqual({ status: "voided", reason: `${prefix}作废验收`, portions: 2, qty: 1000 });

  const rollbackLedger = await e2ePrisma.preppedStockLedger.findFirst({
    where: { sourceId: netIngredientId!, changeType: "stock_rollback", bizId: outboundId! },
  });
  expect(Number(rollbackLedger?.changePortions)).toBe(1);
  expect(Number(rollbackLedger?.changeQty)).toBe(500);
});
