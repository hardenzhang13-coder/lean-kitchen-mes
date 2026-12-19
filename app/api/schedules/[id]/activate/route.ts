import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/server/prisma";
import { getUserFromRequest, logOperation } from "@/lib/server/api-auth";
import { success } from "@/lib/server/api-response";
import { SCHEDULE_STATUS } from "@/lib/shared/schedule-status";
import { assertStoreAccess, AuthorizationError } from "@/lib/server/authorization";

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const scheduleId = Number(id);

  try {
    const user = getUserFromRequest(req);
    if (!user) return NextResponse.json({ error: "未获取到当前用户" }, { status: 400 });
    const accessSchedule = await prisma.schedule.findUnique({
      where: { id: scheduleId },
      select: { storeId: true },
    });
    if (!accessSchedule) return NextResponse.json({ error: "排程不存在" }, { status: 404 });
    await assertStoreAccess(user.userId, accessSchedule.storeId);
    const { existing, updated } = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw(
        Prisma.sql`SELECT id FROM schedules WHERE id = ${scheduleId} FOR UPDATE`
      );
      const row = await tx.schedule.findUnique({
        where: { id: scheduleId },
        select: { status: true, title: true },
      });
      if (!row) throw new Error("排程不存在");
      if (row.status !== SCHEDULE_STATUS.PENDING) {
        throw new Error("只有待生效的排程可以确认");
      }
      const result = await tx.schedule.update({
        where: { id: scheduleId },
        data: { status: SCHEDULE_STATUS.ACTIVE },
      });
      return { existing: row, updated: result };
    });

    await logOperation(req, {
      action: "UPDATE",
      entity: "Schedule",
      entityId: scheduleId,
      description: `确认生产计划: ${existing.title}`,
    });

    return success(updated);
  } catch (e: unknown) {
    if (e instanceof AuthorizationError) return NextResponse.json({ error: e.message }, { status: e.status });
    const message = e instanceof Error ? e.message : String(e);
    const status = message === "排程不存在" ? 404 : message.startsWith("只有") ? 409 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
