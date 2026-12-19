import type { purchaseOrderExportQuerySchema } from "@/lib/server/schemas/purchase-order";
import { z } from "zod";
import { prisma } from "@/lib/server/prisma";
import { isValidPurchaseCategory, PURCHASE_ORDER_STATUS } from "@/lib/shared/purchase";
import { toDateInputValue } from "@/lib/shared/date-format";
import { applyStoreScopeToPurchaseOrderItemWhere, buildPurchaseOrderItemWhere } from "@/lib/server/purchase-order-utils";

type ExportQuery = z.infer<typeof purchaseOrderExportQuerySchema>;

const csvCell = (value: unknown) => {
  let text = String(value ?? "");
  if (typeof value === "string" && /^\s*[=+\-@]/.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
};

export async function buildPurchaseOrderExport(query: ExportQuery, storeIds?: number[]) {
  const where = applyStoreScopeToPurchaseOrderItemWhere(buildPurchaseOrderItemWhere({
    startDate: query.startDate,
    endDate: query.endDate,
    storeId: query.storeId,
    supplierId: query.supplierId,
    q: query.q,
  }), storeIds);
  if (query.status === "normal") {
    const orderFilter = where.order;
    where.order = { is: { ...(orderFilter && "is" in orderFilter ? orderFilter.is : {}), status: PURCHASE_ORDER_STATUS.NORMAL } };
  }
  if (query.status === "void") {
    const orderFilter = where.order;
    where.order = { is: { ...(orderFilter && "is" in orderFilter ? orderFilter.is : {}), status: PURCHASE_ORDER_STATUS.VOIDED } };
  }

  const categories = query.categories
    ? query.categories.split(",").map((value) => value.trim()).filter(Boolean)
    : [];
  if (categories.some((category) => !isValidPurchaseCategory(category))) {
    throw new Error("类别参数包含非法值");
  }
  if (categories.length) {
    const existingAnd = Array.isArray(where.AND) ? where.AND : where.AND ? [where.AND] : [];
    where.AND = [...existingAnd, { expenseCategory: { in: categories } }];
  }

  const batchSize = 500;
  const fetchBatch = (skip: number) => prisma.purchaseOrderItem.findMany({
    where,
    orderBy: [
      { order: { purchaseDate: "desc" } },
      { order: { createdAt: "desc" } },
      { sortOrder: "asc" },
    ],
    skip,
    take: batchSize,
    include: {
      order: {
        include: {
          store: { select: { name: true } },
          createdBy: { select: { name: true, username: true } },
        },
      },
    },
  });
  const rows: Awaited<ReturnType<typeof fetchBatch>> = [];
  for (let skip = 0; ; skip += batchSize) {
    const batch = await fetchBatch(skip);
    rows.push(...batch);
    if (batch.length < batchSize) break;
  }

  const totalAmount = rows.reduce((sum, row) => sum + Number(row.amount), 0);
  let headers: string[] = [];
  let data: unknown[][] = [];
  let filename = "采购流水";

  if (query.type === "detail") {
    if (query.fields === "full") {
      headers = ["日期", "门店", "供应商", "采购单号", "食材", "类别", "采购规格", "数量", "采购单位", "单价", "金额", "入库单位", "入库数量", "总克数", "付款人", "采购人", "录入人", "状态"];
      data = rows.map(({ order, ...item }) => [
        order.purchaseDate.toISOString().slice(0, 10),
        order.storeName,
        order.supplierName,
        order.code,
        item.ingredientName,
        item.expenseCategory,
        item.spec,
        Number(item.qty),
        item.purchaseUnit,
        Number(item.unitPrice),
        Number(item.amount),
        item.stockUnit,
        item.stockQty != null ? Number(item.stockQty) : "",
        item.totalGrams != null ? Number(item.totalGrams) : "",
        order.payerName,
        order.purchaserName,
        order.createdBy?.name ?? order.createdBy?.username,
        order.status,
      ]);
    } else {
      headers = ["日期", "门店", "供应商", "食材", "类别", "数量", "单位", "单价", "金额", "付款人"];
      data = rows.map(({ order, ...item }) => [
        order.purchaseDate.toISOString().slice(0, 10),
        order.storeName,
        order.supplierName,
        item.ingredientName,
        item.expenseCategory,
        Number(item.qty),
        item.purchaseUnit,
        Number(item.unitPrice),
        Number(item.amount),
        order.payerName,
      ]);
    }
    filename = "采购明细";
  } else if (query.type === "order") {
    const map = new Map<number, { order: (typeof rows)[number]["order"]; itemCount: number; amount: number }>();
    for (const row of rows) {
      const current = map.get(row.orderId) ?? { order: row.order, itemCount: 0, amount: 0 };
      current.itemCount += 1;
      current.amount += Number(row.amount);
      map.set(row.orderId, current);
    }
    headers = ["采购单号", "日期", "门店", "供应商", "采购人", "命中明细数", "命中金额", "状态"];
    data = [...map.values()].map(({ order, itemCount, amount }) => [
      order.code,
      order.purchaseDate.toISOString().slice(0, 10),
      order.storeName,
      order.supplierName,
      order.purchaserName,
      itemCount,
      amount,
      order.status,
    ]);
    filename = "采购单汇总";
  } else if (query.type === "category") {
    const map = new Map<string, { count: number; amount: number }>();
    for (const row of rows) {
      const current = map.get(row.expenseCategory) ?? { count: 0, amount: 0 };
      current.count += 1;
      current.amount += Number(row.amount);
      map.set(row.expenseCategory, current);
    }
    headers = ["类别", "明细数", "金额", "占比"];
    data = [...map.entries()].sort((a, b) => b[1].amount - a[1].amount).map(([category, value]) => [
      category,
      value.count,
      value.amount,
      totalAmount > 0 ? `${(value.amount / totalAmount * 100).toFixed(1)}%` : "0%",
    ]);
    filename = "类别汇总";
  } else {
    const map = new Map<string, { orderIds: Set<number>; itemCount: number; amount: number; lastDate: string }>();
    for (const row of rows) {
      const current = map.get(row.order.supplierName) ?? {
        orderIds: new Set<number>(),
        itemCount: 0,
        amount: 0,
        lastDate: "",
      };
      current.orderIds.add(row.orderId);
      current.itemCount += 1;
      current.amount += Number(row.amount);
      const date = row.order.purchaseDate.toISOString().slice(0, 10);
      current.lastDate = [current.lastDate, date].sort().at(-1) ?? date;
      map.set(row.order.supplierName, current);
    }
    headers = ["供应商", "采购单数", "命中明细数", "命中金额", "最近采购日期"];
    data = [...map.entries()].sort((a, b) => b[1].amount - a[1].amount).map(([supplierName, value]) => [
      supplierName,
      value.orderIds.size,
      value.itemCount,
      value.amount,
      value.lastDate,
    ]);
    filename = "供应商汇总";
  }

  const endDate = query.endDate ?? toDateInputValue(new Date());
  const rowCount = data.length;
  const isPreview = query.preview === "1" || query.preview === "true";
  const previewData = isPreview ? data.slice(0, query.limit ?? 5) : data;
  const csv = `\ufeff${headers.join(",")}\n${previewData.map((row) => row.map(csvCell).join(",")).join("\n")}`;
  return {
    csv,
    headers,
    data: previewData,
    filename: `${filename}-${endDate}.csv`,
    rowCount,
    totalAmount,
    isPreview,
  };
}
