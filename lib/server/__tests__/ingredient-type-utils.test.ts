import { prisma } from "@/lib/server/prisma";
import { validateTypeForCreate, validateTypeForUpdate } from "../ingredient-type-utils";

jest.mock("@/lib/server/prisma", () => ({
  prisma: {
    ingredientTypeDict: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
    },
  },
}));

const mockedPrisma = prisma as unknown as {
  ingredientTypeDict: { findUnique: jest.Mock; findMany: jest.Mock };
};

beforeEach(() => {
  jest.clearAllMocks();
});

describe("validateTypeForCreate", () => {
  it("命中该域启用行时通过", async () => {
    mockedPrisma.ingredientTypeDict.findUnique.mockResolvedValue({
      domain: "seasoning",
      isActive: true,
    });
    expect(await validateTypeForCreate("seasoning", "单品调料")).toBeNull();
  });

  it("命中停用行时拒绝并提示启用", async () => {
    mockedPrisma.ingredientTypeDict.findUnique.mockResolvedValue({
      domain: "seasoning",
      isActive: false,
    });
    const err = await validateTypeForCreate("seasoning", "单品调料");
    expect(err).toContain("已停用");
  });

  it("不存在时拒绝并提示维护", async () => {
    mockedPrisma.ingredientTypeDict.findUnique.mockResolvedValue(null);
    const err = await validateTypeForCreate("spice", "龙涎香");
    expect(err).toContain("不存在");
  });

  it("跨域同名（域不匹配）按不存在拒绝", async () => {
    mockedPrisma.ingredientTypeDict.findUnique.mockResolvedValue({
      domain: "spice",
      isActive: true,
    });
    const err = await validateTypeForCreate("seasoning", "东方香料");
    expect(err).toContain("不存在");
  });
});

describe("validateTypeForUpdate", () => {
  it("保持现值直接通过（含存量停用/已删除值）", async () => {
    expect(await validateTypeForUpdate("seasoning", "旧类型", "旧类型")).toBeNull();
    expect(mockedPrisma.ingredientTypeDict.findUnique).not.toHaveBeenCalled();
  });

  it("改为该域已存在行（含停用行）通过", async () => {
    mockedPrisma.ingredientTypeDict.findUnique.mockResolvedValue({
      domain: "seasoning",
      isActive: false,
    });
    expect(await validateTypeForUpdate("seasoning", "复合调料", "单品调料")).toBeNull();
  });

  it("改为不存在或跨域值拒绝", async () => {
    mockedPrisma.ingredientTypeDict.findUnique.mockResolvedValue(null);
    expect(await validateTypeForUpdate("spice", "不存在", "东方香料")).toContain("不存在");

    mockedPrisma.ingredientTypeDict.findUnique.mockResolvedValue({ domain: "seasoning" });
    expect(await validateTypeForUpdate("spice", "单品调料", "东方香料")).toContain("不存在");
  });
});
