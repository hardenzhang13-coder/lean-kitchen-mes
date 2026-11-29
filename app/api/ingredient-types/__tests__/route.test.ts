import { NextRequest } from "next/server";
import { Prisma } from "@prisma/client";

import { prisma } from "@/lib/server/prisma";
import { logOperation } from "@/lib/server/api-auth";
import { GET, POST } from "../route";

jest.mock("@/lib/server/prisma", () => ({
  prisma: {
    ingredientTypeDict: {
      findMany: jest.fn(),
      count: jest.fn(),
      create: jest.fn(),
      aggregate: jest.fn(),
    },
  },
}));

jest.mock("@/lib/server/api-auth", () => ({
  logOperation: jest.fn(),
}));

jest.mock("@/lib/server/logger", () => ({
  logger: { error: jest.fn(), warn: jest.fn(), info: jest.fn() },
}));

const mockedPrisma = prisma as unknown as {
  ingredientTypeDict: {
    findMany: jest.Mock;
    count: jest.Mock;
    create: jest.Mock;
    aggregate: jest.Mock;
  };
};
const mockedLogOperation = logOperation as jest.Mock;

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
});

describe("GET /api/ingredient-types", () => {
  it("all=1 返回启用行并按 domain 过滤", async () => {
    mockedPrisma.ingredientTypeDict.findMany.mockResolvedValue([]);

    const res = await GET(listRequest("?domain=spice&all=1"));
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.data).toEqual([]);
    expect(mockedPrisma.ingredientTypeDict.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { isActive: true, domain: "spice" } })
    );
  });

  it("非法 domain 参数按不过滤处理", async () => {
    mockedPrisma.ingredientTypeDict.findMany.mockResolvedValue([]);

    await GET(listRequest("?domain=bad&all=1"));

    expect(mockedPrisma.ingredientTypeDict.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { isActive: true } })
    );
  });

  it("设置页分页分支：includeInactive=1 返回全量", async () => {
    mockedPrisma.ingredientTypeDict.findMany.mockResolvedValue([]);
    mockedPrisma.ingredientTypeDict.count.mockResolvedValue(0);

    const res = await GET(listRequest("?domain=seasoning&includeInactive=1&page=1&pageSize=20"));
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.pagination.totalItems).toBe(0);
    expect(mockedPrisma.ingredientTypeDict.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { domain: "seasoning" } })
    );
  });
});

describe("POST /api/ingredient-types", () => {
  it("创建成功：sortOrder 取同域最大值 +1", async () => {
    mockedPrisma.ingredientTypeDict.aggregate.mockResolvedValue({ _max: { sortOrder: 2 } });
    mockedPrisma.ingredientTypeDict.create.mockResolvedValue({
      id: 6,
      domain: "spice",
      name: "南亚香料",
    });

    const res = await POST(createRequest({ domain: "spice", name: "南亚香料" }));
    expect(res.status).toBe(201);
    expect(mockedPrisma.ingredientTypeDict.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ domain: "spice", name: "南亚香料", sortOrder: 3, isActive: true }),
    });
    expect(mockedLogOperation).toHaveBeenCalled();
  });

  it("缺 domain 或名称超长被 zod 拦截", async () => {
    expect((await POST(createRequest({ name: "x" }))).status).toBe(400);
    expect((await POST(createRequest({ domain: "spice", name: "一".repeat(21) }))).status).toBe(400);
    expect(mockedPrisma.ingredientTypeDict.create).not.toHaveBeenCalled();
  });

  it("名称全表唯一冲突返回 409", async () => {
    mockedPrisma.ingredientTypeDict.aggregate.mockResolvedValue({ _max: { sortOrder: 2 } });
    mockedPrisma.ingredientTypeDict.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError("dup", { code: "P2002", clientVersion: "7" })
    );

    const res = await POST(createRequest({ domain: "spice", name: "东方香料" }));
    expect(res.status).toBe(409);
  });
});
