import { NextRequest } from "next/server";
import { Prisma } from "@prisma/client";

import { prisma } from "@/lib/server/prisma";
import { logOperation } from "@/lib/server/api-auth";
import { GET, POST } from "../route";

jest.mock("@/lib/server/prisma", () => ({
  prisma: {
    ingredientTypeL1: {
      findMany: jest.fn(),
      count: jest.fn(),
      aggregate: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
      findUnique: jest.fn(),
      findUniqueOrThrow: jest.fn(),
    },
    ingredientTypeL2: {
      aggregate: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
    },
    $transaction: jest.fn(),
  },
}));

jest.mock("@/lib/server/api-auth", () => ({
  logOperation: jest.fn(),
}));

jest.mock("@/lib/server/logger", () => ({
  logger: { error: jest.fn(), warn: jest.fn(), info: jest.fn() },
}));

const mockedPrisma = prisma as unknown as {
  ingredientTypeL1: {
    findMany: jest.Mock;
    count: jest.Mock;
    aggregate: jest.Mock;
    findFirst: jest.Mock;
    create: jest.Mock;
    findUnique: jest.Mock;
    findUniqueOrThrow: jest.Mock;
  };
  ingredientTypeL2: {
    aggregate: jest.Mock;
    findFirst: jest.Mock;
    create: jest.Mock;
  };
  $transaction: jest.Mock;
};
const typeL1Mock = mockedPrisma.ingredientTypeL1;
const typeL2Mock = mockedPrisma.ingredientTypeL2;

function listRequest(query = ""): NextRequest {
  return new NextRequest(`http://localhost:3000/api/ingredient-types${query}`);
}

function createRequest(body: unknown): NextRequest {
  return new NextRequest("http://localhost:3000/api/ingredient-types", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  mockedPrisma.$transaction.mockImplementation(async (callback) =>
    callback({
      ingredientTypeL1: typeL1Mock,
      ingredientTypeL2: typeL2Mock,
    })
  );
});

describe("GET /api/ingredient-types", () => {
  it("all=1 返回启用分类树并保持分页形态", async () => {
    typeL1Mock.findMany.mockResolvedValue([
      {
        id: 1,
        domain: "spice",
        name: "东方香料",
        description: null,
        isActive: true,
        sortOrder: 1,
        children: [],
      },
    ]);
    const res = await GET(listRequest("?domain=spice&all=1"));
    const json = await res.json();
    expect(res.status).toBe(200);
    expect(json.data[0].name).toBe("东方香料");
    expect(json.pagination.totalItems).toBe(1);
  });

  it("all=1 缺少有效 domain 时 400", async () => {
    expect((await GET(listRequest("?domain=bad&all=1"))).status).toBe(400);
  });

  it("设置页分页分支包含停用二级", async () => {
    typeL1Mock.findMany.mockResolvedValue([]);
    typeL1Mock.count.mockResolvedValue(0);
    const res = await GET(
      listRequest("?domain=seasoning&includeInactive=1&page=1&pageSize=20")
    );
    const json = await res.json();
    expect(res.status).toBe(200);
    expect(json.pagination.totalItems).toBe(0);
    expect(typeL1Mock.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { domain: "seasoning" },
        include: expect.objectContaining({
          children: expect.objectContaining({ where: undefined }),
        }),
      })
    );
  });
});

describe("POST /api/ingredient-types", () => {
  it("新增一级时自动创建系统未细分二级", async () => {
    typeL1Mock.aggregate.mockResolvedValue({ _max: { sortOrder: 2 } });
    typeL1Mock.findFirst.mockResolvedValue(null);
    typeL1Mock.create.mockResolvedValue({
      id: 6,
      code: "SPI-01",
      domain: "spice",
      name: "南亚香料",
      isActive: true,
      sortOrder: 3,
    });
    typeL2Mock.create.mockResolvedValue({});
    typeL1Mock.findUniqueOrThrow.mockResolvedValue({
      id: 6,
      code: "SPI-01",
      domain: "spice",
      name: "南亚香料",
      children: [{ id: 61, name: "未细分", isSystem: true }],
    });

    const res = await POST(
      createRequest({ domain: "spice", name: "南亚香料" })
    );
    expect(res.status).toBe(201);
    expect(typeL2Mock.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        parentId: 6,
        code: "SPI-01-001",
        name: "未细分",
        isSystem: true,
      }),
    });
    expect(logOperation).toHaveBeenCalled();
  });

  it("新增二级仅挂在指定一级下", async () => {
    typeL1Mock.findUnique.mockResolvedValue({
      id: 1,
      code: "SEA-01",
      domain: "seasoning",
      isActive: true,
      name: "单品调料",
    });
    typeL2Mock.aggregate.mockResolvedValue({ _max: { sortOrder: 1 } });
    typeL2Mock.findFirst.mockResolvedValue(null);
    typeL2Mock.create.mockResolvedValue({
      id: 12,
      parentId: 1,
      name: "盐类",
    });
    const res = await POST(
      createRequest({ parentId: 1, name: "盐类" })
    );
    expect(res.status).toBe(201);
    expect(typeL2Mock.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        parentId: 1,
        code: "SEA-01-001",
        name: "盐类",
        isSystem: false,
        sortOrder: 2,
      }),
    });
  });

  it("缺 domain 或同级重名分别返回 400 / 409", async () => {
    expect((await POST(createRequest({ name: "x" }))).status).toBe(400);

    typeL1Mock.aggregate.mockResolvedValue({ _max: { sortOrder: 0 } });
    typeL1Mock.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError("dup", {
        code: "P2002",
        clientVersion: "7",
      })
    );
    const res = await POST(
      createRequest({ domain: "spice", name: "东方香料" })
    );
    expect(res.status).toBe(409);
  });
});
