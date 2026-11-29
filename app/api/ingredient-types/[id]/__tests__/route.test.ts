import { NextRequest } from "next/server";

import { prisma } from "@/lib/server/prisma";
import { logOperation } from "@/lib/server/api-auth";
import { PUT, DELETE } from "../route";

jest.mock("@/lib/server/prisma", () => ({
  prisma: {
    ingredientTypeDict: {
      findUnique: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    ingredient: { count: jest.fn(), updateMany: jest.fn() },
    seasoningProduct: { count: jest.fn(), updateMany: jest.fn() },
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
  ingredientTypeDict: { findUnique: jest.Mock; update: jest.Mock; delete: jest.Mock };
  ingredient: { count: jest.Mock; updateMany: jest.Mock };
  seasoningProduct: { count: jest.Mock; updateMany: jest.Mock };
  $transaction: jest.Mock;
};
const mockedLogOperation = logOperation as jest.Mock;

const existing = { id: 4, domain: "spice", name: "东方香料", description: null, isActive: true };

function putRequest(body: unknown): NextRequest {
  return new NextRequest("http://localhost:3000/api/ingredient-types/4", {
    method: "PUT",
    body: JSON.stringify(body),
  });
}

const params = { params: Promise.resolve({ id: "4" }) };

beforeEach(() => {
  jest.clearAllMocks();
  // $transaction 回调形态：直接以 mock tx 执行回调
  mockedPrisma.$transaction.mockImplementation(async (cb: (tx: unknown) => unknown) =>
    cb({
      ingredientTypeDict: mockedPrisma.ingredientTypeDict,
      ingredient: mockedPrisma.ingredient,
      seasoningProduct: mockedPrisma.seasoningProduct,
    })
  );
});

describe("PUT /api/ingredient-types/[id]", () => {
  it("改名同事务级联原材料与产物，日志记录级联行数", async () => {
    mockedPrisma.ingredientTypeDict.findUnique.mockResolvedValue(existing);
    mockedPrisma.ingredientTypeDict.update.mockResolvedValue({ ...existing, name: "中东香料" });
    mockedPrisma.ingredient.updateMany.mockResolvedValue({ count: 3 });
    mockedPrisma.seasoningProduct.updateMany.mockResolvedValue({ count: 5 });

    const res = await PUT(putRequest({ name: "中东香料" }), params);
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.data.name).toBe("中东香料");
    expect(mockedPrisma.ingredient.updateMany).toHaveBeenCalledWith({
      where: { seasoningType: "东方香料" },
      data: { seasoningType: "中东香料" },
    });
    expect(mockedPrisma.seasoningProduct.updateMany).toHaveBeenCalledWith({
      where: { productType: "东方香料" },
      data: { productType: "中东香料" },
    });
    expect(mockedLogOperation).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        description: expect.stringContaining("级联更新 3 个原材料"),
      })
    );
  });

  it("未改名不触发级联", async () => {
    mockedPrisma.ingredientTypeDict.findUnique.mockResolvedValue(existing);
    mockedPrisma.ingredientTypeDict.update.mockResolvedValue({ ...existing, isActive: false });

    const res = await PUT(putRequest({ isActive: false }), params);

    expect(res.status).toBe(200);
    expect(mockedPrisma.ingredient.updateMany).not.toHaveBeenCalled();
    expect(mockedPrisma.seasoningProduct.updateMany).not.toHaveBeenCalled();
  });

  it("类型不存在返回 404", async () => {
    mockedPrisma.ingredientTypeDict.findUnique.mockResolvedValue(null);
    const res = await PUT(putRequest({ name: "x" }), params);
    expect(res.status).toBe(404);
  });
});

describe("DELETE /api/ingredient-types/[id]", () => {
  it("被引用时 409 并引导停用", async () => {
    mockedPrisma.ingredientTypeDict.findUnique.mockResolvedValue(existing);
    mockedPrisma.ingredient.count.mockResolvedValue(2);
    mockedPrisma.seasoningProduct.count.mockResolvedValue(1);

    const res = await DELETE(new NextRequest("http://localhost:3000/api/ingredient-types/4", { method: "DELETE" }), params);
    const json = await res.json();

    expect(res.status).toBe(409);
    expect(json.error).toContain("不可删除");
    expect(mockedPrisma.ingredientTypeDict.delete).not.toHaveBeenCalled();
  });

  it("无引用时物理删除", async () => {
    mockedPrisma.ingredientTypeDict.findUnique.mockResolvedValue(existing);
    mockedPrisma.ingredient.count.mockResolvedValue(0);
    mockedPrisma.seasoningProduct.count.mockResolvedValue(0);
    mockedPrisma.ingredientTypeDict.delete.mockResolvedValue(existing);

    const res = await DELETE(new NextRequest("http://localhost:3000/api/ingredient-types/4", { method: "DELETE" }), params);

    expect(res.status).toBe(200);
    expect(mockedPrisma.ingredientTypeDict.delete).toHaveBeenCalledWith({ where: { id: 4 } });
    expect(mockedLogOperation).toHaveBeenCalled();
  });
});
