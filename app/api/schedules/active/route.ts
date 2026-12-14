import { prisma } from "@/lib/server/prisma";
import { success } from "@/lib/server/api-response";
import { SCHEDULE_STATUS } from "@/lib/shared/schedule-status";

export async function GET() {
  const rows = await prisma.schedule.findMany({
    where: { status: SCHEDULE_STATUS.ACTIVE },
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
}
