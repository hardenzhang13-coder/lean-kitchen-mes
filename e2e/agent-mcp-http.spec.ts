import { createHash, randomBytes } from "node:crypto";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { expect, test } from "@playwright/test";
import { e2ePrisma } from "./db";

const ingredientName = `E2E-Agent食材-${randomBytes(4).toString("hex")}`;
let credentialId: number | null = null;
let ingredientId: number | null = null;

function textPayload(result: Awaited<ReturnType<Client["callTool"]>>): unknown {
  const content = result.content as Array<{ type: string; text?: string }>;
  const text = content[0];
  if (!text || text.type !== "text" || typeof text.text !== "string") {
    throw new Error("MCP 未返回文本结果");
  }
  return JSON.parse(text.text);
}

test.afterEach(async () => {
  if (ingredientId) {
    await e2ePrisma.operationLog.deleteMany({ where: { entity: "Ingredient", entityId: ingredientId } });
    await e2ePrisma.ingredient.deleteMany({ where: { id: ingredientId } });
  }
  if (credentialId) await e2ePrisma.agentCredential.deleteMany({ where: { id: credentialId } });
});

test.afterAll(async () => {
  await e2ePrisma.$disconnect();
});

test("真实 HTTP MCP 建档后在原料清单可见并记录绑定用户日志", async ({ page, baseURL }) => {
  test.setTimeout(60_000);
  const admin = await e2ePrisma.user.findUnique({ where: { username: "e2e-admin" } });
  if (!admin) throw new Error("E2E 管理员不存在");

  const token = `kmes_${randomBytes(24).toString("base64url")}`;
  const credential = await e2ePrisma.agentCredential.create({
    data: {
      name: `E2E-MCP-${token.slice(5, 13)}`,
      tokenHash: createHash("sha256").update(token).digest("hex"),
      tokenPrefix: token.slice(0, 11),
      userId: admin.id,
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
      expect.arrayContaining(["list_ingredient_categories", "search_ingredients", "upsert_ingredient"])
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
    ingredientId = created.ingredient.id;

    const log = await e2ePrisma.operationLog.findFirst({
      where: { entity: "Ingredient", entityId: ingredientId, userId: admin.id },
    });
    expect(log?.action).toBe("CREATE");
    expect(log?.description).toContain("Agent 写入");
  } finally {
    await client.close();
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
});
