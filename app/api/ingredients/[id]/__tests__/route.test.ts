import { NextRequest } from "next/server";

import { prisma } from "@/lib/server/prisma";
import { logOperation } from "@/lib/server/api-auth";
import { PUT } from "../route";

jest.mock("@/lib/server/prisma", () => ({
  prisma: {
    ingredient: {
      findFirst: jest.fn(),
    },
    ingredientCategoryL2: {
      findUnique: jest.fn(),
    },
    ingredientCategoryL3: {
      findUnique: jest.fn(),
    },
    ingredientTypeDict: {
      findUnique: jest.fn(),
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
  ingredient: { findFirst: jest.Mock };
  ingredientCategoryL2: { findUnique: jest.Mock };
  ingredientCategoryL3: { findUnique: jest.Mock };
  ingredientTypeDict: { findUnique: jest.Mock };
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
};

const updated = { ...existing, l2Code: "VEG-ROOT" };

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
    mockedPrisma.ingredientTypeDict.findUnique.mockReset();
    mockedPrisma.ingredient.findFirst.mockResolvedValue(existing);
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

  // 回归：update schema 不得注入 kind 默认值，否则调味品会被当成食材而要求二级分类
  it("调味品只更新出成率时不要求二级分类", async () => {
    mockedPrisma.ingredient.findFirst.mockResolvedValue({
      ...existing,
      kind: "seasoning",
      seasoningType: "single",
      l2Code: null,
    });
    const res = await PUT(createRequest({ yieldRate: 80 }), params());
    expect(res.status).toBe(200);
    expect(mockedIngredientUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ yieldRate: 80, kind: "seasoning", l2Code: null }),
      })
    );
  });

  // D7：调味品/香料归类走类型字典，分类恒为 null——传分类也被强制清空
  it("调味品传分类被强制置 null", async () => {
    mockedPrisma.ingredient.findFirst.mockResolvedValue({
      ...existing,
      kind: "seasoning",
      seasoningType: "单品调料",
      l2Code: null,
    });
    const res = await PUT(createRequest({ l2Code: "SEA-SPC" }), params());
    expect(res.status).toBe(200);
    expect(mockedPrisma.ingredientCategoryL2.findUnique).not.toHaveBeenCalled();
    expect(mockedIngredientUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ l2Code: null, l3Code: null, kind: "seasoning" }),
      })
    );
  });

  it("香料只更新出成率时不要求二级分类且保留类型", async () => {
    mockedPrisma.ingredient.findFirst.mockResolvedValue({
      ...existing,
      kind: "spice",
      seasoningType: "东方香料",
      l2Code: null,
    });
    const res = await PUT(createRequest({ yieldRate: 90 }), params());
    expect(res.status).toBe(200);
    expect(mockedIngredientUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          yieldRate: 90,
          kind: "spice",
          l2Code: null,
          seasoningType: "东方香料",
        }),
      })
    );
  });

  it("香料改类型命中字典时同事务级联产物类型", async () => {
    mockedPrisma.ingredient.findFirst.mockResolvedValue({
      ...existing,
      kind: "spice",
      seasoningType: "东方香料",
      l2Code: null,
    });
    mockedPrisma.ingredientTypeDict.findUnique.mockResolvedValue({
      domain: "spice",
    });
    const res = await PUT(createRequest({ seasoningType: "西方香料" }), params());
    expect(res.status).toBe(200);
    expect(mockedProductUpdateMany).toHaveBeenCalledWith({
      where: { sourceIngredientId: 1, deletedAt: null },
      data: { productType: "西方香料" },
    });
    expect(mockedLogOperation).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        description: expect.stringContaining("级联更新 2 个调料产物类型"),
      })
    );
  });

  it("香料改类型传调味品域类型时拒绝更新", async () => {
    mockedPrisma.ingredient.findFirst.mockResolvedValue({
      ...existing,
      kind: "spice",
      seasoningType: "东方香料",
      l2Code: null,
    });
    mockedPrisma.ingredientTypeDict.findUnique.mockResolvedValue({
      domain: "seasoning",
    });
    const res = await PUT(createRequest({ seasoningType: "单品调料" }), params());
    expect(res.status).toBe(400);
    expect(mockedPrisma.$transaction).not.toHaveBeenCalled();
  });

  it("kind 从调味品切到香料时旧类型不得按保持现值放行", async () => {
    mockedPrisma.ingredient.findFirst.mockResolvedValue({
      ...existing,
      kind: "seasoning",
      seasoningType: "单品调料",
      l2Code: null,
    });
    // 新域（spice）字典里查不到「单品调料」
    mockedPrisma.ingredientTypeDict.findUnique.mockResolvedValue({
      domain: "seasoning",
    });
    const res = await PUT(createRequest({ kind: "spice" }), params());
    expect(res.status).toBe(400);
    expect(mockedPrisma.$transaction).not.toHaveBeenCalled();
  });
});
