import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { e2ePrisma } from "./db";

const suffix = randomUUID().slice(0, 8);
const prefix = `E2E菜品转化-${suffix}`;
const storeName = `${prefix}门店`;
const rawFoodName = `${prefix}带皮萝卜`;
const netName = `${prefix}萝卜丝`;
const rawSeasoningName = `${prefix}生抽原料`;
const seasoningName = `${prefix}标准生抽`;
const dishName = `${prefix}菜品`;

let storeId: number | null = null;
let rawFoodId: number | null = null;
let rawSeasoningId: number | null = null;
let seasoningTypeId: number | null = null;
let netIngredientId: number | null = null;
let seasoningProductId: number | null = null;
let dishId: number | null = null;
let scheduleId: number | null = null;

async function login(page: Page) {
  await page.goto("/login");
  await page.getByLabel("用户名", { exact: true }).fill("e2e-admin");
  await page.getByLabel("密码", { exact: true }).fill("e2e-password-2026");
  await page.getByRole("button", { name: "安全登录" }).click();
  await expect(page).toHaveURL(/\/$/, { timeout: 10_000 });
}

async function chooseDishOption(page: Page, placeholder: string, optionName: string) {
  await page.getByRole("combobox").filter({ hasText: placeholder }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: optionName, exact: true }).click();
  await expect(dialog).toBeHidden();
}

test.beforeAll(async () => {
  await expect(e2ePrisma.user.findUnique({ where: { username: "e2e-admin" } })).resolves.toMatchObject({
    role: "系统管理员",
  });

  const typeL1 = await e2ePrisma.ingredientTypeL1.findUniqueOrThrow({ where: { code: "SEA-01" } });
  const typeL2 = await e2ePrisma.ingredientTypeL2.create({
    data: {
      code: `E2E-SEA-${suffix}`,
      parentId: typeL1.id,
      name: `${prefix}生抽类`,
      isSystem: false,
    },
  });
  seasoningTypeId = typeL2.id;

  const store = await e2ePrisma.store.create({
    data: {
      code: `E2E-ST-${suffix}`,
      name: storeName,
      scenario: "单人份",
      isSystem: false,
    },
  });
  storeId = store.id;

  const rawFood = await e2ePrisma.ingredient.create({
    data: {
      code: `E2E-RAW-${suffix}`,
      name: rawFoodName,
      kind: "food",
      l2Code: "VEG-ROT",
      purchaseSpec: "散称",
      purchaseUnit: "斤",
      stockUnit: "斤",
      unitsPerPurchase: 1,
      pricePerJin: 20,
      yieldRate: 80,
    },
  });
  rawFoodId = rawFood.id;

  const rawSeasoning = await e2ePrisma.ingredient.create({
    data: {
      code: `E2E-SEA-RAW-${suffix}`,
      name: rawSeasoningName,
      alias: rawSeasoningName,
      kind: "seasoning",
      ingredientTypeL1Id: typeL1.id,
      purchaseSpec: "散称",
      purchaseUnit: "斤",
      stockUnit: "斤",
      unitsPerPurchase: 1,
      pricePerJin: 30,
      yieldRate: 75,
    },
  });
  rawSeasoningId = rawSeasoning.id;

  const net = await e2ePrisma.netIngredient.create({
    data: {
      code: `E2E-NET-${suffix}`,
      name: netName,
      sourceIngredientId: rawFood.id,
      yieldRate: 80,
      packageSpec: 500,
      packageMaterial: "密封袋",
      packageSize: "50cm×40cm",
      processingFeePerJin: 2,
      grossMarginRate: 0,
      unitPrice: 25,
      unit: "g",
      l2Code: "VEG-ROT",
      portion: "单人份",
      storage: "冷藏",
    },
  });
  netIngredientId = net.id;

  const seasoning = await e2ePrisma.seasoningProduct.create({
    data: {
      code: `E2E-SP-${suffix}`,
      name: seasoningName,
      productType: typeL2.name,
      productTypeId: typeL2.id,
      sourceIngredientId: rawSeasoning.id,
      yieldRate: 75,
      packageSpec: 100,
      processingFeePerJin: 1,
      grossMarginRate: 0,
      unitPrice: 40,
      storage: "常温",
    },
  });
  seasoningProductId = seasoning.id;
});

test.afterAll(async () => {
  if (dishId != null) {
    await e2ePrisma.operationLog.deleteMany({
      where: { entity: { in: ["Dish", "DishBOM", "DishProcess"] }, entityId: dishId },
    });
  }
  if (scheduleId != null) {
    await e2ePrisma.operationLog.deleteMany({ where: { entity: "Schedule", entityId: scheduleId } });
    await e2ePrisma.schedule.deleteMany({ where: { id: scheduleId } });
  }
  if (dishId != null) await e2ePrisma.dish.deleteMany({ where: { id: dishId } });
  if (seasoningProductId != null) {
    await e2ePrisma.seasoningProduct.deleteMany({ where: { id: seasoningProductId } });
  }
  if (netIngredientId != null) await e2ePrisma.netIngredient.deleteMany({ where: { id: netIngredientId } });
  if (rawSeasoningId != null) await e2ePrisma.ingredient.deleteMany({ where: { id: rawSeasoningId } });
  if (rawFoodId != null) await e2ePrisma.ingredient.deleteMany({ where: { id: rawFoodId } });
  if (storeId != null) await e2ePrisma.store.deleteMany({ where: { id: storeId } });
  if (seasoningTypeId != null) {
    await e2ePrisma.ingredientTypeL2.deleteMany({ where: { id: seasoningTypeId } });
  }
  await e2ePrisma.$disconnect();
});

test("菜品发布到排程：净料与调料产物转化关系、规格、价格和派生需求一致", async ({ page }) => {
  test.setTimeout(120_000);
  await login(page);

  await page.goto("/dishes/new");
  await page.getByLabel(/^菜品名称/).fill(dishName);
  await page.getByLabel(/^售价（元\/份）/).fill("60");
  await chooseDishOption(page, "请选择荤素类型", "素菜");

  const mainBom = page.getByRole("group", { name: "主料 BOM" });
  await mainBom.getByRole("button", { name: "添加", exact: true }).click();
  const netPicker = page.getByRole("dialog", { name: "选择主料" });
  await netPicker.getByPlaceholder("搜索名称...").fill(netName);
  const netRow = netPicker.getByRole("row").filter({ hasText: netName });
  await expect(netRow).toContainText("500g");
  await expect(netRow).toContainText(rawFoodName);
  await expect(netRow).toContainText("¥27.00/份");
  await netRow.click();
  await netPicker.getByRole("button", { name: "确认选择" }).click();
  await expect(netPicker).toBeHidden();
  await expect(mainBom.getByText(netName, { exact: true })).toBeVisible();
  await expect(mainBom.getByText("500g", { exact: true })).toBeVisible();
  await expect(mainBom.getByText("¥27.00", { exact: true })).toBeVisible();

  const seasoningBom = page.getByRole("group", { name: "调味品 BOM" });
  await seasoningBom.getByRole("button", { name: "添加", exact: true }).click();
  const seasoningPicker = page.getByRole("dialog", { name: "选择调味品" });
  await seasoningPicker.getByPlaceholder("搜索名称...").fill(seasoningName);
  const seasoningRow = seasoningPicker.getByRole("row").filter({ hasText: seasoningName });
  await expect(seasoningRow).toContainText("100g");
  await expect(seasoningRow).toContainText(rawSeasoningName);
  await expect(seasoningRow).toContainText("¥41.00/斤");
  await expect(seasoningRow).toContainText("¥8.20/份");
  await seasoningRow.click();
  await seasoningPicker.getByRole("spinbutton", { name: "用量" }).fill("10");
  await seasoningPicker.getByRole("button", { name: "确认选择" }).click();
  await expect(seasoningPicker).toBeHidden();
  await seasoningBom.getByLabel(`${seasoningName} 用量`).fill("10");
  await expect(seasoningBom.getByLabel(`${seasoningName} 用量`)).toHaveValue("10");
  await expect(seasoningBom.getByText("¥0.82", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "发布", exact: true }).click();
  const publishDialog = page.getByRole("dialog", { name: "确认发布" });
  await expect(publishDialog).toContainText(dishName);

  const createDishResponse = page.waitForResponse(
    (response) => response.url().endsWith("/api/dishes") && response.request().method() === "POST"
  );
  const saveBomResponse = page.waitForResponse(
    (response) => /\/api\/dishes\/\d+\/bom$/.test(response.url()) && response.request().method() === "PUT"
  );
  const saveProcessesResponse = page.waitForResponse(
    (response) => /\/api\/dishes\/\d+\/processes$/.test(response.url()) && response.request().method() === "PUT"
  );
  const publishResponse = page.waitForResponse(
    (response) => /\/api\/dishes\/\d+\/status$/.test(response.url()) && response.request().method() === "POST"
  );
  await publishDialog.getByRole("button", { name: "发布", exact: true }).click();

  const [createdDish, savedBom, savedProcesses, publishedDish] = await Promise.all([
    createDishResponse,
    saveBomResponse,
    saveProcessesResponse,
    publishResponse,
  ]);
  expect(createdDish.status()).toBe(201);
  expect(savedBom.status()).toBe(200);
  expect(savedProcesses.status()).toBe(200);
  expect(publishedDish.status()).toBe(200);
  const createdDishBody = await createdDish.json();
  dishId = createdDishBody.data.id;
  expect(dishId).toEqual(expect.any(Number));
  await expect(publishedDish.json()).resolves.toMatchObject({
    success: true,
    data: { id: dishId, status: "published" },
  });
  await expect(page).toHaveURL(/\/dishes$/);

  const persistedDish = await e2ePrisma.dish.findUnique({
    where: { id: dishId! },
    include: {
      netDetails: { include: { netIngredient: true } },
      seasoningDetails: { include: { product: true } },
    },
  });
  expect(persistedDish).toMatchObject({
    name: dishName,
    status: "published",
    meatType: "素菜",
    netDetails: [{ role: "main", netIngId: netIngredientId }],
    seasoningDetails: [{ type: "seasoning", sourceId: 0, specId: seasoningProductId }],
  });
  expect(Number(persistedDish?.price)).toBe(60);
  expect(Number(persistedDish?.cost)).toBe(27.82);
  expect(Number(persistedDish?.netDetails[0].amountG)).toBe(500);
  expect(Number(persistedDish?.netDetails[0].cost)).toBe(27);
  expect(Number(persistedDish?.seasoningDetails[0].amountG)).toBe(10);
  expect(Number(persistedDish?.seasoningDetails[0].cost)).toBe(0.82);
  expect(persistedDish?.netDetails[0].netIngredient).toMatchObject({
    sourceIngredientId: rawFoodId,
    unit: "g",
  });
  expect(Number(persistedDish?.netDetails[0].netIngredient.yieldRate)).toBe(80);
  expect(Number(persistedDish?.netDetails[0].netIngredient.packageSpec)).toBe(500);
  expect(Number(persistedDish?.netDetails[0].netIngredient.unitPrice)).toBe(25);
  expect(Number(persistedDish?.netDetails[0].netIngredient.processingFeePerJin)).toBe(2);
  expect(persistedDish?.seasoningDetails[0].product).toMatchObject({
    sourceIngredientId: rawSeasoningId,
    productTypeId: seasoningTypeId,
  });
  expect(Number(persistedDish?.seasoningDetails[0].product?.yieldRate)).toBe(75);
  expect(Number(persistedDish?.seasoningDetails[0].product?.packageSpec)).toBe(100);
  expect(Number(persistedDish?.seasoningDetails[0].product?.unitPrice)).toBe(40);
  expect(Number(persistedDish?.seasoningDetails[0].product?.processingFeePerJin)).toBe(1);

  await page.goto("/schedules");
  await page.getByRole("button", { name: "去排菜", exact: true }).click();
  const scheduleDialog = page.getByRole("dialog", { name: "去排菜" });
  await scheduleDialog.getByRole("combobox").click();
  await page.getByRole("option", { name: storeName, exact: true }).click();
  await scheduleDialog.getByRole("textbox", { name: "搜索菜品名称或编码" }).fill(dishName);
  const dishCard = scheduleDialog.getByRole("button", { name: new RegExp(`^${dishName} `) });
  await expect(dishCard).toHaveAttribute("aria-pressed", "false");
  await dishCard.click();
  await expect(dishCard).toHaveAttribute("aria-pressed", "true");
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

  const persistedSchedule = await e2ePrisma.schedule.findUnique({
    where: { id: scheduleId! },
    include: { items: true, cuttingOrders: true, purchasePlans: true },
  });
  expect(persistedSchedule).toMatchObject({ status: "待生效", storeId });
  expect(persistedSchedule?.items).toHaveLength(1);
  expect(persistedSchedule?.items[0]).toMatchObject({ dishId, quantity: 2 });
  expect(persistedSchedule?.cuttingOrders).toHaveLength(1);
  expect(persistedSchedule?.cuttingOrders[0]).toMatchObject({
    sourceType: "net",
    sourceId: netIngredientId,
    sourceCode: expect.stringMatching(/^E2E-NET-/),
    unit: "g",
  });
  expect(Number(persistedSchedule?.cuttingOrders[0].packageSpec)).toBe(500);
  expect(Number(persistedSchedule?.cuttingOrders[0].requiredQty)).toBe(1000);
  expect(persistedSchedule?.purchasePlans).toHaveLength(2);
  const foodPlan = persistedSchedule?.purchasePlans.find((plan) => plan.sourceId === rawFoodId);
  expect(foodPlan).toMatchObject({
    sourceType: "ingredient",
    sourceCode: expect.stringMatching(/^E2E-RAW-/),
    unit: "斤",
  });
  expect(Number(foodPlan?.grossNeed)).toBe(1250);
  expect(Number(foodPlan?.stockDeducted)).toBe(0);
  expect(Number(foodPlan?.suggestedPurchase)).toBe(2.5);
  expect(Number(foodPlan?.estimatedAmount)).toBe(50);
  const seasoningPlan = persistedSchedule?.purchasePlans.find((plan) => plan.sourceId === rawSeasoningId);
  expect(seasoningPlan).toMatchObject({
    sourceType: "seasoning",
    sourceCode: expect.stringMatching(/^E2E-SEA-RAW-/),
    unit: "斤",
  });
  expect(Number(seasoningPlan?.grossNeed)).toBe(26.67);
  expect(Number(seasoningPlan?.stockDeducted)).toBe(0);
  expect(Number(seasoningPlan?.suggestedPurchase)).toBe(0.05);
  expect(Number(seasoningPlan?.estimatedAmount)).toBe(1.6);

  await page.getByRole("tab", { name: /切配工单/ }).click();
  const cuttingRow = page.getByRole("row").filter({ hasText: netName });
  await expect(cuttingRow).toContainText("500g");
  await expect(cuttingRow).toContainText(/1,?000 g/);
  await expect(cuttingRow).toContainText("2 份");

  await page.getByRole("tab", { name: /采购计划/ }).click();
  const foodPlanRow = page.getByRole("row").filter({ hasText: rawFoodName });
  await expect(foodPlanRow).toContainText("2.50");
  await expect(foodPlanRow).toContainText("¥50.00");
  const seasoningPlanRow = page.getByRole("row").filter({ hasText: rawSeasoningName });
  await expect(seasoningPlanRow).toContainText("0.05");
  await expect(seasoningPlanRow).toContainText("¥1.60");

  const dishLogs = await e2ePrisma.operationLog.findMany({
    where: { entity: { in: ["Dish", "DishBOM", "DishProcess"] }, entityId: dishId! },
    orderBy: { id: "asc" },
  });
  expect(dishLogs.map((log) => [log.entity, log.action])).toEqual([
    ["Dish", "CREATE"],
    ["DishBOM", "UPDATE"],
    ["DishProcess", "UPDATE"],
    ["Dish", "UPDATE"],
  ]);
  expect(dishLogs.at(-1)?.description).toBe(`发布菜品: ${dishName}`);
  const scheduleLogs = await e2ePrisma.operationLog.findMany({
    where: { entity: "Schedule", entityId: scheduleId! },
  });
  expect(scheduleLogs.map((log) => log.action)).toEqual(["CREATE"]);
});
