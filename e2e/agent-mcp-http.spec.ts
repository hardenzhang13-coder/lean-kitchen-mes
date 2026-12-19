import { createHash, randomBytes } from "node:crypto";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { expect, test } from "@playwright/test";
import { e2ePrisma } from "./db";

const suffix = randomBytes(4).toString("hex");
const ingredientName = `E2E-Agent食材-${suffix}`;
const seasoningName = `E2E-Agent调味品-${suffix}`;
const spiceName = `E2E-Agent香料-${suffix}`;
let credentialId: number | null = null;
let ingredientIds: number[] = [];

function textPayload(result: Awaited<ReturnType<Client["callTool"]>>): unknown {
  const content = result.content as Array<{ type: string; text?: string }>;
  const text = content[0];
  if (!text || text.type !== "text" || typeof text.text !== "string") {
    throw new Error("MCP 未返回文本结果");
  }
  return JSON.parse(text.text);
}

test.afterEach(async () => {
  for (const ingredientId of ingredientIds) {
    await e2ePrisma.operationLog.deleteMany({ where: { entity: "Ingredient", entityId: ingredientId } });
    await e2ePrisma.ingredient.deleteMany({ where: { id: ingredientId } });
  }
  ingredientIds = [];
  if (credentialId) await e2ePrisma.agentCredential.deleteMany({ where: { id: credentialId } });
});

test.afterAll(async () => {
  await e2ePrisma.$disconnect();
});

test("真实 HTTP MCP 完成三类原料建档并在对应清单可见", async ({ page, baseURL }) => {
  test.setTimeout(60_000);
  const admin = await e2ePrisma.user.findUnique({ where: { username: "e2e-admin" } });
  if (!admin) throw new Error("E2E 管理员不存在");

  const token = `kmes_${randomBytes(24).toString("base64url")}`;
  const permissionRows = await e2ePrisma.permission.findMany({
    where: {
      code: {
        in: [
          "ingredient.view",
          "ingredient.create",
          "ingredient.update",
          "ingredient_category.view",
          "ingredient_type.view",
        ],
      },
    },
    select: { id: true },
  });
  const credential = await e2ePrisma.agentCredential.create({
    data: {
      name: `E2E-MCP-${token.slice(5, 13)}`,
      tokenHash: createHash("sha256").update(token).digest("hex"),
      tokenPrefix: token.slice(0, 11),
      userId: admin.id,
      permissions: {
        create: permissionRows.map((permission) => ({ permissionId: permission.id })),
      },
    },
  });
  credentialId = credential.id;

  const transport = new StreamableHTTPClientTransport(new URL("/api/agent/mcp", baseURL), {
    requestInit: { headers: { Authorization: `Bearer ${token}` } },
  });
  const client = new Client({ name: "kmes-e2e-client", version: "1.0.0" });
  await client.connect(transport);

  try {
    const tools = await client.listTools();
    expect(tools.tools.map((tool) => tool.name)).toEqual(
      expect.arrayContaining([
        "list_ingredient_categories",
        "list_ingredient_types",
        "search_ingredients",
        "get_ingredient_detail",
        "upsert_ingredient",
      ])
    );

    const categories = textPayload(await client.callTool({ name: "list_ingredient_categories", arguments: {} })) as {
      categories: Array<{ code: string }>;
    };
    expect(categories.categories.some((category) => category.code === "VEG-LEF")).toBe(true);

    const created = textPayload(await client.callTool({
      name: "upsert_ingredient",
      arguments: {
        name: ingredientName,
        kind: "food",
        l2Code: "VEG-LEF",
        purchaseUnit: "斤",
        stockUnit: "斤",
        yieldRate: 78,
      },
    })) as { status: string; ingredient: { id: number; code: string; yieldRate: number } };
    expect(created.status).toBe("created");
    expect(created.ingredient.yieldRate).toBe(78);
    ingredientIds.push(created.ingredient.id);

    const seasoningTypes = textPayload(await client.callTool({
      name: "list_ingredient_types",
      arguments: { kind: "seasoning" },
    })) as { types: Array<{ id: number; level: number }> };
    const seasoningType = seasoningTypes.types.find((entry) => entry.level === 1);
    if (!seasoningType) throw new Error("E2E 缺少调味品一级分类");
    const seasoning = textPayload(await client.callTool({
      name: "upsert_ingredient",
      arguments: {
        name: seasoningName,
        kind: "seasoning",
        typeL1Id: seasoningType.id,
        purchaseUnit: "瓶",
        stockUnit: "瓶",
      },
    })) as { status: string; ingredient: { id: number; kind: string } };
    expect(seasoning.status).toBe("created");
    expect(seasoning.ingredient.kind).toBe("seasoning");
    ingredientIds.push(seasoning.ingredient.id);

    const spiceTypes = textPayload(await client.callTool({
      name: "list_ingredient_types",
      arguments: { kind: "spice" },
    })) as { types: Array<{ id: number; level: number }> };
    const spiceType = spiceTypes.types.find((entry) => entry.level === 1);
    if (!spiceType) throw new Error("E2E 缺少香料一级分类");
    const spice = textPayload(await client.callTool({
      name: "upsert_ingredient",
      arguments: {
        name: spiceName,
        kind: "spice",
        typeL1Id: spiceType.id,
        purchaseUnit: "袋",
        stockUnit: "袋",
      },
    })) as { status: string; ingredient: { id: number; kind: string } };
    expect(spice.status).toBe("created");
    expect(spice.ingredient.kind).toBe("spice");
    ingredientIds.push(spice.ingredient.id);

    for (const ingredientId of ingredientIds) {
      const log = await e2ePrisma.operationLog.findFirst({
        where: { entity: "Ingredient", entityId: ingredientId, userId: admin.id },
      });
      expect(log?.action).toBe("CREATE");
      expect(log?.description).toContain("Agent 写入");
    }
  } finally {
    await client.close();
  }

  await e2ePrisma.agentCredentialPermission.deleteMany({ where: { credentialId: credential.id } });
  const viewPermission = await e2ePrisma.permission.findUnique({ where: { code: "ingredient.view" } });
  if (!viewPermission) throw new Error("缺少 ingredient.view 权限");
  await e2ePrisma.agentCredentialPermission.create({
    data: { credentialId: credential.id, permissionId: viewPermission.id },
  });
  const readOnlyClient = new Client({ name: "kmes-e2e-readonly", version: "1.0.0" });
  await readOnlyClient.connect(new StreamableHTTPClientTransport(new URL("/api/agent/mcp", baseURL), {
    requestInit: { headers: { Authorization: `Bearer ${token}` } },
  }));
  try {
    const readOnlyTools = await readOnlyClient.listTools();
    expect(readOnlyTools.tools.map((tool) => tool.name)).toContain("search_ingredients");
    expect(readOnlyTools.tools.map((tool) => tool.name)).not.toContain("upsert_ingredient");
  } finally {
    await readOnlyClient.close();
  }

  await page.goto("/login");
  await page.getByLabel("用户名", { exact: true }).fill("e2e-admin");
  await page.getByLabel("密码", { exact: true }).fill("e2e-password-2026");
  await page.getByRole("button", { name: "安全登录" }).click();
  await expect(page).toHaveURL(/\/$/, { timeout: 10_000 });
  await page.goto("/ingredients/raw");
  await page.getByPlaceholder("搜索名称...").fill(ingredientName);

  const row = page.getByRole("row").filter({ hasText: ingredientName });
  await expect(row).toBeVisible();
  await expect(row).toContainText("78%");

  await page.goto("/ingredients/seasoning");
  await page.getByPlaceholder("搜索名称...").fill(seasoningName);
  await expect(page.getByRole("row").filter({ hasText: seasoningName })).toBeVisible();

  await page.goto("/ingredients/spice");
  await page.getByPlaceholder("搜索名称...").fill(spiceName);
  await expect(page.getByRole("row").filter({ hasText: spiceName })).toBeVisible();
});
