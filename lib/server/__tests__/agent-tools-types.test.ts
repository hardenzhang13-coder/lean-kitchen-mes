import { prisma } from "@/lib/server/prisma";
import { listIngredientTypeTree } from "@/lib/server/ingredient-type-utils";
import { listIngredientTypes } from "../agent-tools/types";

jest.mock("@/lib/server/prisma", () => ({
  prisma: {
    ingredient: { groupBy: jest.fn() },
  },
}));

jest.mock("@/lib/server/ingredient-type-utils", () => ({
  listIngredientTypeTree: jest.fn(),
}));

const mockedPrisma = prisma as unknown as {
  ingredient: { groupBy: jest.Mock };
};
const mockedListTree = listIngredientTypeTree as jest.Mock;

beforeEach(() => {
  jest.clearAllMocks();
  mockedListTree.mockResolvedValue([
    {
      id: 1,
      code: "SEA-01",
      name: "单品调料",
      description: "单一调味原料",
      domain: "seasoning",
      isActive: true,
      sortOrder: 1,
      children: [
        {
          id: 11,
          code: "SEA-01-001",
          name: "未细分",
          description: null,
          parentId: 1,
          isActive: true,
          isSystem: true,
          sortOrder: 10,
        },
      ],
    },
  ]);
  mockedPrisma.ingredient.groupBy.mockResolvedValue([
    { ingredientTypeL1Id: 1, _count: { _all: 6 } },
    { ingredientTypeL1Id: null, _count: { _all: 2 } },
  ]);
});

describe("listIngredientTypes", () => {
  it("返回一级、二级类型与一级分类原料数量", async () => {
    const entries = await listIngredientTypes("seasoning");

    expect(mockedListTree).toHaveBeenCalledWith("seasoning", false);
    expect(entries).toEqual([
      expect.objectContaining({
        id: 1,
        code: "SEA-01",
        level: 1,
        fullPath: "单品调料",
        ingredientCount: 6,
      }),
      expect.objectContaining({
        id: 11,
        code: "SEA-01-001",
        level: 2,
        parentId: 1,
        parentName: "单品调料",
        fullPath: "单品调料 / 未细分",
        isSystem: true,
        ingredientCount: 0,
      }),
    ]);
  });
});
