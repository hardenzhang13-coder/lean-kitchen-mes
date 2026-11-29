import { NextRequest } from "next/server";

import { prisma } from "@/lib/server/prisma";
import { logOperation } from "@/lib/server/api-auth";
import { POST } from "../route";

jest.mock("@/lib/server/prisma", () => ({
  prisma: {
    ingredient: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
    },
    ingredientCategoryL2: {
      findUnique: jest.fn(),
    },
    ingredientTypeDict: {
      findUnique: jest.fn(),
    },
    unit: {
      findMany: jest.fn(),
    },
  },
}));

jest.mock("@/lib/server/api-auth", () => ({
  logOperation: jest.fn(),
}));

const mockedPrisma = prisma as unknown as {
  ingredient: { findMany: jest.Mock; findFirst: jest.Mock; create: jest.Mock };
  ingredientCategoryL2: { findUnique: jest.Mock };
  ingredientTypeDict: { findUnique: jest.Mock };
  unit: { findMany: jest.Mock };
};
const mockedLogOperation = logOperation as jest.Mock;

function createRequest(body: unknown) {
  return new NextRequest("http://localhost/api/ingredients", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

const spiceBody = {
  name: "干八角",
  alias: "广西八角",
  kind: "spice",
  seasoningType: "东方香料",
  purchaseSpec: "500g/袋",
  purchaseUnit: "袋",
  stockUnit: "斤",
};

describe("POST /api/ingredients（香料建档）", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockedPrisma.ingredient.findMany.mockResolvedValue([]);
    mockedPrisma.ingredient.findFirst.mockResolvedValue(null);
    mockedPrisma.ingredient.create.mockImplementation(async ({ data }) => ({
      id: 9,
      ...data,
    }));
    mockedPrisma.ingredientTypeDict.findUnique.mockResolvedValue({
      domain: "spice",
      isActive: true,
    });
    mockedPrisma.unit.findMany.mockResolvedValue([]);
    mockedLogOperation.mockResolvedValue(undefined);
  });

  it("香料建档使用 SPI 前缀且分类恒为 null", async () => {
    const res = await POST(
      createRequest({ ...spiceBody, l2Code: "SEA-SPC", l3Code: "X" })
    );
    expect(res.status).toBe(201);
    expect(mockedPrisma.ingredient.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        code: expect.stringMatching(/^SPI-/),
        kind: "spice",
        l2Code: null,
        l3Code: null,
        seasoningType: "东方香料",
      }),
    });
    // 非食材不做出入库分类校验
    expect(mockedPrisma.ingredientCategoryL2.findUnique).not.toHaveBeenCalled();
    expect(mockedLogOperation).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        description: expect.stringContaining("创建香料"),
      })
    );
  });

  it("香料类型不在字典时拒绝建档", async () => {
    mockedPrisma.ingredientTypeDict.findUnique.mockResolvedValue(null);
    const res = await POST(
      createRequest({ ...spiceBody, seasoningType: "不存在的类型" })
    );
    expect(res.status).toBe(400);
    expect(mockedPrisma.ingredient.create).not.toHaveBeenCalled();
  });

  it("香料类型跨域（调味品域）时拒绝建档", async () => {
    mockedPrisma.ingredientTypeDict.findUnique.mockResolvedValue({
      domain: "seasoning",
      isActive: true,
    });
    const res = await POST(createRequest({ ...spiceBody, seasoningType: "单品调料" }));
    expect(res.status).toBe(400);
    expect(mockedPrisma.ingredient.create).not.toHaveBeenCalled();
  });

  it("食材建档仍走 ING 前缀且必须带二级分类", async () => {
    const res = await POST(
      createRequest({ name: "带皮五花肉", kind: "food" })
    );
    expect(res.status).toBe(400);
    expect(mockedPrisma.ingredient.create).not.toHaveBeenCalled();
  });
});
