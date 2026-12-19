import { NextRequest } from "next/server";

import { prisma } from "@/lib/server/prisma";
import { logOperation } from "@/lib/server/api-auth";
import { GET, POST } from "../route";

jest.mock("@/lib/server/prisma", () => ({
  prisma: {
    ingredient: {
      findMany: jest.fn(),
      count: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
    },
    ingredientCategoryL2: {
      findUnique: jest.fn(),
    },
    ingredientTypeL1: {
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
  ingredient: {
    findMany: jest.Mock;
    count: jest.Mock;
    findFirst: jest.Mock;
    create: jest.Mock;
  };
  ingredientCategoryL2: { findUnique: jest.Mock };
  ingredientTypeL1: { findUnique: jest.Mock };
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
  typeL1Id: 4,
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
    mockedPrisma.ingredientTypeL1.findUnique.mockResolvedValue({
      id: 4,
      domain: "spice",
      name: "东方香料",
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
    const body = await res.json();
    expect(body.data.guardrail).toMatchObject({ level: "green", ok: true });
    expect(mockedPrisma.ingredient.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          code: expect.stringMatching(/^SPI-/),
          kind: "spice",
          l2Code: null,
          l3Code: null,
          seasoningType: "东方香料",
          ingredientTypeL1Id: 4,
        }),
      })
    );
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
    mockedPrisma.ingredientTypeL1.findUnique.mockResolvedValue(null);
    const res = await POST(
      createRequest({ ...spiceBody, typeL1Id: 999 })
    );
    expect(res.status).toBe(400);
    expect(mockedPrisma.ingredient.create).not.toHaveBeenCalled();
  });

  it("香料类型跨域（调味品域）时拒绝建档", async () => {
    mockedPrisma.ingredientTypeL1.findUnique.mockResolvedValue({
      id: 1,
      domain: "seasoning",
      name: "单品调料",
      isActive: true,
    });
    const res = await POST(createRequest({ ...spiceBody, typeL1Id: 1 }));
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

  it("重名建档保持既有 400 错误码", async () => {
    mockedPrisma.ingredient.findMany.mockResolvedValue([{ id: 1, name: "干八角" }]);

    const res = await POST(createRequest(spiceBody));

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
    expect(mockedPrisma.ingredient.create).not.toHaveBeenCalled();
  });

  it("人工建档校验失败返回与 Agent 同源的红灯 issues", async () => {
    const res = await POST(createRequest({}));

    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.guardrail.level).toBe("red");
    expect(body.issues).toEqual(
      expect.arrayContaining([expect.objectContaining({ path: "name" })])
    );
  });
});

describe("GET /api/ingredients（两级分类筛选）", () => {
  it("调味品按一级分类过滤", async () => {
    mockedPrisma.ingredient.findMany.mockResolvedValue([]);
    mockedPrisma.ingredient.count.mockResolvedValue(0);

    const req = new NextRequest(
      "http://localhost/api/ingredients?kind=seasoning&typeL1Id=1&page=1&pageSize=20"
    );
    const res = await GET(req);
    expect(res.status).toBe(200);
    expect(mockedPrisma.ingredient.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          AND: expect.arrayContaining([
            { ingredientTypeL1Id: 1 },
            { kind: "seasoning" },
          ]),
        }),
      })
    );
  });
});
