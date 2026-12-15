import { prisma } from "@/lib/server/prisma";
import { listIngredientCategories } from "../agent-tools/categories";

jest.mock("@/lib/server/prisma", () => ({
  prisma: {
    ingredientCategoryL1: { findMany: jest.fn() },
    ingredientCategoryL2: { findMany: jest.fn() },
    ingredientCategoryL3: { findMany: jest.fn() },
    ingredient: { groupBy: jest.fn() },
  },
}));

const mockedPrisma = prisma as unknown as {
  ingredientCategoryL1: { findMany: jest.Mock };
  ingredientCategoryL2: { findMany: jest.Mock };
  ingredientCategoryL3: { findMany: jest.Mock };
  ingredient: { groupBy: jest.Mock };
};

beforeEach(() => {
  jest.clearAllMocks();
  mockedPrisma.ingredientCategoryL1.findMany.mockResolvedValue([
    { code: "VEG", name: "蔬菜", description: "新鲜蔬菜" },
  ]);
  mockedPrisma.ingredientCategoryL2.findMany.mockResolvedValue([
    {
      code: "VEG-LEF",
      name: "叶菜",
      description: "叶子类蔬菜",
      parentCode: "VEG",
    },
    {
      code: "VEG-ROT",
      name: "根茎菜",
      description: null,
      parentCode: "VEG",
    },
  ]);
  mockedPrisma.ingredientCategoryL3.findMany.mockResolvedValue([
    {
      code: "VEG-LEF-CAI",
      name: "青菜",
      description: null,
      parentCode: "VEG-LEF",
    },
  ]);
  mockedPrisma.ingredient.groupBy.mockResolvedValue([
    { l2Code: "VEG-LEF", _count: { _all: 12 } },
    { l2Code: null, _count: { _all: 3 } },
  ]);
});

describe("listIngredientCategories", () => {
  it("返回一级、二级、三级分类的扁平清单", async () => {
    const entries = await listIngredientCategories();

    expect(entries.map((e) => e.code)).toEqual([
      "VEG",
      "VEG-LEF",
      "VEG-ROT",
      "VEG-LEF-CAI",
    ]);
    expect(entries.map((e) => e.level)).toEqual([1, 2, 2, 3]);
  });

  it("二级分类带父级名称与完整路径", async () => {
    const entries = await listIngredientCategories();
    const leaf = entries.find((e) => e.code === "VEG-LEF");

    expect(leaf?.parentCode).toBe("VEG");
    expect(leaf?.parentName).toBe("蔬菜");
    expect(leaf?.fullPath).toBe("蔬菜 / 叶菜");
  });

  it("三级分类的完整路径包含三级", async () => {
    const entries = await listIngredientCategories();
    const third = entries.find((e) => e.code === "VEG-LEF-CAI");

    expect(third?.fullPath).toBe("蔬菜 / 叶菜 / 青菜");
    expect(third?.parentName).toBe("叶菜");
  });

  it("带出每个二级分类下已有食材数量", async () => {
    const entries = await listIngredientCategories();
    const leaf = entries.find((e) => e.code === "VEG-LEF");
    const root = entries.find((e) => e.code === "VEG-ROT");

    expect(leaf?.ingredientCount).toBe(12);
    expect(root?.ingredientCount).toBe(0);
  });

  it("只查启用中的食材域分类", async () => {
    await listIngredientCategories();

    expect(mockedPrisma.ingredientCategoryL1.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { domain: "food", isActive: true },
      })
    );
    expect(mockedPrisma.ingredientCategoryL2.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { domain: "food", isActive: true },
      })
    );
    expect(mockedPrisma.ingredient.groupBy).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { deletedAt: null, kind: "food" },
      })
    );
  });

  it("父级缺失时不影响条目产出", async () => {
    mockedPrisma.ingredientCategoryL2.findMany.mockResolvedValue([
      {
        code: "XXX-YYY",
        name: "孤儿分类",
        description: null,
        parentCode: "NOT-EXIST",
      },
    ]);

    const entries = await listIngredientCategories();
    const orphan = entries.find((e) => e.code === "XXX-YYY");

    expect(orphan).toBeDefined();
    expect(orphan?.parentName).toBeNull();
    expect(orphan?.fullPath).toBe("孤儿分类");
  });
});
