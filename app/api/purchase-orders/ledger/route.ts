import { NextRequest } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/server/prisma";
import { internalError, paginated } from "@/lib/server/api-response";
import { purchaseOrderQuerySchema } from "@/lib/server/schemas/purchase-order";
import { validateQuery } from "@/lib/server/validate";
import { logger } from "@/lib/server/logger";
import { buildPurchaseOrderItemWhere } from "@/lib/server/purchase-order-utils";
import { serializePurchaseOrderItem } from "@/lib/server/purchase-order-serializer";

export async function GET(req: NextRequest) {
  try {
    const validation = validateQuery(purchaseOrderQuerySchema, req.nextUrl.searchParams);
    if (!validation.success) return validation.response;
    const query = validation.data;
    const where: Prisma.PurchaseOrderItemWhereInput = buildPurchaseOrderItemWhere(query);
    const skip = (query.page - 1) * query.pageSize;

    const [items, totalItems] = await Promise.all([
      prisma.purchaseOrderItem.findMany({
        where,
        orderBy: [
          { order: { purchaseDate: "desc" } },
          { order: { createdAt: "desc" } },
          { sortOrder: "asc" },
        ],
        skip,
        take: query.pageSize,
        include: {
          order: {
            select: {
              id: true,
              code: true,
              purchaseDate: true,
              storeName: true,
              supplierName: true,
              purchaserName: true,
              status: true,
            },
          },
        },
      }),
      prisma.purchaseOrderItem.count({ where }),
    ]);

    const rows = items.map((item) => ({
      ...serializePurchaseOrderItem(item),
      orderId: item.order.id,
      orderCode: item.order.code,
      purchaseDate: item.order.purchaseDate.toISOString().slice(0, 10),
      storeName: item.order.storeName,
      supplierName: item.order.supplierName,
      purchaserName: item.order.purchaserName,
      status: item.order.status,
    }));

    return paginated(rows, {
      page: query.page,
      pageSize: query.pageSize,
      totalItems,
      totalPages: Math.ceil(totalItems / query.pageSize),
    });
  } catch (err) {
    logger.error({ err }, "GET /api/purchase-orders/ledger failed");
    return internalError("获取采购流水失败");
  }
}
