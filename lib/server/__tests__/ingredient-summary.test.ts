import { prisma } from "@/lib/server/prisma";
import { getIngredientSummaryCounts } from "../ingredient-summary";

jest.mock("@/lib/server/prisma", () => ({
  prisma: {
    portionProfile: { findFirst: jest.fn() },
    ingredientTypeDict: { findMany: jest.fn() },
    seasoningProduct: { findMany: jest.fn() },
    ingredient: { count: jest.fn() },
    netIngredient: { count: jest.fn() },
    dish: { count: jest.fn() },
  },
}));

const mockedPrisma = prisma as unknown as {
  portionProfile: { findFirst: jest.Mock };
  ingredientTypeDict: { findMany: jest.Mock };
  seasoningProduct: { findMany: jest.Mock };
  ingredient: { count: jest.Mock };
  netIngredient: { count: jest.Mock };
  dish: { count: jest.Mock };
};

beforeEach(() => {
  jest.clearAllMocks();
  mockedPrisma.portionProfile.findFirst.mockResolvedValue({ portion: "单人份" });
  mockedPrisma.ingredientTypeDict.findMany.mockResolvedValue([
    { domain: "seasoning", name: "单品调料" },
    { domain: "seasoning", name: "复合调料" },
    { domain: "seasoning", name: "成品酱料" },
    { domain: "spice", name: "东方香料" },
    { domain: "spice", name: "西方香料" },
  ]);
  // ingredient.count 按调用顺序：food / seasoning / spice
  mockedPrisma.ingredient.count
    .mockResolvedValueOnce(40)
    .mockResolvedValueOnce(12)
    .mockResolvedValueOnce(5);
  mockedPrisma.netIngredient.count.mockResolvedValue(60);
  mockedPrisma.dish.count.mockResolvedValue(30);
});

describe("getIngredientSummaryCounts（动态类型口径）", () => {
  it("产物按来源 kind 归域、按字典顺序计数，香料独立成组", async () => {
    mockedPrisma.seasoningProduct.findMany.mockResolvedValue([
      { productType: "单品调料", sourceIngredient: { kind: "seasoning" } },
      { productType: "单品调料", sourceIngredient: { kind: "seasoning" } },
      { productType: "成品酱料", sourceIngredient: { kind: "seasoning" } },
      { productType: "东方香料", sourceIngredient: { kind: "spice" } },
    ]);

    const counts = await getIngredientSummaryCounts();

    expect(counts.raw).toBe(40);
    expect(counts.seasoningBase).toBe(12);
    expect(counts.spiceBase).toBe(5);
    expect(counts.seasoningTypes).toEqual([
      { type: "单品调料", count: 2 },
      { type: "复合调料", count: 0 },
      { type: "成品酱料", count: 1 },
    ]);
    expect(counts.spiceTypes).toEqual([
      { type: "东方香料", count: 1 },
      { type: "西方香料", count: 0 },
    ]);
  });

  it("无来源的存量产物行兜底归调味品域", async () => {
    mockedPrisma.seasoningProduct.findMany.mockResolvedValue([
      { productType: "复合调料", sourceIngredient: null },
    ]);

    const counts = await getIngredientSummaryCounts();

    expect(counts.seasoningTypes).toEqual([
      { type: "单品调料", count: 0 },
      { type: "复合调料", count: 1 },
      { type: "成品酱料", count: 0 },
    ]);
    expect(counts.spiceTypes.every((t) => t.count === 0)).toBe(true);
  });

  it("字典外的存量类型（改名前快照）按名称附后，不丢失计数", async () => {
    mockedPrisma.seasoningProduct.findMany.mockResolvedValue([
      { productType: "旧类型", sourceIngredient: { kind: "seasoning" } },
    ]);

    const counts = await getIngredientSummaryCounts();

    expect(counts.seasoningTypes[counts.seasoningTypes.length - 1]).toEqual({
      type: "旧类型",
      count: 1,
    });
  });
});
