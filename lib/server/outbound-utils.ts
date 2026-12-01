// 出库单行构建（创建出库单与报价预览共用）：
// 门店主体以排程切配工单为计划口径，切配中心主体以内部生产单明细为计划口径，
// 统一联查净菜档案出库价与当前库存。

import type { Prisma } from "@prisma/client";
import { round2 } from "@/lib/shared/prepped-stock";
import { calcStandardPackagePrice } from "@/lib/shared/net-price";
import { deriveNetIngredientPrices } from "@/lib/server/net-ingredient-utils";

export interface OutboundLine {
  key: string; // sourceType:sourceId
  sourceType: string;
  sourceId: number;
  itemCode: string | null;
  itemName: string;
  l1Name: string | null;
  l2Name: string | null;
  packageSpec: number;
  requiredPortions: number;
  requiredQty: number;
  availablePortions: number;
  pricePerJin: number | null;
  /** 标准规格价格（元/份）= 出库价 × 封装规格 ÷ 500，即每份出库单价 */
  standardPackagePrice: number | null;
  prepStatus: "normal" | "insufficient" | "unfinished";
  /** 默认出库份数 = min(计划份数, 库存份数)；未切配 = 0 */
  suggestedPortions: number;
}

interface RawOutboundLine {
  sourceType: string;
  sourceId: number;
  itemCode: string | null;
  itemName: string | null;
  l2Code: string | null;
  packageSpec: number | null;
  /** 计划量（g）；与 requiredPortions 二选一，另一个由封装规格换算 */
  requiredQty: number | null;
  /** 计划份数；内部生产单直接给出，避免 g÷pkg 往返误差 */
  requiredPortions: number | null;
  /** 来源是否已完成（切配工单 completed / 内部生产单 已完成） */
  prepared: boolean;
}

async function buildOutboundLines(
  tx: Prisma.TransactionClient | PrismaClientLike,
  rawLines: RawOutboundLine[]
): Promise<OutboundLine[]> {
  if (!rawLines.length) return [];

  const netIds = [...new Set(rawLines.map((line) => line.sourceId))];
  const [nets, stockRows, l2Cats, l1Cats] = await Promise.all([
    tx.netIngredient.findMany({
      where: { id: { in: netIds } },
      select: {
        id: true,
        code: true,
        name: true,
        unitPrice: true,
        yieldRate: true,
        processingFeePerJin: true,
        grossMarginRate: true,
        packageSpec: true,
        l2Code: true,
        sourceIngredient: { select: { pricePerJin: true } },
      },
    }),
    tx.preppedStock.findMany({ where: { sourceId: { in: netIds } } }),
    tx.ingredientCategoryL2.findMany({
      select: { code: true, name: true, parentCode: true },
    }),
    tx.ingredientCategoryL1.findMany({ select: { code: true, name: true } }),
  ]);
  const netMap = new Map(nets.map((n) => [n.id, n]));
  const stockMap = new Map(
    stockRows.map((s) => [`${s.sourceType}:${s.sourceId}`, Number(s.currentPortions)])
  );
  const l2Map = new Map(l2Cats.map((c) => [c.code, c]));
  const l1Name = new Map(l1Cats.map((c) => [c.code, c.name]));

  return rawLines.map((raw) => {
    const key = `${raw.sourceType}:${raw.sourceId}`;
    const net = netMap.get(raw.sourceId);
    const itemName = raw.itemName ?? net?.name ?? `净料 #${raw.sourceId}`;
    const pkg = raw.packageSpec ?? (net?.packageSpec != null ? Number(net.packageSpec) : null);
    if (!pkg || pkg <= 0) throw new Error(`${itemName} 缺少封装规格，无法按份出库`);

    const requiredPortions =
      raw.requiredPortions != null
        ? round2(raw.requiredPortions)
        : raw.requiredQty != null
          ? round2(raw.requiredQty / pkg)
          : 0;
    const requiredQty =
      raw.requiredQty != null ? round2(raw.requiredQty) : round2(requiredPortions * pkg);
    const available = round2(stockMap.get(key) ?? 0);
    const price = net ? deriveNetIngredientPrices(net).outPricePerJin : null;

    const prepStatus: OutboundLine["prepStatus"] = !raw.prepared
      ? "unfinished"
      : available < requiredPortions
        ? "insufficient"
        : "normal";

    const l2Code = raw.l2Code ?? net?.l2Code ?? null;
    const l2 = l2Code ? l2Map.get(l2Code) : undefined;

    return {
      key,
      sourceType: raw.sourceType,
      sourceId: raw.sourceId,
      itemCode: net?.code ?? raw.itemCode,
      itemName,
      l1Name: l2?.parentCode ? l1Name.get(l2.parentCode) ?? null : null,
      l2Name: l2?.name ?? null,
      packageSpec: pkg,
      requiredPortions,
      requiredQty,
      availablePortions: available,
      pricePerJin: price,
      standardPackagePrice: calcStandardPackagePrice(price, pkg),
      prepStatus,
      suggestedPortions: prepStatus === "unfinished" ? 0 : Math.min(requiredPortions, available),
    };
  });
}

export interface ProductionBatchOutboundSource {
  // 小料已并入净料（2026-11-28），批次行仅 net；历史 minor 批次在迁移中已合并
  sourceType: "net";
  sourceId: number;
}

/**
 * 生产批次出库（2026-12-01 口径）：行按「收货门店在计划下关联排程的切配需求」回显，
 * 需求份数 = 切配工单需求量 ÷ 封装规格；批次余量只作可用上限，多余量留库存。
 * 门店与本计划无关联排程（纯手工计划 / 临时给未关联店发货）时回退整批余量口径。
 */
export async function getProductionBatchOutboundLines(
  tx: Prisma.TransactionClient | PrismaClientLike,
  productionPlanId: number,
  storeId?: number | null,
  sources?: ProductionBatchOutboundSource[]
): Promise<OutboundLine[]> {
  const batchRows = await tx.preppedStockBatch.findMany({
    where: {
      productionPlanId,
      currentPortions: { gt: 0 },
      ...(sources?.length
        ? {
            OR: sources.map((s) => ({ sourceType: s.sourceType, sourceId: s.sourceId })),
          }
        : {}),
    },
    orderBy: [{ sourceType: "asc" }, { sourceId: "asc" }],
  });
  const batchMap = new Map(
    batchRows.map((b) => [`${b.sourceType}:${b.sourceId}`, b])
  );

  const cuttingRows =
    storeId != null
      ? await tx.cuttingOrder.findMany({
          where: {
            schedule: {
              storeId,
              productionPlanRefs: { some: { planId: productionPlanId } },
            },
          },
          select: {
            sourceType: true,
            sourceId: true,
            sourceCode: true,
            itemName: true,
            l2Code: true,
            packageSpec: true,
            requiredQty: true,
            status: true,
          },
        })
      : [];

  if (cuttingRows.length === 0) {
    if (!batchRows.length) return [];
    const rawLines = batchRows.map((b) => ({
      sourceType: b.sourceType,
      sourceId: b.sourceId,
      itemCode: null,
      itemName: null,
      l2Code: null,
      packageSpec: b.packageSpec,
      requiredQty: null,
      requiredPortions: 0,
      prepared: true,
    }));
    const lines = await buildOutboundLines(tx, rawLines);

    return lines.map((line) => {
      const batch = batchMap.get(line.key);
      if (!batch) return line;
      return {
        ...line,
        availablePortions: round2(Number(batch.currentPortions)),
        prepStatus: "normal" as const,
        suggestedPortions: round2(Number(batch.currentPortions)),
      };
    });
  }

  const byKey = new Map<
    string,
    {
      sourceType: string;
      sourceId: number;
      sourceCode: string | null;
      itemName: string | null;
      l2Code: string | null;
      packageSpec: number | null;
      requiredQty: number;
      allCompleted: boolean;
    }
  >();
  for (const c of cuttingRows) {
    const key = `${c.sourceType}:${c.sourceId}`;
    const agg = byKey.get(key);
    if (agg) {
      agg.requiredQty += Number(c.requiredQty);
      if (c.status !== "completed") agg.allCompleted = false;
      continue;
    }
    byKey.set(key, {
      sourceType: c.sourceType,
      sourceId: c.sourceId,
      sourceCode: c.sourceCode,
      itemName: c.itemName,
      l2Code: c.l2Code,
      packageSpec: c.packageSpec != null ? Number(c.packageSpec) : null,
      requiredQty: Number(c.requiredQty),
      allCompleted: c.status === "completed",
    });
  }

  const lines = await buildOutboundLines(
    tx,
    [...byKey.values()].map((agg) => ({
      sourceType: agg.sourceType,
      sourceId: agg.sourceId,
      itemCode: agg.sourceCode,
      itemName: agg.itemName,
      l2Code: agg.l2Code,
      packageSpec: agg.packageSpec,
      requiredQty: agg.requiredQty,
      requiredPortions: null,
      prepared: agg.allCompleted,
    }))
  );

  return lines.map((line) => {
    const batch = batchMap.get(line.key);
    const available = batch ? round2(Number(batch.currentPortions)) : 0;
    const prepStatus: OutboundLine["prepStatus"] =
      line.prepStatus === "unfinished"
        ? "unfinished"
        : available < line.requiredPortions
          ? "insufficient"
          : "normal";
    return {
      ...line,
      availablePortions: available,
      prepStatus,
      suggestedPortions:
        prepStatus === "unfinished"
          ? 0
          : round2(Math.min(line.requiredPortions, available)),
    };
  });
}

/**
 * 手工出库（无排程单、无切配单）：行来自用户自选的净料，
 * 可用量取净菜总库存，无「计划需求」概念（需求=0，出库上限=可用量）。
 */
export async function getStockOutboundLines(
  tx: Prisma.TransactionClient | PrismaClientLike,
  sourceIds: number[]
): Promise<OutboundLine[]> {
  if (!sourceIds.length) return [];

  const lines = await buildOutboundLines(
    tx,
    sourceIds.map((id) => ({
      sourceType: "net",
      sourceId: id,
      itemCode: null,
      itemName: null,
      l2Code: null,
      packageSpec: null,
      requiredQty: null,
      requiredPortions: null,
      prepared: true,
    }))
  );

  // 手工出库没有需求可对照，默认给到全部可用量，由用户自行改
  return lines.map((line) => ({
    ...line,
    suggestedPortions: line.availablePortions,
  }));
}

/**
 * 排程出库的计划行仍来自本排程切配工单，
 * 但可用量必须二次限制到其归属 PPL 批次，避免绕过批次余量。
 */
export async function limitOutboundLinesToProductionBatch(
  tx: Prisma.TransactionClient | PrismaClientLike,
  productionPlanId: number,
  lines: OutboundLine[]
): Promise<OutboundLine[]> {
  if (!lines.length) return lines;

  const batches = await tx.preppedStockBatch.findMany({
    where: { productionPlanId, currentPortions: { gt: 0 } },
  });
  const batchMap = new Map(
    batches.map((b) => [`${b.sourceType}:${b.sourceId}`, b])
  );

  return lines.map((line) => {
    const batch = batchMap.get(line.key);
    const batchAvailable = batch
      ? round2(Number(batch.currentPortions))
      : 0;
    const available = round2(Math.min(line.availablePortions, batchAvailable));
    return {
      ...line,
      availablePortions: available,
      prepStatus:
        available < line.requiredPortions ? ("insufficient" as const) : line.prepStatus,
      suggestedPortions: round2(Math.min(line.suggestedPortions, available)),
    };
  });
}

/** 门店出库：以排程切配工单为计划口径 */
export async function getOutboundLines(
  tx: Prisma.TransactionClient | PrismaClientLike,
  scheduleId: number
): Promise<OutboundLine[]> {
  const cuttingOrders = await tx.cuttingOrder.findMany({
    where: { scheduleId },
    orderBy: { id: "asc" },
  });
  if (!cuttingOrders.length) throw new Error("该排程没有切配工单，无法出库");

  return buildOutboundLines(
    tx,
    cuttingOrders.map((c) => ({
      sourceType: c.sourceType,
      sourceId: c.sourceId,
      itemCode: c.sourceCode,
      itemName: c.itemName,
      l2Code: c.l2Code,
      packageSpec: c.packageSpec != null ? Number(c.packageSpec) : null,
      requiredQty: Number(c.requiredQty),
      requiredPortions: null,
      prepared: c.status === "completed",
    }))
  );
}

/** 切配中心出库：以内部生产单明细为计划口径 */
export async function getSelfOrderOutboundLines(
  tx: Prisma.TransactionClient | PrismaClientLike,
  selfOrderId: number
): Promise<OutboundLine[]> {
  const order = await tx.selfProductionOrder.findUnique({
    where: { id: selfOrderId },
    include: { items: { orderBy: { id: "asc" } } },
  });
  if (!order) throw new Error("内部生产单不存在");
  if (!order.items.length) throw new Error("该内部生产单没有明细，无法出库");

  // 与门店口径一致：只有完成生产后才算已备货；进行中的行默认不出库
  const prepared = order.status === "已完成";

  return buildOutboundLines(
    tx,
    order.items.map((item) => ({
      sourceType: item.sourceType,
      sourceId: item.sourceId,
      itemCode: null,
      itemName: null,
      l2Code: null,
      packageSpec: null,
      requiredQty: null,
      requiredPortions: Number(item.portions),
      prepared,
    }))
  );
}

type PrismaClientLike = Pick<
  Prisma.TransactionClient,
  | "cuttingOrder"
  | "selfProductionOrder"
  | "netIngredient"
  | "preppedStock"
  | "preppedStockBatch"
  | "ingredientCategoryL2"
  | "ingredientCategoryL1"
>;
