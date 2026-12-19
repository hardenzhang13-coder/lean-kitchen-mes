import { NextRequest } from "next/server";
import { prisma } from "@/lib/server/prisma";
import { paginated, created, error, success, internalError } from "@/lib/server/api-response";
import { logOperation, getUserFromRequest } from "@/lib/server/api-auth";
import { validateBody, validateQuery } from "@/lib/server/validate";
import {
  batchOutboundQuoteSchema,
  createOutboundSchema,
  manualOutboundQuoteSchema,
  outboundQuerySchema,
} from "@/lib/server/schemas/prepped-stock";
import { applyStockChanges } from "@/lib/server/prepped-stock";
import {
  getOutboundLines,
  getProductionBatchOutboundLines,
  getSelfOrderOutboundLines,
  getStockOutboundLines,
  type OutboundLine,
} from "@/lib/server/outbound-utils";
import { round2, calcPortionAmount, CUTTING_CENTER_NAME } from "@/lib/shared/prepped-stock";
import { z } from "zod";
import { logger } from "@/lib/server/logger";
import { SCHEDULE_STATUS } from "@/lib/shared/schedule-status";
import { assertProductionPlanAccess, assertStoreAccess, AuthorizationError, getStoreScopeFilter } from "@/lib/server/authorization";

type CreateOutboundItem = {
  sourceType: "net";
  sourceId: number;
  shippedPortions: number;
};

/** 手工出库（无来源单据）的来源标题 */
const MANUAL_OUTBOUND_TITLE = "手工出库";

function dayPrefix(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `OUT-${y}${m}${dd}-`;
}

async function nextOutboundCode(
  tx: Pick<typeof prisma, "outboundOrder">,
  date: Date
): Promise<string> {
  const prefix = dayPrefix(date);
  const last = await tx.outboundOrder.findFirst({
    where: { code: { startsWith: prefix } },
    orderBy: { code: "desc" },
    select: { code: true },
  });
  const seq = last?.code
    ? parseInt(last.code.slice(prefix.length), 10) + 1
    : 1;
  return `${prefix}${String(seq).padStart(3, "0")}`;
}

function prepareOutboundLineData(lines: OutboundLine[], items: CreateOutboundItem[]) {
  const itemMap = new Map(items.map((i) => [`${i.sourceType}:${i.sourceId}`, i]));
  let totalPortions = 0;
  let totalAmount = 0;
  let asPlanned = true;

  const lineData = lines.map((l, idx) => {
    const item = itemMap.get(l.key);
    if (!item) throw new Error(`缺少出库行：${l.itemName}（${l.key}）`);
    const shipped = round2(item.shippedPortions);
    if (shipped < 0) throw new Error(`${l.itemName} 出库份数不能为负数`);
    if (shipped > l.availablePortions) {
      throw new Error(`${l.itemName} 出库份数超过可用库存（可用 ${l.availablePortions} 份）`);
    }
    const shippedQty = round2(shipped * l.packageSpec);
    const amount =
      l.standardPackagePrice != null
        ? calcPortionAmount(l.standardPackagePrice, shipped)
        : 0;
    // 有排程需求的行不允许超需求出库（2026-12-01 口径）；需求为 0 的行（手工出库）只受可用量约束
    if (l.requiredPortions > 0 && shipped > l.requiredPortions) {
      throw new Error(
        `${l.itemName} 出库份数超过排程需求（需求 ${l.requiredPortions} 份），请调整排程需求或改用手工出库`
      );
    }
    // 需求为 0 的行（手工出库 / 无关联排程的批次行）不参与是否按计划的判定
    if (l.requiredPortions > 0 && shipped !== l.requiredPortions) asPlanned = false;
    totalPortions = round2(totalPortions + shipped);
    totalAmount = round2(totalAmount + amount);
    return {
      ...l,
      shippedPortions: shipped,
      shippedQty,
      amount,
      sortIndex: idx + 1,
    };
  });

  if (totalPortions <= 0) {
    throw new Error("本次出库总数必须大于 0");
  }

  return { lineData, totalPortions, totalAmount, asPlanned };
}

const quoteQuerySchema = z.object({
  scheduleId: z.coerce.number().int().positive().optional(),
  selfOrderId: z.coerce.number().int().positive().optional(),
});

/** 出库报价预览：生产批次 / 门店排程；历史内部生产单只保留契约 */
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const listValidation = validateQuery(outboundQuerySchema, searchParams);
  void listValidation;

  if (searchParams.has("manual")) {
    const v = validateQuery(manualOutboundQuoteSchema, searchParams);
    if (!v.success) return v.response;
    try {
      const lines = await getStockOutboundLines(prisma, v.data.sourceIds);
      return success({ lines });
    } catch (e) {
      logger.error({ err: e }, "GET manual outbound lines failed");
      return internalError("获取净菜库存出库明细失败");
    }
  }

  if (searchParams.has("productionPlanId")) {
    const v = validateQuery(batchOutboundQuoteSchema, searchParams);
    if (!v.success) return v.response;
    const user = getUserFromRequest(req);
    if (!user) return error("未获取到当前用户", 401);
    try {
      if (v.data.storeId != null) {
        await assertStoreAccess(user.userId, v.data.storeId);
      }
      await assertProductionPlanAccess(user.userId, v.data.productionPlanId);
      const lines = await getProductionBatchOutboundLines(
        prisma,
        v.data.productionPlanId,
        v.data.storeId ?? null
      );
      return success({ lines });
    } catch (e) {
      if (e instanceof AuthorizationError) return error(e.message, e.status);
      logger.error({ err: e }, "GET production batch outbound lines failed");
      return internalError("获取生产批次出库明细失败");
    }
  }

  if (searchParams.has("scheduleId") || searchParams.has("selfOrderId")) {
    const v = validateQuery(quoteQuerySchema, searchParams);
    if (!v.success) return v.response;
    if ((v.data.scheduleId == null) === (v.data.selfOrderId == null)) {
      return error("请选择排程单或内部生产单（二选一）");
    }
    const user = getUserFromRequest(req);
    if (!user) return error("未获取到当前用户", 401);
    try {
      if (v.data.scheduleId != null) {
        const schedule = await prisma.schedule.findUnique({
          where: { id: v.data.scheduleId },
          select: { storeId: true },
        });
        if (!schedule) return error("排程单不存在", 404);
        await assertStoreAccess(user.userId, schedule.storeId);
      } else {
        const scope = await getStoreScopeFilter(user.userId);
        if (scope.storeId) throw new AuthorizationError("无权访问内部生产单数据");
      }
      // 2026-12-02 口径：排程出库可用量直接取净菜总库存，不再被关联切配计划的批次余量限制
      const lines =
        v.data.scheduleId != null
          ? await getOutboundLines(prisma, v.data.scheduleId)
          : await getSelfOrderOutboundLines(prisma, v.data.selfOrderId as number);
      return success({ lines });
    } catch (e) {
      if (e instanceof AuthorizationError) return error(e.message, e.status);
      logger.error({ err: e }, "GET outbound quote failed");
      return internalError("获取出库明细失败");
    }
  }

  if (!listValidation.success) return listValidation.response;
  const { status, page, pageSize } = listValidation.data;
  const user = getUserFromRequest(req);
  if (!user) return error("未获取到当前用户", 401);
  const where = { ...(status ? { status } : {}), ...(await getStoreScopeFilter(user.userId)) };
  const [rows, total] = await Promise.all([
    prisma.outboundOrder.findMany({
      where,
      include: { store: { select: { name: true } } },
      orderBy: { outboundAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.outboundOrder.count({ where }),
  ]);
  const data = rows.map((o) => ({
    id: o.id,
    code: o.code,
    subjectType: o.subjectType,
    scheduleId: o.scheduleId,
    productionPlanId: o.productionPlanId,
    subjectName: o.store?.name ?? CUTTING_CENTER_NAME,
    sourceCode: o.scheduleCode,
    sourceTitle: o.scheduleTitle,
    sourceDate: o.scheduleDate.toISOString(),
    outboundAt: o.outboundAt.toISOString(),
    totalPortions: round2(Number(o.totalPortions)),
    totalAmount: round2(Number(o.totalAmount)),
    asPlanned: o.asPlanned,
    status: o.status,
    operator: o.operator ?? "—",
    createdAt: o.createdAt.toISOString(),
  }));
  return paginated(data, {
    page,
    pageSize,
    totalItems: total,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
  });
}

/**
 * 创建出库单：按份出库。
 * 生产批次出库：锁批次计划 + 收货门店，按批次余量和总账余量双条件扣减，可拆多店多单。
 * 排程出库：锁排程 + 收货门店；可用量与扣减均以净菜总库存为准（2026-12-02 口径：
 * 批次余量不再限制排程出库，新单不挂 productionPlanId，作废只回滚总库存）。
 * 出库不回写排程状态，仍保持一排程一张有效单。
 */
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const validation = validateBody(createOutboundSchema, body);
  if (!validation.success) return validation.response;
  const {
    scheduleId,
    productionPlanId,
    storeId,
    remark,
    outboundAt,
    items,
  } = validation.data;
  const outboundTime = outboundAt ?? new Date();
  const batchMode = productionPlanId != null;
  const scheduleMode = scheduleId != null;

  const user = getUserFromRequest(req);
  if (!user) return error("未获取到当前用户", 401);
  const operator = user.username;

  try {
    await assertStoreAccess(user.userId, storeId);
    if (batchMode && productionPlanId != null) {
      await assertProductionPlanAccess(user.userId, productionPlanId);
    }
    if (scheduleMode && scheduleId != null) {
      const targetSchedule = await prisma.schedule.findUnique({
        where: { id: scheduleId },
        select: { storeId: true },
      });
      if (!targetSchedule) return error("排程单不存在", 404);
      await assertStoreAccess(user.userId, targetSchedule.storeId);
    }
    const sourceCount = [scheduleId, productionPlanId].filter(
      (source) => source != null
    ).length;
    if (sourceCount > 1) {
      return error("排程单出库与生产批次出库二选一");
    }

    const result = await prisma.$transaction(async (tx) => {
      // 先锁收货门店，避免出库过程中门店被停用或删除。
      await tx.$queryRaw`
        SELECT id
        FROM stores
        WHERE id = ${storeId}
        FOR UPDATE
      `;
      const store = await tx.store.findUnique({
        where: { id: storeId },
        select: { id: true, name: true, isActive: true, deletedAt: true },
      });
      if (!store || store.deletedAt != null) throw new Error("门店不存在或已删除");
      if (!store.isActive) throw new Error("门店已停用，不能出库");

      let lines: OutboundLine[];
      let source: {
        scheduleId: number | null;
        productionPlanId: number | null;
        scheduleCode: string | null;
        scheduleTitle: string;
        scheduleDate: Date;
      };

      if (batchMode) {
        const planId = productionPlanId as number;
        await tx.$queryRaw`
          SELECT id
          FROM production_plans
          WHERE id = ${planId} AND deleted_at IS NULL
          FOR UPDATE
        `;
        const plan = await tx.productionPlan.findFirst({
          where: { id: planId, deletedAt: null },
          select: {
            id: true,
            code: true,
            title: true,
            planDate: true,
            status: true,
          },
        });
        if (!plan) throw new Error("生产批次不存在或已删除");
        if (plan.status !== SCHEDULE_STATUS.COMPLETED) {
          throw new Error("只有已完成的切配计划单可以按批次出库");
        }

        lines = await getProductionBatchOutboundLines(tx, plan.id, storeId);
        source = {
          scheduleId: null,
          productionPlanId: plan.id,
          scheduleCode: plan.code,
          scheduleTitle: plan.title,
          scheduleDate: plan.planDate,
        };
      } else if (scheduleMode) {
        const numericScheduleId = scheduleId as number;
        await tx.$queryRaw`
          SELECT id
          FROM schedules
          WHERE id = ${numericScheduleId}
          FOR UPDATE
        `;
        const schedule = await tx.schedule.findUnique({
          where: { id: numericScheduleId },
          select: {
            id: true,
            code: true,
            title: true,
            scheduleDate: true,
            status: true,
            storeId: true,
          },
        });
        if (!schedule) throw new Error("排程不存在");
        // 2026-12-01 口径：切配完成生产入库后排程即「已完成」，此时仍需能按排程出库
        if (schedule.status !== SCHEDULE_STATUS.ACTIVE && schedule.status !== SCHEDULE_STATUS.COMPLETED) {
          throw new Error("只有进行中或已完成的排程可以出库");
        }
        if (schedule.storeId !== storeId) {
          throw new Error("收货门店与排程单门店不一致");
        }

        const activeOutbound = await tx.outboundOrder.findFirst({
          where: { scheduleId, status: "confirmed" },
          select: { id: true, code: true },
        });
        if (activeOutbound) {
          throw new Error(
            `该排程已有有效出库单 ${activeOutbound.code ?? `#${activeOutbound.id}`}，不能重复出库`
          );
        }

        // 2026-12-02 口径：排程出库可用量与扣减均直接对接净菜总库存，
        // 不再反查关联切配计划、不受批次余量限制（批次余量只属于「切配单」来源口径）
        lines = await getOutboundLines(tx, schedule.id);
        source = {
          scheduleId: schedule.id,
          productionPlanId: null,
          scheduleCode: schedule.code,
          scheduleTitle: schedule.title,
          scheduleDate: schedule.scheduleDate,
        };
      } else {
        // 手工出库：无排程单、无切配单，行为用户自选的净料（可用量取净菜总库存）
        const manualIds = [...new Set(items.map((i) => i.sourceId))];
        lines = await getStockOutboundLines(tx, manualIds);
        source = {
          scheduleId: null,
          productionPlanId: null,
          scheduleCode: null,
          scheduleTitle: MANUAL_OUTBOUND_TITLE,
          scheduleDate: outboundTime,
        };
      }

      const { lineData, totalPortions, totalAmount, asPlanned } =
        prepareOutboundLineData(lines, items);

      // 批次单号日期仍使用业务出库时间；同日跨批次连续编号。
      let lastError: unknown = null;
      for (let attempt = 0; attempt < 5; attempt++) {
        const code = await nextOutboundCode(tx, outboundTime);
        try {
          const order = await tx.outboundOrder.create({
            data: {
              code,
              subjectType: "store",
              scheduleId: source.scheduleId,
              selfOrderId: null,
              productionPlanId: source.productionPlanId,
              storeId: store.id,
              scheduleCode: source.scheduleCode,
              scheduleTitle: source.scheduleTitle,
              scheduleDate: source.scheduleDate,
              outboundAt: outboundTime,
              totalPortions,
              totalAmount,
              asPlanned,
              status: "confirmed",
              operator,
              remark: remark?.trim() || null,
              items: {
                create: lineData.map((l) => ({
                  sourceType: l.sourceType,
                  sourceId: l.sourceId,
                  itemCode: l.itemCode,
                  itemName: l.itemName,
                  l1Name: l.l1Name,
                  l2Name: l.l2Name,
                  packageSpec: l.packageSpec,
                  requiredPortions: l.requiredPortions,
                  requiredQty: l.requiredQty,
                  availablePortions: l.availablePortions,
                  shippedPortions: l.shippedPortions,
                  shippedQty: l.shippedQty,
                  pricePerJin: l.pricePerJin,
                  amount: l.amount,
                  prepStatus: l.prepStatus,
                  sortIndex: l.sortIndex,
                })),
              },
            },
          });

          await applyStockChanges(
            {
              tx,
              changeType: "stock_out",
              bizType: "outbound",
              bizId: order.id,
              bizRefCode: code,
              scheduleId: source.scheduleId,
              storeId: store.id,
              productionPlanId: source.productionPlanId,
              operator,
            },
            lineData
              .filter((l) => l.shippedPortions > 0)
              .map((l) => ({
                sourceType: l.sourceType,
                sourceId: l.sourceId,
                itemCode: l.itemCode,
                itemName: l.itemName,
                l1Name: l.l1Name,
                l2Name: l.l2Name,
                portions: l.shippedPortions,
                qtyG: l.shippedQty,
              }))
          );

          // 排程完成只由切配计划「完成生产入库」驱动（2026-12-01 口径）：
          // 出库只管发货，不再回写排程状态（2026-12-02：排程出库扣总库存，不扣批次）。

          return {
            id: order.id,
            code,
            totalPortions,
            totalAmount,
            asPlanned,
          };
        } catch (e) {
          lastError = e;
          if (
            e instanceof Error &&
            "code" in e &&
            (e as { code?: string }).code === "P2002"
          ) {
            continue;
          }
          throw e;
        }
      }
      throw lastError instanceof Error
        ? lastError
        : new Error("出库单号生成冲突，请重试");
    });

    await logOperation(req, {
      action: "CREATE",
      entity: "OutboundOrder",
      entityId: result.id,
      description: `创建${batchMode ? "生产批次" : ""}出库单: ${result.code}（${result.totalPortions} 份 / ¥${result.totalAmount}）`,
    });

    return created(result);
  } catch (e: unknown) {
    if (e instanceof AuthorizationError) return error(e.message, e.status);
    const message = e instanceof Error ? e.message : String(e);
    logger.warn({ err: e }, "POST outbound-order failed");
    return error(message);
  }
}
