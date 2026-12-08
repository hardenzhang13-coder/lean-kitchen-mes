import { NextRequest } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/server/prisma";
import { internalError, success } from "@/lib/server/api-response";
import { purchaseOrderSummaryQuerySchema } from "@/lib/server/schemas/purchase-order";
import { validateQuery } from "@/lib/server/validate";
import { logger } from "@/lib/server/logger";
import { buildPurchaseOrderItemWhere } from "@/lib/server/purchase-order-utils";

export async function GET(req: NextRequest) {
  try {
    const validation = validateQuery(purchaseOrderSummaryQuerySchema, req.nextUrl.searchParams);
    if (!validation.success) return validation.response;
    const where: Prisma.PurchaseOrderItemWhereInput = buildPurchaseOrderItemWhere(validation.data);

    const [categoryRows, orders] = await Promise.all([
      prisma.purchaseOrderItem.groupBy({
        by: ["expenseCategory"],
        where,
        _count: { _all: true },
        _sum: { amount: true },
      }),
      prisma.purchaseOrderItem.findMany({
        where,
        select: {
          amount: true,
          order: { select: { id: true, supplierName: true, purchaseDate: true } },
        },
      }),
    ]);

    const totalAmount = categoryRows.reduce((sum, row) => sum + Number(row._sum.amount ?? 0), 0);
    const categories = categoryRows.map((row) => ({
      category: row.expenseCategory,
      itemCount: row._count._all,
      amount: Number(row._sum.amount ?? 0),
      ratio: totalAmount > 0 ? Number(row._sum.amount ?? 0) / totalAmount : 0,
    })).sort((a, b) => b.amount - a.amount);

    const supplierMap = new Map<string, { orderIds: Set<number>; amount: number; lastDate: string }>();
    const orderIds = new Set<number>();
    for (const item of orders) {
      const order = item.order;
      orderIds.add(order.id);
      const current = supplierMap.get(order.supplierName) ?? {
        orderIds: new Set<number>(),
        amount: 0,
        lastDate: "",
      };
      current.orderIds.add(order.id);
      current.amount += Number(item.amount);
      const date = order.purchaseDate.toISOString().slice(0, 10);
      current.lastDate = [current.lastDate, date].sort().at(-1) ?? date;
      supplierMap.set(order.supplierName, current);
    }
    const suppliers = [...supplierMap.entries()].map(([supplierName, value]) => ({
      supplierName,
      orderCount: value.orderIds.size,
      amount: value.amount,
      lastDate: value.lastDate,
    })).sort((a, b) => b.amount - a.amount);

    return success({
      totalAmount,
      orderCount: orderIds.size,
      itemCount: categoryRows.reduce((sum, row) => sum + row._count._all, 0),
      supplierCount: supplierMap.size,
      categories,
      suppliers,
    });
  } catch (err) {
    logger.error({ err }, "GET /api/purchase-orders/summary failed");
    return internalError("获取采购汇总失败");
  }
}
