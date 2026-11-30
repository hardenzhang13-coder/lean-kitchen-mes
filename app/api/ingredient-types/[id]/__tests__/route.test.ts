import { NextRequest } from "next/server";

import { prisma } from "@/lib/server/prisma";
import { logOperation } from "@/lib/server/api-auth";
import { DELETE, PUT } from "../route";

jest.mock("@/lib/server/prisma", () => ({
  prisma: {
    ingredientTypeL1: {
      findUnique: jest.fn(),
      findUniqueOrThrow: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    ingredientTypeL2: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
      delete: jest.fn(),
    },
    ingredient: {
      count: jest.fn(),
      updateMany: jest.fn(),
    },
    seasoningProduct: {
      count: jest.fn(),
      updateMany: jest.fn(),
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
    findUnique: jest.Mock;
    findUniqueOrThrow: jest.Mock;
    update: jest.Mock;
    delete: jest.Mock;
  };
  ingredientTypeL2: {
    findUnique: jest.Mock;
    findMany: jest.Mock;
    update: jest.Mock;
    updateMany: jest.Mock;
    delete: jest.Mock;
  };
  ingredient: { count: jest.Mock; updateMany: jest.Mock };
  seasoningProduct: { count: jest.Mock; updateMany: jest.Mock };
  $transaction: jest.Mock;
};

const parent = {
  id: 1,
  name: "单品调料",
  domain: "seasoning",
  isActive: true,
};
const existingL2 = {
  id: 12,
  parentId: 1,
  name: "盐类",
  description: null,
  isActive: true,
  isSystem: false,
  sortOrder: 1,
  parent,
};

function request(body: unknown, method = "PUT"): NextRequest {
  return new NextRequest("http://localhost:3000/api/ingredient-types/12", {
    method,
    body: method === "DELETE" ? undefined : JSON.stringify(body),
  });
}

function params(id = "12") {
  return { params: Promise.resolve({ id }) };
}

beforeEach(() => {
  jest.clearAllMocks();
  mockedPrisma.$transaction.mockImplementation(async (callback) =>
    callback({
      ingredientTypeL1: mockedPrisma.ingredientTypeL1,
      ingredientTypeL2: mockedPrisma.ingredientTypeL2,
      ingredient: mockedPrisma.ingredient,
      seasoningProduct: mockedPrisma.seasoningProduct,
    })
  );
  mockedPrisma.ingredientTypeL1.findUnique.mockResolvedValue(null);
  mockedPrisma.ingredientTypeL1.findUniqueOrThrow.mockResolvedValue({
    id: 1,
    domain: "seasoning",
    name: "单品调料",
    description: null,
    isActive: false,
    sortOrder: 1,
    children: [],
  });
  mockedPrisma.ingredientTypeL2.findUnique.mockResolvedValue(existingL2);
  mockedPrisma.ingredientTypeL2.update.mockImplementation(async ({ data }) => ({
    ...existingL2,
    ...data,
  }));
  mockedPrisma.ingredientTypeL2.updateMany.mockResolvedValue({ count: 1 });
  mockedPrisma.ingredient.updateMany.mockResolvedValue({ count: 2 });
  mockedPrisma.seasoningProduct.updateMany.mockResolvedValue({ count: 3 });
  mockedPrisma.ingredient.count.mockResolvedValue(0);
  mockedPrisma.seasoningProduct.count.mockResolvedValue(0);
});

describe("PUT /api/ingredient-types/[id]", () => {
  it("二级改名成功并同步产物旧名称快照", async () => {
    const res = await PUT(request({ name: "盐与糖" }), params());
    expect(res.status).toBe(200);
    expect(mockedPrisma.ingredient.updateMany).not.toHaveBeenCalled();
    expect(mockedPrisma.seasoningProduct.updateMany).toHaveBeenCalledWith({
      where: { productTypeId: 12 },
      data: { productType: "盐与糖" },
    });
    expect(logOperation).toHaveBeenCalled();
  });

  it("一级停用时同步停用全部二级", async () => {
    mockedPrisma.ingredientTypeL1.findUnique.mockResolvedValue({
      id: 1,
      domain: "seasoning",
      name: "单品调料",
      description: null,
      isActive: true,
      sortOrder: 1,
    });
    mockedPrisma.ingredientTypeL1.update.mockResolvedValue({
      id: 1,
      domain: "seasoning",
      name: "单品调料",
      description: null,
      isActive: false,
      sortOrder: 1,
    });
    const res = await PUT(request({ isActive: false }), params("1"));
    expect(res.status).toBe(200);
    expect(mockedPrisma.ingredientTypeL2.updateMany).toHaveBeenCalledWith({
      where: { parentId: 1 },
      data: { isActive: false },
    });
  });

  it("系统未细分不可编辑", async () => {
    mockedPrisma.ingredientTypeL2.findUnique.mockResolvedValue({
      ...existingL2,
      isSystem: true,
      name: "未细分",
    });
    const res = await PUT(request({ name: "改名" }), params());
    expect(res.status).toBe(400);
    expect(mockedPrisma.ingredientTypeL2.update).not.toHaveBeenCalled();
  });

  it("启用中的二级不可移动到已停用一级", async () => {
    mockedPrisma.ingredientTypeL1.findUnique.mockResolvedValue({
      id: 2,
      name: "复合调料",
      domain: "seasoning",
      isActive: false,
    });
    const res = await PUT(request({ parentId: 2 }), params());
    expect(res.status).toBe(400);
    expect(mockedPrisma.ingredientTypeL2.update).not.toHaveBeenCalled();
  });

  it("二级已有产物时不可更换所属一级", async () => {
    mockedPrisma.ingredientTypeL1.findUnique.mockResolvedValue({
      id: 2,
      name: "复合调料",
      domain: "seasoning",
      isActive: true,
    });
    mockedPrisma.seasoningProduct.count.mockResolvedValue(3);
    const res = await PUT(request({ parentId: 2 }), params());
    expect(res.status).toBe(400);
    expect(mockedPrisma.ingredientTypeL2.update).not.toHaveBeenCalled();
  });
});

describe("DELETE /api/ingredient-types/[id]", () => {
  it("二级被引用时返回 409", async () => {
    mockedPrisma.ingredient.count.mockResolvedValue(2);
    mockedPrisma.seasoningProduct.count.mockResolvedValue(1);
    const res = await DELETE(request({}, "DELETE"), params());
    const json = await res.json();
    expect(res.status).toBe(409);
    expect(json.error).toContain("不可删除");
    expect(mockedPrisma.ingredientTypeL2.delete).not.toHaveBeenCalled();
  });

  it("二级无引用时物理删除", async () => {
    const res = await DELETE(request({}, "DELETE"), params());
    expect(res.status).toBe(200);
    expect(mockedPrisma.ingredientTypeL2.delete).toHaveBeenCalledWith({
      where: { id: 12 },
    });
  });

  it("一级整树无引用时级联删除", async () => {
    mockedPrisma.ingredientTypeL1.findUnique.mockResolvedValue({
      id: 1,
      domain: "seasoning",
      name: "单品调料",
      description: null,
      isActive: true,
      sortOrder: 1,
    });
    mockedPrisma.ingredientTypeL2.findMany.mockResolvedValue([
      { id: 11 },
      { id: 12 },
    ]);
    mockedPrisma.ingredientTypeL1.delete.mockResolvedValue({});
    const res = await DELETE(request({}, "DELETE"), params("1"));
    expect(res.status).toBe(200);
    expect(mockedPrisma.ingredientTypeL1.delete).toHaveBeenCalledWith({
      where: { id: 1 },
    });
  });
});
