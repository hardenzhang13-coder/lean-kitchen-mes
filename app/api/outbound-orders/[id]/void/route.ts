import { NextRequest } from "next/server";
import { prisma } from "@/lib/server/prisma";
import { success, error, notFound } from "@/lib/server/api-response";
import { logOperation, getUserFromRequest } from "@/lib/server/api-auth";
import { validateBody } from "@/lib/server/validate";
import { voidOutboundSchema } from "@/lib/server/schemas/prepped-stock";
import { applyStockChanges } from "@/lib/server/prepped-stock";
import { logger } from "@/lib/server/logger";
import { assertStoreAccess, AuthorizationError, getStoreScopeFilter } from "@/lib/server/authorization";

/** 作废出库单：二次确认 + 必填原因；事务内回滚库存（份+g 双单位）并写作废回滚台账。作废 ≠ 删除。 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const orderId = Number(id);
  const body = await req.json().catch(() => null);
  const validation = validateBody(voidOutboundSchema, body);
  if (!validation.success) return validation.response;
  const { reason } = validation.data;

  const user = getUserFromRequest(req);
  const operator = user?.username || null;

  try {
    if (!user) return error("未获取到当前用户", 401);
    const accessOrder = await prisma.outboundOrder.findUnique({
      where: { id: orderId },
      select: { storeId: true },
    });
    if (!accessOrder) return notFound("出库单不存在");
    if (accessOrder.storeId != null) {
      await assertStoreAccess(user.userId, accessOrder.storeId);
    } else {
      const scope = await getStoreScopeFilter(user.userId);
      if (scope.storeId) throw new AuthorizationError("无权访问该门店数据");
    }
    await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`
        SELECT id
        FROM outbound_orders
        WHERE id = ${orderId}
        FOR UPDATE
      `;
      const order = await tx.outboundOrder.findUnique({
        where: { id: orderId },
        include: { items: true },
      });
      if (!order) throw new Error("出库单不存在");
      if (order.status !== "confirmed") throw new Error("该出库单已作废，不能重复作废");

      await tx.outboundOrder.update({
        where: { id: orderId },
        data: { status: "voided", voidedAt: new Date(), voidReason: reason.trim() },
      });

      // 2026-12-02 口径：排程出库新单 productionPlanId=null（创建时未扣批次），此处只回滚总库存；
      // 存量排程出库单带批次链接（创建时扣过批次）与切配单出库单照常回滚批次余量——按单据快照回滚。
      await applyStockChanges(
        {
          tx,
          changeType: "stock_rollback",
          bizType: "outbound_void",
          bizId: order.id,
          bizRefCode: order.code,
          scheduleId: order.scheduleId,
          storeId: order.storeId,
          productionPlanId: order.productionPlanId,
          operator,
        },
        order.items
          .filter((it) => Number(it.shippedPortions) > 0)
          .map((it) => ({
            sourceType: it.sourceType,
            sourceId: it.sourceId,
            itemCode: it.itemCode,
            itemName: it.itemName,
            l1Name: it.l1Name,
            l2Name: it.l2Name,
            portions: Number(it.shippedPortions),
            qtyG: Number(it.shippedQty),
          }))
      );

      // 排程状态与出库解耦（2026-12-01 口径）：排程完成只由切配「完成生产入库」驱动，
      // 出库作废只回滚库存与批次，不再改排程状态。
    });

    await logOperation(req, {
      action: "UPDATE",
      entity: "OutboundOrder",
      entityId: orderId,
      description: `作废出库单 #${orderId}：${reason.trim()}`,
    });

    return success({ ok: true });
  } catch (e: unknown) {
    if (e instanceof AuthorizationError) return error(e.message, e.status);
    const message = e instanceof Error ? e.message : String(e);
    if (message === "出库单不存在") return notFound(message);
    logger.warn({ err: e }, "POST outbound-void failed");
    return error(message);
  }
}
