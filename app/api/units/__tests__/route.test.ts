import { NextRequest } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/server/prisma";
import { logOperation } from "@/lib/server/api-auth";
import { countUnitReferences } from "@/lib/server/unit-references";
import { POST } from "../route";
import { DELETE, GET, PUT } from "../[id]/route";

jest.mock("@/lib/server/prisma", () => ({
  prisma: {
    unit: {
      create: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
  },
}));

jest.mock("@/lib/server/api-auth", () => ({
  logOperation: jest.fn(),
}));

jest.mock("@/lib/server/unit-references", () => ({
  countUnitReferences: jest.fn(),
}));

const mockedPrisma = prisma as unknown as {
  unit: {
    create: jest.Mock;
    findUnique: jest.Mock;
    update: jest.Mock;
    delete: jest.Mock;
  };
};
const mockedLogOperation = logOperation as jest.Mock;
const mockedCountUnitReferences = countUnitReferences as jest.Mock;

function request(method: string, body?: unknown) {
  return new NextRequest("http://localhost/api/units/1", {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

const context = { params: Promise.resolve({ id: "1" }) };

describe("单位 API envelope 契约", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockedLogOperation.mockResolvedValue(undefined);
    mockedCountUnitReferences.mockResolvedValue({ total: 0, byEntity: {} });
  });

  it("创建成功返回 success.data", async () => {
    mockedPrisma.unit.create.mockResolvedValue({ id: 1, name: "斤", category: "weight", gramsPerUnit: 500 });

    const response = await POST(request("POST", { name: "斤", category: "weight", gramsPerUnit: 500 }));

    expect(response.status).toBe(201);
    await expect(response.json()).resolves.toMatchObject({
      success: true,
      data: { id: 1, name: "斤", category: "weight", gramsPerUnit: 500 },
    });
    expect(mockedLogOperation).toHaveBeenCalled();
  });

  it("重量单位缺少换算克数返回统一错误 envelope", async () => {
    const response = await POST(request("POST", { name: "斤", category: "weight" }));

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject({
      success: false,
      code: "BAD_REQUEST",
      error: expect.stringContaining("换算克数"),
    });
    expect(mockedPrisma.unit.create).not.toHaveBeenCalled();
  });

  it("重名返回统一错误 envelope", async () => {
    const duplicate = new Prisma.PrismaClientKnownRequestError("Duplicate", {
      code: "P2002",
      clientVersion: "test",
    });
    mockedPrisma.unit.create.mockRejectedValue(duplicate);

    const response = await POST(request("POST", { name: "斤", category: "weight", gramsPerUnit: 500 }));

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject({
      success: false,
      code: "BAD_REQUEST",
      error: "单位名称已存在",
    });
  });

  it("无效 ID 返回统一错误 envelope", async () => {
    const response = await GET(request("GET"), { params: Promise.resolve({ id: "abc" }) });

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject({ success: false, code: "BAD_REQUEST" });
  });

  it("更新成功返回 success.data", async () => {
    mockedPrisma.unit.findUnique.mockResolvedValue({ id: 1, name: "斤", category: "weight", gramsPerUnit: 500 });
    mockedPrisma.unit.update.mockResolvedValue({ id: 1, name: "斤", category: "weight", gramsPerUnit: 375 });

    const response = await PUT(request("PUT", { gramsPerUnit: 375 }), context);

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      success: true,
      data: { id: 1, gramsPerUnit: 375 },
    });
  });

  it("删除被引用单位时返回统一错误 envelope 和引用明细", async () => {
    mockedPrisma.unit.findUnique.mockResolvedValue({ id: 1, name: "斤", category: "weight", gramsPerUnit: 500 });
    mockedCountUnitReferences.mockResolvedValue({ total: 2, byEntity: { 原料: 2 } });

    const response = await DELETE(request("DELETE"), context);

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject({
      success: false,
      error: expect.stringContaining("不可删除"),
      references: { 原料: 2 },
    });
    expect(mockedPrisma.unit.delete).not.toHaveBeenCalled();
  });

  it("删除成功返回 success.data", async () => {
    mockedPrisma.unit.findUnique.mockResolvedValue({ id: 1, name: "斤", category: "weight", gramsPerUnit: 500 });
    mockedPrisma.unit.delete.mockResolvedValue({ id: 1 });

    const response = await DELETE(request("DELETE"), context);

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ success: true, data: true });
  });
});
