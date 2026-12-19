import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { prisma } from "@/lib/server/prisma";
import { createAgentMcpServer } from "../agent-tools";

jest.mock("@/lib/server/prisma", () => ({
  prisma: {
    ingredientCategoryL1: { findMany: jest.fn() },
    ingredientCategoryL3: { findMany: jest.fn() },
    ingredient: {
      groupBy: jest.fn(),
      findMany: jest.fn(),
      findFirst: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    ingredientTypeL1: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
    },
    ingredientCategoryL2: { findMany: jest.fn(), findUnique: jest.fn() },
    unit: { findMany: jest.fn() },
  },
}));

const mockedPrisma = prisma as unknown as {
  ingredientCategoryL1: { findMany: jest.Mock };
  ingredientCategoryL3: { findMany: jest.Mock };
  ingredient: {
    groupBy: jest.Mock;
    findMany: jest.Mock;
    findFirst: jest.Mock;
    findUnique: jest.Mock;
    create: jest.Mock;
    update: jest.Mock;
  };
  ingredientCategoryL2: { findMany: jest.Mock; findUnique: jest.Mock };
  ingredientTypeL1: { findMany: jest.Mock; findUnique: jest.Mock };
  unit: { findMany: jest.Mock };
};

describe("MCP 协议集成", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockedPrisma.ingredientCategoryL1.findMany.mockResolvedValue([
      { code: "VEG", name: "蔬菜", description: null },
    ]);
    mockedPrisma.ingredientCategoryL2.findMany.mockResolvedValue([
      { code: "VEG-LEF", name: "叶菜", description: null, parentCode: "VEG" },
    ]);
    mockedPrisma.ingredientCategoryL3.findMany.mockResolvedValue([]);
    mockedPrisma.ingredient.groupBy.mockResolvedValue([
      { l2Code: "VEG-LEF", _count: { _all: 3 } },
    ]);
    mockedPrisma.ingredientTypeL1.findMany.mockResolvedValue([
      {
        id: 1,
        code: "SEA-01",
        name: "单品调料",
        description: null,
        domain: "seasoning",
        isActive: true,
        sortOrder: 1,
        children: [],
      },
    ]);
    mockedPrisma.ingredient.findMany.mockResolvedValue([]);
    mockedPrisma.ingredient.findFirst.mockResolvedValue({ code: "ING-0001" });
    mockedPrisma.ingredientCategoryL2.findUnique.mockResolvedValue({
      code: "VEG-LEF",
      name: "叶菜",
      domain: "food",
    });
    mockedPrisma.unit.findMany.mockResolvedValue([{ name: "斤", gramsPerUnit: 500 }]);
    mockedPrisma.ingredient.create.mockResolvedValue({
      id: 2,
      code: "ING-0002",
      name: "菜苔",
      alias: null,
      kind: "food",
      l2Code: "VEG-LEF",
      l3Code: null,
      purchaseUnit: "斤",
      stockUnit: "斤",
      unitsPerPurchase: 1,
      purchaseSpec: null,
      latestRefPrice: null,
      pricePerJin: null,
      yieldRate: 78,
      season: "四季",
      storage: "常温",
      createdAt: new Date(),
    });
  });

  it("完成 initialize、tools/list 与 tools/call 闭环", async () => {
    const server = createAgentMcpServer({
      userId: 7,
      username: "zhang",
      role: "业务运营",
      permissionCodes: [
        "ingredient_category.view",
        "ingredient_type.view",
        "ingredient.view",
        "ingredient.create",
        "ingredient.update",
      ],
    });
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    await server.connect(serverTransport);
    const client = new Client({ name: "kmes-test-client", version: "1.0.0" });
    await client.connect(clientTransport);

    const tools = await client.listTools();
    expect(tools.tools.map((tool) => tool.name)).toEqual(
      expect.arrayContaining(["list_ingredient_categories", "list_ingredient_types", "search_ingredients", "get_ingredient_detail", "upsert_ingredient"])
    );

    const result = await client.callTool({ name: "list_ingredient_categories", arguments: {} });
    const content = result.content as Array<{ type: string; text?: string }>;
    const text = content[0];
    expect(text?.type).toBe("text");
    if (!text || text.type !== "text" || typeof text.text !== "string") {
      throw new Error("expected text result");
    }
    const payload = JSON.parse(text.text);
    expect(payload.total).toBe(2);
    expect(payload.categories).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: "VEG-LEF", name: "叶菜", ingredientCount: 3 }),
      ])
    );

    const writeResult = await client.callTool({
      name: "upsert_ingredient",
      arguments: { name: "菜苔", l2Code: "VEG-LEF", purchaseUnit: "斤", stockUnit: "斤", yieldRate: 78 },
    });
    const writeContent = writeResult.content as Array<{ type: string; text?: string }>;
    const writeText = writeContent[0];
    if (!writeText || writeText.type !== "text" || typeof writeText.text !== "string") {
      throw new Error("expected text write result");
    }
    expect(JSON.parse(writeText.text)).toMatchObject({
      status: "created",
      ingredient: { code: "ING-0002", name: "菜苔", yieldRate: 78 },
    });

    await client.close();
    await server.close();
  });
});
