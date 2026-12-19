import { NextRequest, NextResponse } from "next/server";
import { success, notFound } from "@/lib/server/api-response";
import { prisma } from "@/lib/server/prisma";
import { getUserFromRequest } from "@/lib/server/api-auth";
import { getOutboundOrderDetail } from "@/lib/server/outbound-detail";
import { assertStoreAccess, AuthorizationError, getStoreScopeFilter } from "@/lib/server/authorization";

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const user = getUserFromRequest(req);
    if (!user) return NextResponse.json({ error: "未获取到当前用户" }, { status: 401 });
    const order = await prisma.outboundOrder.findUnique({
      where: { id: Number(id) },
      select: { storeId: true },
    });
    if (!order) return notFound("出库单不存在");
    if (order.storeId != null) {
      await assertStoreAccess(user.userId, order.storeId);
    } else {
      const scope = await getStoreScopeFilter(user.userId);
      if (scope.storeId) throw new AuthorizationError("无权访问该门店数据");
    }
    const detail = await getOutboundOrderDetail(Number(id));
    if (!detail) return notFound("出库单不存在");

    return success(detail);
  } catch (error) {
    if (error instanceof AuthorizationError) return NextResponse.json({ error: error.message }, { status: error.status });
    throw error;
  }
}
