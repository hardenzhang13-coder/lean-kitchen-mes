import { NextRequest } from "next/server";

import { prisma } from "@/lib/server/prisma";
import { logOperation } from "@/lib/server/api-auth";
import { PUT } from "../route";

jest.mock("@/lib/server/prisma", () => ({
  prisma: {
    ingredient: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
      findUnique: jest.fn(),
    },
    ingredientCategoryL2: {
      findUnique: jest.fn(),
    },
    ingredientCategoryL3: {
      findUnique: jest.fn(),
    },
    ingredientTypeL1: {
      findUnique: jest.fn(),
    },
    seasoningProduct: {
      count: jest.fn(),
    },
    unit: {
      findMany: jest.fn(),
    },
    $transaction: jest.fn(),
  },
}));

jest.mock("@/lib/server/api-auth", () => ({
  logOperation: jest.fn(),
}));

const mockedPrisma = prisma as unknown as {
  ingredient: { findMany: jest.Mock; findFirst: jest.Mock; findUnique: jest.Mock };
  ingredientCategoryL2: { findUnique: jest.Mock };
  ingredientCategoryL3: { findUnique: jest.Mock };
  ingredientTypeL1: { findUnique: jest.Mock };
  seasoningProduct: { count: jest.Mock };
  unit: { findMany: jest.Mock };
  $transaction: jest.Mock;
};
const mockedLogOperation = logOperation as jest.Mock;
const mockedIngredientUpdate = jest.fn();
const mockedNetUpdateMany = jest.fn();
const mockedProductUpdateMany = jest.fn();

const existing = {
  id: 1,
  code: "ING-0001",
  name: "带皮五花肉",
  alias: null,
  kind: "food",
  l2Code: "MEA-POR",
  l3Code: null,
  purchaseUnit: "斤",
  stockUnit: "斤",
  unitsPerPurchase: 1,
  purchaseSpec: "散称",
  latestRefPrice: 18.5,
  defaultSupplierId: null,
  season: "四季",
  storage: "常温",
  seasoningType: null,
  ingredientTypeL1Id: null,
};

const updated = { ...existing, l2Code: "VEG-ROOT" };

const seasoningTypeL1 = {
  id: 1,
  domain: "seasoning",
  name: "单品调料",
  isActive: true,
};

const spiceTypeL1 = {
  id: 4,
  domain: "spice",
  name: "东方香料",
  isActive: true,
};

const westSpiceTypeL1 = {
  ...spiceTypeL1,
  id: 5,
  name: "西方香料",
};

function createRequest(body: unknown) {
  return new NextRequest("http://localhost/api/ingredients/1", {
    method: "PUT",
    body: JSON.stringify(body),
  });
}

function params(id = "1") {
  return { params: Promise.resolve({ id }) };
}

describe("PUT /api/ingredients/[id]", () => {
  beforeEach(() => {
    mockedPrisma.ingredient.findFirst.mockReset();
    mockedPrisma.ingredient.findMany.mockReset().mockResolvedValue([]);
    mockedPrisma.ingredientCategoryL2.findUnique.mockReset();
    mockedPrisma.ingredientCategoryL3.findUnique.mockReset();
    mockedPrisma.unit.findMany.mockReset().mockResolvedValue([]);
    mockedPrisma.$transaction.mockReset().mockImplementation(async (callback) =>
      callback({
        ingredient: { update: mockedIngredientUpdate },
        netIngredient: { updateMany: mockedNetUpdateMany },
        seasoningProduct: { updateMany: mockedProductUpdateMany },
      })
    );
    mockedIngredientUpdate.mockReset().mockResolvedValue(updated);
    mockedNetUpdateMany.mockReset().mockResolvedValue({ count: 3 });
    mockedProductUpdateMany.mockReset().mockResolvedValue({ count: 2 });
    mockedLogOperation.mockReset();
    mockedPrisma.ingredientTypeL1.findUnique.mockReset();
    mockedPrisma.seasoningProduct.count.mockReset().mockResolvedValue(0);
    mockedPrisma.ingredient.findFirst.mockResolvedValue(existing);
    mockedPrisma.ingredient.findUnique.mockResolvedValue(updated);
    mockedPrisma.ingredientCategoryL2.findUnique.mockResolvedValue({
      domain: "food",
    });
    mockedPrisma.ingredientCategoryL3.findUnique.mockResolvedValue({
      parentCode: "VEG-ROOT",
      domain: "food",
    });
  });

  it("分类变化时同事务级联更新净料分类并清空净料三级", async () => {
    const res = await PUT(createRequest({ l2Code: "VEG-ROOT" }), params());
    expect(res.status).toBe(200);
    expect(mockedIngredientUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 1 },
        data: expect.objectContaining({ l2Code: "VEG-ROOT", l3Code: null }),
      })
    );
    expect(mockedNetUpdateMany).toHaveBeenCalledWith({
      where: { sourceIngredientId: 1, deletedAt: null },
      data: { l2Code: "VEG-ROOT", l3Code: null },
    });
    expect(mockedLogOperation).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        description: expect.stringContaining("级联更新 3 个净料分类"),
      })
    );
  });

  it("二级分类不存在时拒绝更新", async () => {
    mockedPrisma.ingredientCategoryL2.findUnique.mockResolvedValue(null);
    const res = await PUT(createRequest({ l2Code: "BAD" }), params());
    expect(res.status).toBe(400);
    expect(mockedPrisma.$transaction).not.toHaveBeenCalled();
  });

  it("重名更新保持既有 400 错误码", async () => {
    mockedPrisma.ingredient.findMany.mockResolvedValue([{ id: 2, name: "带皮五花肉" }]);

    const res = await PUT(createRequest({ name: "带皮五花肉" }), params());

    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body).toMatchObject({
      success: false,
      error: "食材名称已存在",
      code: "DUPLICATE_NAME",
      guardrail: {
        level: "red",
        ok: false,
        issues: [expect.objectContaining({ path: "name" })],
      },
    });
    expect(mockedPrisma.$transaction).not.toHaveBeenCalled();
  });

  it("三级分类合法时随二级一并写入", async () => {
    const res = await PUT(
      createRequest({ l2Code: "VEG-ROOT", l3Code: "VEG-ROOT-TAT" }),
      params()
    );
    expect(res.status).toBe(200);
    expect(mockedIngredientUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          l2Code: "VEG-ROOT",
          l3Code: "VEG-ROOT-TAT",
        }),
      })
    );
  });

  it("三级分类不属于所选二级时拒绝更新", async () => {
    mockedPrisma.ingredientCategoryL3.findUnique.mockResolvedValue({
      parentCode: "VEG-LEF",
      domain: "food",
    });
    const res = await PUT(
      createRequest({ l2Code: "VEG-ROOT", l3Code: "VEG-LEF-SHQ" }),
      params()
    );
    expect(res.status).toBe(400);
    expect(mockedPrisma.$transaction).not.toHaveBeenCalled();
  });

  it("食材挂调味品域分类时拒绝更新", async () => {
    mockedPrisma.ingredientCategoryL2.findUnique.mockResolvedValue({
      domain: "seasoning",
    });
    const res = await PUT(createRequest({ l2Code: "SEA-SPC" }), params());
    expect(res.status).toBe(400);
    expect(mockedPrisma.$transaction).not.toHaveBeenCalled();
  });

  it("调味品更新出成率时保持已有正式一级分类", async () => {
    mockedPrisma.ingredient.findFirst.mockResolvedValue({
      ...existing,
      kind: "seasoning",
      seasoningType: "单品调料",
      ingredientTypeL1Id: 1,
      l2Code: null,
    });
    mockedPrisma.ingredientTypeL1.findUnique.mockResolvedValue(seasoningTypeL1);
    const res = await PUT(createRequest({ yieldRate: 80 }), params());
    expect(res.status).toBe(200);
    expect(mockedIngredientUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          yieldRate: 80,
          kind: "seasoning",
          l2Code: null,
          seasoningType: "单品调料",
          ingredientTypeL1Id: 1,
        }),
      })
    );
  });

  // 调味品/香料原材料只挂一级分类，食材分类恒为 null。
  it("调味品传分类被强制置 null", async () => {
    mockedPrisma.ingredient.findFirst.mockResolvedValue({
      ...existing,
      kind: "seasoning",
      seasoningType: "单品调料",
      ingredientTypeL1Id: 1,
      l2Code: null,
    });
    mockedPrisma.ingredientTypeL1.findUnique.mockResolvedValue(seasoningTypeL1);
    const res = await PUT(createRequest({ l2Code: "SEA-SPC" }), params());
    expect(res.status).toBe(200);
    expect(mockedPrisma.ingredientCategoryL2.findUnique).not.toHaveBeenCalled();
    expect(mockedIngredientUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ l2Code: null, l3Code: null, kind: "seasoning" }),
      })
    );
  });

  it("香料只更新出成率时保留已有正式一级分类", async () => {
    mockedPrisma.ingredient.findFirst.mockResolvedValue({
      ...existing,
      kind: "spice",
      seasoningType: "东方香料",
      ingredientTypeL1Id: 4,
      l2Code: null,
    });
    mockedPrisma.ingredientTypeL1.findUnique.mockResolvedValue(spiceTypeL1);
    const res = await PUT(createRequest({ yieldRate: 90 }), params());
    expect(res.status).toBe(200);
    expect(mockedIngredientUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          yieldRate: 90,
          kind: "spice",
          l2Code: null,
          seasoningType: "东方香料",
          ingredientTypeL1Id: 4,
        }),
      })
    );
  });

  it("有转化产物时禁止直接更换一级分类", async () => {
    mockedPrisma.ingredient.findFirst.mockResolvedValue({
      ...existing,
      kind: "spice",
      seasoningType: "东方香料",
      ingredientTypeL1Id: 4,
      l2Code: null,
    });
    mockedPrisma.ingredientTypeL1.findUnique.mockResolvedValue(westSpiceTypeL1);
    mockedPrisma.seasoningProduct.count.mockResolvedValue(2);
    const res = await PUT(createRequest({ typeL1Id: 5 }), params());
    expect(res.status).toBe(400);
    expect(mockedPrisma.$transaction).not.toHaveBeenCalled();
  });

  it("香料改到调味品域一级分类时拒绝更新", async () => {
    mockedPrisma.ingredient.findFirst.mockResolvedValue({
      ...existing,
      kind: "spice",
      seasoningType: "东方香料",
      ingredientTypeL1Id: 4,
      l2Code: null,
    });
    mockedPrisma.ingredientTypeL1.findUnique.mockResolvedValue(seasoningTypeL1);
    const res = await PUT(createRequest({ typeL1Id: 1 }), params());
    expect(res.status).toBe(400);
    expect(mockedPrisma.$transaction).not.toHaveBeenCalled();
  });

  it("kind 从调味品切到香料时旧一级分类不得按保持现值放行", async () => {
    mockedPrisma.ingredient.findFirst.mockResolvedValue({
      ...existing,
      kind: "seasoning",
      seasoningType: "单品调料",
      ingredientTypeL1Id: 1,
      l2Code: null,
    });
    mockedPrisma.ingredientTypeL1.findUnique.mockResolvedValue(seasoningTypeL1);
    const res = await PUT(createRequest({ kind: "spice" }), params());
    expect(res.status).toBe(400);
    expect(mockedPrisma.$transaction).not.toHaveBeenCalled();
  });
});
