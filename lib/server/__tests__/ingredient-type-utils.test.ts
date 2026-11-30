import { prisma } from "@/lib/server/prisma";
import {
  resolveAssignableL1,
  resolveAssignableTypeForL1,
} from "../ingredient-type-utils";

jest.mock("@/lib/server/prisma", () => ({
  prisma: {
    ingredientTypeL1: { findUnique: jest.fn() },
    ingredientTypeL2: { findUnique: jest.fn() },
  },
}));

const mockedPrisma = prisma as unknown as {
  ingredientTypeL1: { findUnique: jest.Mock };
  ingredientTypeL2: { findUnique: jest.Mock };
};

const formalL1 = {
  id: 1,
  domain: "seasoning",
  name: "单品调料",
  isActive: true,
};

const formalType = {
  id: 12,
  parentId: 1,
  name: "盐类",
  description: null,
  isActive: true,
  isSystem: false,
  sortOrder: 1,
  parent: { id: 1, name: "单品调料", domain: "seasoning", isActive: true },
};

beforeEach(() => {
  jest.clearAllMocks();
});

describe("resolveAssignableL1", () => {
  it("同域启用一级分类通过", async () => {
    mockedPrisma.ingredientTypeL1.findUnique.mockResolvedValue(formalL1);
    const result = await resolveAssignableL1("seasoning", 1);
    expect(result.ok).toBe(true);
  });

  it("停用、跨域或不存在时拒绝", async () => {
    mockedPrisma.ingredientTypeL1.findUnique.mockResolvedValue({
      ...formalL1,
      isActive: false,
    });
    expect((await resolveAssignableL1("seasoning", 1)).ok).toBe(false);

    mockedPrisma.ingredientTypeL1.findUnique.mockResolvedValue(formalL1);
    expect((await resolveAssignableL1("spice", 1)).ok).toBe(false);

    mockedPrisma.ingredientTypeL1.findUnique.mockResolvedValue(null);
    expect((await resolveAssignableL1("seasoning", 99)).ok).toBe(false);
  });
});

describe("resolveAssignableTypeForL1", () => {
  it("二级属于来源一级且启用时通过", async () => {
    mockedPrisma.ingredientTypeL2.findUnique.mockResolvedValue(formalType);
    const result = await resolveAssignableTypeForL1("seasoning", 1, 12);
    expect(result.ok).toBe(true);
  });

  it("系统未细分不可由转化主动选择", async () => {
    mockedPrisma.ingredientTypeL2.findUnique.mockResolvedValue({
      ...formalType,
      isSystem: true,
      name: "未细分",
    });
    const result = await resolveAssignableTypeForL1("seasoning", 1, 12);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain("历史数据");
  });

  it("不属于来源一级时拒绝", async () => {
    mockedPrisma.ingredientTypeL2.findUnique.mockResolvedValue(formalType);
    const result = await resolveAssignableTypeForL1("seasoning", 2, 12);
    expect(result.ok).toBe(false);
  });
});
