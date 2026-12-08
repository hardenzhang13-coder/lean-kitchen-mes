import { NextRequest } from "next/server";
import { GET } from "../route";
import { prisma } from "@/lib/server/prisma";

jest.mock("@/lib/server/prisma", () => ({
  prisma: {
    purchaseOrder: { findFirst: jest.fn() },
    purchaseOrderRevision: { findMany: jest.fn(), count: jest.fn() },
  },
}));

const mockedPrisma = prisma as unknown as {
  purchaseOrder: { findFirst: jest.Mock };
  purchaseOrderRevision: { findMany: jest.Mock; count: jest.Mock };
};

describe("purchase order revisions route", () => {
  it("历史修订记录优先展示操作人姓名", async () => {
    mockedPrisma.purchaseOrder.findFirst.mockResolvedValue({ id: 1 });
    mockedPrisma.purchaseOrderRevision.findMany.mockResolvedValue([{
      id: 1,
      actorName: "zhang",
      actorUser: { name: "张浩", username: "zhang" },
    }]);
    mockedPrisma.purchaseOrderRevision.count.mockResolvedValue(1);

    const response = await GET(
      new NextRequest("http://localhost/api/purchase-orders/1/revisions?page=1&pageSize=100"),
      { params: Promise.resolve({ id: "1" }) }
    );
    const json = await response.json();

    expect(response.status).toBe(200);
    expect(json.data[0].actorName).toBe("张浩");
  });
});
