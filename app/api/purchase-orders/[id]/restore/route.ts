import { NextRequest } from "next/server";
import { prisma } from "@/lib/server/prisma";
import { getUserFromRequest, logOperation } from "@/lib/server/api-auth";
import { badRequest, conflict, error, internalError, notFound, success, unauthorized } from "@/lib/server/api-response";
import { idParamSchema } from "@/lib/server/schemas/common";
import { restorePurchaseOrderSchema } from "@/lib/server/schemas/purchase-order";
import { validateBody } from "@/lib/server/validate";
import { logger } from "@/lib/server/logger";
import { isRecordNotFoundError } from "@/lib/server/purchase-order-utils";
import { PurchaseOrderConflictError, restorePurchaseOrder } from "@/lib/server/purchase-order-service";
import { serializePurchaseOrder } from "@/lib/server/purchase-order-serializer";
import { assertStoreAccess, AuthorizationError } from "@/lib/server/authorization";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const idValidation = validateBody(idParamSchema, { id: Number(id) });
    if (!idValidation.success) return idValidation.response;
    const body = await req.json();
    const validation = validateBody(restorePurchaseOrderSchema, body);
    if (!validation.success) return validation.response;
    const user = getUserFromRequest(req);
    if (!user) return unauthorized();
    const order = await prisma.purchaseOrder.findFirst({
      where: { id: idValidation.data.id, deletedAt: null },
      select: { storeId: true },
    });
    if (!order) return notFound("采购单不存在");
    await assertStoreAccess(user.userId, order.storeId);

    const result = await restorePurchaseOrder(idValidation.data.id, validation.data, { userId: user.userId, username: user.username, name: user.name });

    await logOperation(req, {
      action: "UPDATE",
      entity: "PurchaseOrder",
      entityId: idValidation.data.id,
      description: `撤销作废采购单 ${idValidation.data.id}：${validation.data.reason}`,
    });
    return success(serializePurchaseOrder(result));
  } catch (err) {
    if (err instanceof AuthorizationError) return error(err.message, err.status);
    if (err instanceof Error && err.name === "PurchaseOrderValidationError") return badRequest(err.message);
    if (err instanceof PurchaseOrderConflictError) return conflict(err.message);
    if (isRecordNotFoundError(err)) return conflict("采购单已被其他人修改，请刷新后重试");
    logger.error({ err }, "POST /api/purchase-orders/[id]/restore failed");
    return internalError("撤销作废采购单失败");
  }
}
