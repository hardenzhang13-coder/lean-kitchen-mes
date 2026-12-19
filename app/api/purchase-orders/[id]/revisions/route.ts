import { NextRequest } from "next/server";
import { prisma } from "@/lib/server/prisma";
import { error, internalError, notFound, paginated, unauthorized } from "@/lib/server/api-response";
import { idParamSchema, paginationQuerySchema } from "@/lib/server/schemas/common";
import { validateBody, validateQuery } from "@/lib/server/validate";
import { logger } from "@/lib/server/logger";
import { getUserFromRequest } from "@/lib/server/api-auth";
import { assertStoreAccess, AuthorizationError } from "@/lib/server/authorization";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const idValidation = validateBody(idParamSchema, { id: Number(id) });
    if (!idValidation.success) return idValidation.response;
    const queryValidation = validateQuery(paginationQuerySchema, req.nextUrl.searchParams);
    if (!queryValidation.success) return queryValidation.response;

    const user = getUserFromRequest(req);
    if (!user) return unauthorized();
    const order = await prisma.purchaseOrder.findFirst({
      where: { id: idValidation.data.id, deletedAt: null },
      select: { id: true, storeId: true },
    });
    if (!order) return notFound("采购单不存在");
    await assertStoreAccess(user.userId, order.storeId);

    const { page, pageSize } = queryValidation.data;
    const where = { orderId: order.id };
    const [rows, totalItems] = await Promise.all([
      prisma.purchaseOrderRevision.findMany({
        where,
        orderBy: { version: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: { actorUser: { select: { name: true, username: true } } },
      }),
      prisma.purchaseOrderRevision.count({ where }),
    ]);
    return paginated(rows.map((row) => ({
      ...row,
      actorName: row.actorUser?.name || row.actorName || row.actorUser?.username || null,
    })), {
      page,
      pageSize,
      totalItems,
      totalPages: Math.ceil(totalItems / pageSize),
    });
  } catch (err) {
    if (err instanceof AuthorizationError) return error(err.message, err.status);
    logger.error({ err }, "GET /api/purchase-orders/[id]/revisions failed");
    return internalError("获取采购单修订记录失败");
  }
}
