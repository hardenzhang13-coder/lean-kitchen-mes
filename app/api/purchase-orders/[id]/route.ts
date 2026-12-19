import { NextRequest } from "next/server";
import { prisma } from "@/lib/server/prisma";
import { getUserFromRequest, logOperation } from "@/lib/server/api-auth";
import { badRequest, conflict, error, internalError, notFound, success, unauthorized } from "@/lib/server/api-response";
import { idParamSchema } from "@/lib/server/schemas/common";
import { deletePurchaseOrderSchema, updatePurchaseOrderSchema } from "@/lib/server/schemas/purchase-order";
import { validateBody } from "@/lib/server/validate";
import { logger } from "@/lib/server/logger";
import { isRecordNotFoundError } from "@/lib/server/purchase-order-utils";
import { PurchaseOrderConflictError, deletePurchaseOrder, updatePurchaseOrder } from "@/lib/server/purchase-order-service";
import { serializePurchaseOrder } from "@/lib/server/purchase-order-serializer";
import { assertStoreAccess, AuthorizationError } from "@/lib/server/authorization";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const validation = validateBody(idParamSchema, { id: Number(id) });
    if (!validation.success) return validation.response;
    const user = getUserFromRequest(req);
    if (!user) return unauthorized();
    const accessOrder = await prisma.purchaseOrder.findFirst({
      where: { id: validation.data.id, deletedAt: null },
      select: { storeId: true },
    });
    if (!accessOrder) return notFound("采购单不存在");
    await assertStoreAccess(user.userId, accessOrder.storeId);
    const order = await prisma.purchaseOrder.findFirst({
      where: { id: validation.data.id, deletedAt: null },
      include: {
        store: { select: { id: true, name: true } },
        supplier: { select: { id: true, name: true } },
        createdBy: { select: { name: true, username: true } },
        updatedBy: { select: { name: true, username: true } },
        voidedBy: { select: { name: true, username: true } },
        items: { orderBy: { sortOrder: "asc" } },
        _count: { select: { revisions: true } },
      },
    });
    if (!order) return notFound("采购单不存在");
    return success({
      ...serializePurchaseOrder(order),
      store: order.store,
      supplier: order.supplier,
      createdBy: order.createdBy,
      updatedBy: order.updatedBy,
      voidedBy: order.voidedBy,
      revisionCount: order._count.revisions,
    });
  } catch (err) {
    if (err instanceof AuthorizationError) return error(err.message, err.status);
    logger.error({ err }, "GET /api/purchase-orders/[id] failed");
    return internalError("获取采购单失败");
  }
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const idValidation = validateBody(idParamSchema, { id: Number(id) });
    if (!idValidation.success) return idValidation.response;
    const body = await req.json();
    const validation = validateBody(updatePurchaseOrderSchema, body);
    if (!validation.success) return validation.response;
    const input = validation.data;
    const user = getUserFromRequest(req);
    if (!user) return unauthorized();
    const accessOrder = await prisma.purchaseOrder.findFirst({
      where: { id: idValidation.data.id, deletedAt: null },
      select: { storeId: true },
    });
    if (!accessOrder) return notFound("采购单不存在");
    await assertStoreAccess(user.userId, accessOrder.storeId);
    await assertStoreAccess(user.userId, input.storeId);

    const result = await updatePurchaseOrder(idValidation.data.id, input, { userId: user.userId, username: user.username, name: user.name });

    await logOperation(req, {
      action: "UPDATE",
      entity: "PurchaseOrder",
      entityId: idValidation.data.id,
      description: `修改采购单 ${idValidation.data.id}`,
    });
    return success(serializePurchaseOrder(result));
  } catch (err) {
    if (err instanceof AuthorizationError) return error(err.message, err.status);
    if (err instanceof Error && err.name === "PurchaseOrderValidationError") return badRequest(err.message);
    if (err instanceof PurchaseOrderConflictError) return conflict(err.message);
    if (isRecordNotFoundError(err)) return conflict("采购单已被其他人修改，请刷新后重试");
    logger.error({ err }, "PATCH /api/purchase-orders/[id] failed");
    return internalError("修改采购单失败");
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const idValidation = validateBody(idParamSchema, { id: Number(id) });
    if (!idValidation.success) return idValidation.response;
    const body = await req.json();
    const validation = validateBody(deletePurchaseOrderSchema, body);
    if (!validation.success) return validation.response;
    const user = getUserFromRequest(req);
    if (!user) return unauthorized();
    const accessOrder = await prisma.purchaseOrder.findFirst({
      where: { id: idValidation.data.id, deletedAt: null },
      select: { storeId: true },
    });
    if (!accessOrder) return notFound("采购单不存在");
    await assertStoreAccess(user.userId, accessOrder.storeId);

    const result = await deletePurchaseOrder(idValidation.data.id, validation.data, { userId: user.userId, username: user.username, name: user.name });

    await logOperation(req, {
      action: "DELETE",
      entity: "PurchaseOrder",
      entityId: idValidation.data.id,
      description: `删除已作废采购单 ${idValidation.data.id}：${validation.data.reason}`,
    });
    return success(serializePurchaseOrder(result));
  } catch (err) {
    if (err instanceof AuthorizationError) return error(err.message, err.status);
    if (err instanceof Error && err.name === "PurchaseOrderValidationError") return badRequest(err.message);
    if (err instanceof PurchaseOrderConflictError) return conflict(err.message);
    if (isRecordNotFoundError(err)) return conflict("采购单已被其他人修改，请刷新后重试");
    logger.error({ err }, "DELETE /api/purchase-orders/[id] failed");
    return internalError("删除采购单失败");
  }
}
