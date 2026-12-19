import { NextRequest } from "next/server";
import { prisma } from "@/lib/server/prisma";
import { error, internalError, success, unauthorized } from "@/lib/server/api-response";
import { getUserFromRequest } from "@/lib/server/api-auth";
import { AuthorizationError, getStoreScopeFilter } from "@/lib/server/authorization";
import { SCHEDULE_STATUS } from "@/lib/shared/schedule-status";
import { logger } from "@/lib/server/logger";

export async function GET(req: NextRequest) {
  try {
    const user = getUserFromRequest(req);
    if (!user) return unauthorized();
    const storeScope = await getStoreScopeFilter(user.userId);
    const rows = await prisma.schedule.findMany({
      where: { status: SCHEDULE_STATUS.ACTIVE, ...storeScope },
      orderBy: { scheduleDate: "desc" },
      include: {
        items: {
          include: {
            dish: { select: { id: true, name: true, code: true } },
          },
        },
      },
    });

    const enriched = rows.map((r) => ({
      ...r,
      totalQuantity: r.items.reduce((s, it) => s + it.quantity, 0),
      dishCount: r.items.length,
    }));

    return success(enriched);
  } catch (err) {
    if (err instanceof AuthorizationError) return error(err.message, err.status);
    logger.error({ err }, "GET /api/schedules/active failed");
    return internalError("获取进行中排程失败");
  }
}
