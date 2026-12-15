import { NextRequest } from "next/server";
import { prisma } from "@/lib/server/prisma";
import { logOperation } from "@/lib/server/api-auth";
import { POST } from "../route";
import { DELETE, GET, PUT } from "../[id]/route";

jest.mock("@/lib/server/prisma", () => ({
  prisma: {
    supplier: {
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

const mockedPrisma = prisma as unknown as {
  supplier: {
    create: jest.Mock;
    findUnique: jest.Mock;
    update: jest.Mock;
    delete: jest.Mock;
  };
};
const mockedLogOperation = logOperation as jest.Mock;

function request(method: string, body?: unknown) {
  return new NextRequest("http://localhost/api/suppliers/1", {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

const context = { params: Promise.resolve({ id: "1" }) };

describe("供应商 API envelope 契约", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockedLogOperation.mockResolvedValue(undefined);
  });

  it("创建成功返回 success.data", async () => {
    mockedPrisma.supplier.create.mockResolvedValue({ id: 1, name: "验收供应商" });

    const response = await POST(request("POST", { name: "验收供应商" }));

    expect(response.status).toBe(201);
    await expect(response.json()).resolves.toMatchObject({
      success: true,
      data: { id: 1, name: "验收供应商" },
    });
  });

  it("部分更新不会清空未提交字段", async () => {
    mockedPrisma.supplier.findUnique.mockResolvedValue({ id: 1, name: "验收供应商", contact: "张师傅" });
    mockedPrisma.supplier.update.mockResolvedValue({ id: 1, name: "验收供应商", contact: "张师傅", phone: "13800000000" });

    const response = await PUT(request("PUT", { phone: "13800000000" }), context);

    expect(response.status).toBe(200);
    expect(mockedPrisma.supplier.update).toHaveBeenCalledWith({
      where: { id: 1 },
      data: { phone: "13800000000" },
    });
  });

  it("无效 ID 返回统一错误 envelope", async () => {
    const response = await GET(request("GET"), { params: Promise.resolve({ id: "abc" }) });

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject({ success: false, code: "BAD_REQUEST" });
  });

  it("删除成功返回 success.data", async () => {
    mockedPrisma.supplier.findUnique.mockResolvedValue({ id: 1, name: "验收供应商" });
    mockedPrisma.supplier.delete.mockResolvedValue({ id: 1 });

    const response = await DELETE(request("DELETE"), context);

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ success: true, data: true });
  });
});
