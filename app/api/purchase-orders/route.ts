import { NextRequest } from "next/server";
import { prisma } from "@/lib/server/prisma";
import { getUserFromRequest, logOperation } from "@/lib/server/api-auth";
import { badRequest, created, error, internalError, paginated, unauthorized } from "@/lib/server/api-response";
import { createPurchaseOrderSchema, purchaseOrderQuerySchema } from "@/lib/server/schemas/purchase-order";
import { validateBody, validateQuery } from "@/lib/server/validate";
import { logger } from "@/lib/server/logger";
import { buildPurchaseOrderWhere } from "@/lib/server/purchase-order-utils";
import { createPurchaseOrder } from "@/lib/server/purchase-order-service";
import { serializePurchaseOrder } from "@/lib/server/purchase-order-serializer";
import { assertStoreAccess, AuthorizationError, getStoreScopeFilter } from "@/lib/server/authorization";

export async function GET(req: NextRequest) {
  try {
    const validation = validateQuery(purchaseOrderQuerySchema, req.nextUrl.searchParams);
    if (!validation.success) return validation.response;
    const query = validation.data;
    const user = getUserFromRequest(req);
    if (!user) return unauthorized();
    if (query.storeId) {
      await assertStoreAccess(user.userId, query.storeId);
    }
    const storeScope = query.storeId ? {} : await getStoreScopeFilter(user.userId);
    const where = { ...buildPurchaseOrderWhere(query), ...storeScope };
    const skip = (query.page - 1) * query.pageSize;

    const [rows, totalItems] = await Promise.all([
      prisma.purchaseOrder.findMany({
        where,
        orderBy: [{ purchaseDate: "desc" }, { createdAt: "desc" }],
        skip,
        take: query.pageSize,
        include: {
          store: { select: { id: true, name: true } },
          supplier: { select: { id: true, name: true } },
          createdBy: { select: { name: true, username: true } },
          items: {
            orderBy: { sortOrder: "asc" },
            include: { ingredient: { select: { id: true, name: true, code: true } } },
          },
        },
      }),
      prisma.purchaseOrder.count({ where }),
    ]);

    return paginated(rows.map((order) => ({
      ...serializePurchaseOrder(order),
      createdBy: order.createdBy,
    })), {
      page: query.page,
      pageSize: query.pageSize,
      totalItems,
      totalPages: Math.ceil(totalItems / query.pageSize),
    });
  } catch (err) {
    if (err instanceof AuthorizationError) return error(err.message, err.status);
    logger.error({ err }, "GET /api/purchase-orders failed");
    return internalError("获取采购单失败");
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const validation = validateBody(createPurchaseOrderSchema, body);
    if (!validation.success) return validation.response;
    const input = validation.data;
    const user = getUserFromRequest(req);
    if (!user) return unauthorized();
    await assertStoreAccess(user.userId, input.storeId);

    const result = await createPurchaseOrder(input, { userId: user.userId, username: user.username, name: user.name });

    await logOperation(req, {
      action: "CREATE",
      entity: "PurchaseOrder",
      entityId: result.id,
      description: `创建采购单 ${result.code}`,
    });
    return created(serializePurchaseOrder(result));
  } catch (err) {
    if (err instanceof AuthorizationError) return error(err.message, err.status);
    if (err instanceof Error && err.name === "PurchaseOrderValidationError") return badRequest(err.message);
    logger.error({ err }, "POST /api/purchase-orders failed");
    return internalError("创建采购单失败");
  }
}
