import { NextRequest } from "next/server";

import { prisma } from "@/lib/server/prisma";
import { logOperation } from "@/lib/server/api-auth";
import { GET, POST } from "../route";

jest.mock("@/lib/server/prisma", () => ({
  prisma: {
    seasoningProduct: {
      findMany: jest.fn(),
      count: jest.fn(),
      create: jest.fn(),
      findFirst: jest.fn(),
    },
    ingredient: {
      findFirst: jest.fn(),
      findUnique: jest.fn(),
    },
    ingredientTypeL2: {
      findUnique: jest.fn(),
    },
    ingredientTypeL1: {
      findUnique: jest.fn(),
    },
  },
}));

jest.mock("@/lib/server/api-auth", () => ({
  logOperation: jest.fn(),
}));

jest.mock("@/lib/server/logger", () => ({
  logger: { error: jest.fn(), warn: jest.fn(), info: jest.fn() },
}));

const mockedPrisma = prisma as unknown as {
  seasoningProduct: {
    findMany: jest.Mock;
    count: jest.Mock;
    create: jest.Mock;
    findFirst: jest.Mock;
  };
  ingredient: { findFirst: jest.Mock; findUnique: jest.Mock };
  ingredientTypeL2: { findUnique: jest.Mock };
  ingredientTypeL1: { findUnique: jest.Mock };
};
const mockedLogOperation = logOperation as jest.Mock;

const transformSource = {
  id: 7,
  name: "蒸鱼双椒酱",
  kind: "seasoning",
  seasoningType: "单品调料",
  ingredientTypeL1Id: 1,
};

const seasoningL2 = {
  id: 11,
  parentId: 1,
  name: "酱汁类",
  description: null,
  isActive: true,
  isSystem: false,
  sortOrder: 1,
  parent: { id: 1, name: "单品调料", domain: "seasoning", isActive: true },
};

const seasoningL1 = {
  id: 1,
  domain: "seasoning",
  name: "单品调料",
  isActive: true,
};

function createRequest(body: unknown, method = "POST"): NextRequest {
  return new NextRequest("http://localhost:3000/api/seasoning-products", {
    method,
    body: JSON.stringify(body),
  });
}

function listRequest(query = ""): NextRequest {
  return new NextRequest(`http://localhost:3000/api/seasoning-products${query}`);
}

const transformPayload = {
  name: "蒸鱼双椒酱•1200g",
  sourceIngredientId: 7,
  typeL2Id: 11,
  packageSpec: 1200,
  yieldRate: 80,
};

beforeEach(() => {
  jest.clearAllMocks();
  mockedPrisma.ingredientTypeL1.findUnique.mockResolvedValue(seasoningL1);
  mockedPrisma.ingredientTypeL2.findUnique.mockResolvedValue(seasoningL2);
});

describe("GET /api/seasoning-products", () => {
  it("按 productType 过滤并分页返回", async () => {
    mockedPrisma.seasoningProduct.findMany.mockResolvedValue([]);
    mockedPrisma.seasoningProduct.count.mockResolvedValue(0);

    const res = await GET(listRequest("?productType=复合调料&page=1&pageSize=20"));
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.data).toEqual([]);
    expect(mockedPrisma.seasoningProduct.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ productType: "复合调料", deletedAt: null }),
      })
    );
  });

  it("缺省不带过滤时返回全部产物", async () => {
    mockedPrisma.seasoningProduct.findMany.mockResolvedValue([]);
    mockedPrisma.seasoningProduct.count.mockResolvedValue(0);

    await GET(listRequest());

    expect(mockedPrisma.seasoningProduct.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { deletedAt: null } })
    );
  });

  it("按来源域和一级/二级分类同时过滤", async () => {
    mockedPrisma.seasoningProduct.findMany.mockResolvedValue([]);
    mockedPrisma.seasoningProduct.count.mockResolvedValue(0);
    await GET(
      listRequest(
        "?sourceKind=spice&typeL1Id=4&typeL2Id=41&page=1&pageSize=20"
      )
    );
    expect(mockedPrisma.seasoningProduct.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          sourceIngredient: { kind: "spice" },
          productTypeRef: { parentId: 4 },
          productTypeId: 41,
        }),
      })
    );
  });
});

describe("POST /api/seasoning-products（纯转化口径）", () => {
  it("来源校验 + 转化选择二级分类 + 出成率派生单价 + 写库", async () => {
    mockedPrisma.ingredient.findFirst.mockResolvedValue(transformSource);
    mockedPrisma.ingredient.findUnique.mockResolvedValue({ pricePerJin: 10 });
    mockedPrisma.seasoningProduct.findFirst.mockResolvedValue({ code: "SP-0007" });
    mockedPrisma.seasoningProduct.create.mockResolvedValue({
      id: 99,
      code: "SP-0008",
      name: transformPayload.name,
      productType: "酱汁类",
      productTypeId: 11,
      sourceIngredientId: 7,
      yieldRate: 80,
      packageSpec: 1200,
      unitPrice: 12.5,
      processingFeePerJin: null,
      grossMarginRate: 0,
      storage: "常温",
      sourceIngredient: { ...transformSource, pricePerJin: 10 },
    });

    const res = await POST(createRequest(transformPayload));
    const json = await res.json();

    expect(res.status).toBe(201);
    expect(json.data.unitPrice).toBe(12.5); // 10 ÷ 0.8
    expect(mockedPrisma.seasoningProduct.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          productType: "酱汁类",
          productTypeId: 11,
          sourceIngredientId: 7,
          yieldRate: 80,
          packageSpec: 1200,
        }),
      })
    );
    expect(mockedLogOperation).toHaveBeenCalled();
  });

  it("来源调味品缺失时 400", async () => {
    mockedPrisma.ingredient.findFirst.mockResolvedValue(null);

    const res = await POST(createRequest(transformPayload));
    const json = await res.json();

    expect(res.status).toBe(400);
    expect(json.error).toContain("来源调味品或香料不存在");
    expect(mockedPrisma.seasoningProduct.create).not.toHaveBeenCalled();
  });

  it("来源调味品未设置一级分类时 400", async () => {
    mockedPrisma.ingredient.findFirst.mockResolvedValue({
      id: 7,
      name: "蒸鱼双椒酱",
      kind: "seasoning",
      seasoningType: null,
      ingredientTypeL1Id: null,
    });

    const res = await POST(createRequest(transformPayload));
    const json = await res.json();

    expect(res.status).toBe(400);
    expect(json.error).toContain("未设置一级分类");
    expect(mockedPrisma.seasoningProduct.create).not.toHaveBeenCalled();
  });

  it("缺少来源或出成率时 400", async () => {
    const res = await POST(
      createRequest({ ...transformPayload, sourceIngredientId: null })
    );
    expect(res.status).toBe(400);
    expect(mockedPrisma.seasoningProduct.create).not.toHaveBeenCalled();
  });

  it("来源缺每斤单价时 400，无法派生单价", async () => {
    mockedPrisma.ingredient.findFirst.mockResolvedValue(transformSource);
    mockedPrisma.ingredient.findUnique.mockResolvedValue({ pricePerJin: null });

    const res = await POST(createRequest(transformPayload));
    const json = await res.json();

    expect(res.status).toBe(400);
    expect(json.error).toContain("每斤单价");
    expect(mockedPrisma.seasoningProduct.create).not.toHaveBeenCalled();
  });

  it("香料来源成功转化：在香料一级下选择二级", async () => {
    mockedPrisma.ingredient.findFirst.mockResolvedValue({
      id: 8,
      name: "干八角",
      kind: "spice",
      seasoningType: "东方香料",
      ingredientTypeL1Id: 4,
    });
    mockedPrisma.ingredientTypeL1.findUnique.mockResolvedValue({
      id: 4,
      domain: "spice",
      name: "东方香料",
      isActive: true,
    });
    mockedPrisma.ingredientTypeL2.findUnique.mockResolvedValue({
      id: 41,
      parentId: 4,
      name: "芳香类",
      description: null,
      isActive: true,
      isSystem: false,
      sortOrder: 1,
      parent: { id: 4, name: "东方香料", domain: "spice", isActive: true },
    });
    mockedPrisma.ingredient.findUnique.mockResolvedValue({ pricePerJin: 30 });
    mockedPrisma.seasoningProduct.findFirst.mockResolvedValue({ code: "SP-0008" });
    mockedPrisma.seasoningProduct.create.mockResolvedValue({
      id: 100,
      code: "SP-0009",
      name: "八角粉•500g",
      productType: "芳香类",
      productTypeId: 41,
      sourceIngredientId: 8,
      yieldRate: 95,
      packageSpec: 500,
      unitPrice: 31.58,
      processingFeePerJin: null,
      grossMarginRate: 0,
      storage: "常温",
      sourceIngredient: { id: 8, name: "干八角", pricePerJin: 30 },
    });

    const res = await POST(
      createRequest({
        name: "八角粉•500g",
        sourceIngredientId: 8,
        typeL2Id: 41,
        packageSpec: 500,
        yieldRate: 95,
      })
    );

    expect(res.status).toBe(201);
    // 来源查询放宽到调味品/香料两域
    expect(mockedPrisma.ingredient.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          kind: { in: ["seasoning", "spice"] },
        }),
      })
    );
    expect(mockedPrisma.seasoningProduct.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          productType: "芳香类",
          productTypeId: 41,
          sourceIngredientId: 8,
        }),
      })
    );
  });

  it("小数克规格（如 1.5g）可正常转化并写库", async () => {
    mockedPrisma.ingredient.findFirst.mockResolvedValue(transformSource);
    mockedPrisma.ingredient.findUnique.mockResolvedValue({ pricePerJin: 40.74 });
    mockedPrisma.seasoningProduct.findFirst.mockResolvedValue({ code: "SP-0008" });
    mockedPrisma.seasoningProduct.create.mockResolvedValue({
      id: 101,
      code: "SP-0009",
      name: "黑胡椒碎·1.5g",
      productType: "酱汁类",
      productTypeId: 11,
      sourceIngredientId: 7,
      yieldRate: 100,
      packageSpec: 1.5,
      unitPrice: 40.74,
      processingFeePerJin: null,
      grossMarginRate: 0,
      storage: "常温",
      sourceIngredient: { ...transformSource, pricePerJin: 40.74 },
    });

    const res = await POST(
      createRequest({
        name: "黑胡椒碎·1.5g",
        sourceIngredientId: 7,
        typeL2Id: 11,
        packageSpec: 1.5,
        yieldRate: 100,
      })
    );
    const json = await res.json();

    expect(res.status).toBe(201);
    expect(json.data.packageSpec).toBe(1.5);
    // 标准规格价 = 出库价 40.74 × 1.5g ÷ 500 = 0.12
    expect(json.data.standardPackagePrice).toBe(0.12);
    expect(mockedPrisma.seasoningProduct.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ packageSpec: 1.5 }),
      })
    );
  });

  it("规格超过两位小数时 400", async () => {
    mockedPrisma.ingredient.findFirst.mockResolvedValue(transformSource);
    const res = await POST(
      createRequest({ ...transformPayload, packageSpec: 1.555 })
    );
    const json = await res.json();

    expect(res.status).toBe(400);
    expect(json.error).toContain("规格最多保留两位小数");
    expect(mockedPrisma.seasoningProduct.create).not.toHaveBeenCalled();
  });

  it("规格为 0 时 400", async () => {
    mockedPrisma.ingredient.findFirst.mockResolvedValue(transformSource);
    const res = await POST(
      createRequest({ ...transformPayload, packageSpec: 0 })
    );

    expect(res.status).toBe(400);
    expect(mockedPrisma.seasoningProduct.create).not.toHaveBeenCalled();
  });

  it("来源一级分类已停用时 400，不再产生新产物", async () => {
    mockedPrisma.ingredient.findFirst.mockResolvedValue(transformSource);
    mockedPrisma.ingredientTypeL1.findUnique.mockResolvedValue({
      ...seasoningL1,
      isActive: false,
    });

    const res = await POST(createRequest(transformPayload));
    const json = await res.json();

    expect(res.status).toBe(400);
    expect(json.error).toContain("已停用");
    expect(mockedPrisma.seasoningProduct.create).not.toHaveBeenCalled();
  });

  it("来源香料未设置一级分类时 400，文案按香料域", async () => {
    mockedPrisma.ingredient.findFirst.mockResolvedValue({
      id: 8,
      name: "干八角",
      kind: "spice",
      seasoningType: null,
      ingredientTypeL1Id: null,
    });

    const res = await POST(createRequest(transformPayload));
    const json = await res.json();

    expect(res.status).toBe(400);
    expect(json.error).toContain("来源香料未设置一级分类");
    expect(mockedPrisma.seasoningProduct.create).not.toHaveBeenCalled();
  });
});
