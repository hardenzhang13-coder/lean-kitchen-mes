import type { PurchaseCategory } from "@/lib/shared/purchase";

export interface PurchaseRevisionSnapshotItem {
  id?: number;
  ingredientId?: number | null;
  ingredientName: string;
  expenseCategory: PurchaseCategory | string;
  spec: string;
  qty: number;
  purchaseUnit: string;
  unitPrice: number;
  amount: number;
}

export interface PurchaseRevisionSnapshot {
  code: string;
  purchaseDate: string;
  storeName: string;
  supplierName: string;
  documentNo?: string | null;
  purchaserName?: string | null;
  payerName?: string | null;
  remark?: string | null;
  status: string;
  totalAmount: number;
  itemCount: number;
  version: number;
  voidedReason?: string | null;
  items: PurchaseRevisionSnapshotItem[];
}

export type HeaderDiffFormat = "text" | "money" | "count" | "status";

export interface PurchaseRevisionHeaderDiff {
  key: string;
  label: string;
  before: string | number | null;
  after: string | number | null;
  format: HeaderDiffFormat;
}

export type PurchaseRevisionItemChangeKind = "unchanged" | "added" | "removed" | "modified";

export interface FieldDiff<T> {
  changed: boolean;
  before: T;
  after: T;
}

export interface PurchaseRevisionItemDiff {
  key: string;
  kind: PurchaseRevisionItemChangeKind;
  ingredientId: number | null;
  ingredientName: string;
  purchaseUnit: string;
  expenseCategory: FieldDiff<string>;
  spec: FieldDiff<string>;
  unitPrice: FieldDiff<number>;
  qty: FieldDiff<number>;
  amount: FieldDiff<number>;
}

export interface PurchaseRevisionDiffSummary {
  headerChangedCount: number;
  addedCount: number;
  removedCount: number;
  priceChangedCount: number;
  qtyChangedCount: number;
  categoryChangedCount: number;
  modifiedCount: number;
  totalChangeCount: number;
}

export interface PurchaseRevisionDiff {
  isInitial: boolean;
  fromVersion: number | null;
  toVersion: number;
  headerChanges: PurchaseRevisionHeaderDiff[];
  items: PurchaseRevisionItemDiff[];
  summary: PurchaseRevisionDiffSummary;
}

const EPSILON = 1e-6;

function normalizeText(value: string | null | undefined): string {
  return (value ?? "").trim();
}

function numbersDiffer(a: number, b: number): boolean {
  return Math.abs(Number(a) - Number(b)) > EPSILON;
}

function buildIndexedItems(items: PurchaseRevisionSnapshotItem[]) {
  const counts = new Map<string, number>();
  return items.map((item) => {
    const baseKey = item.ingredientId != null
      ? `id:${item.ingredientId}`
      : `name:${normalizeText(item.ingredientName)}`;
    const occurrence = counts.get(baseKey) ?? 0;
    counts.set(baseKey, occurrence + 1);
    return {
      key: `${baseKey}#${occurrence}`,
      item,
    };
  });
}

const HEADER_FIELDS: ReadonlyArray<{
  key: keyof PurchaseRevisionSnapshot;
  label: string;
  format: HeaderDiffFormat;
}> = [
  { key: "purchaseDate", label: "采购日期", format: "text" },
  { key: "storeName", label: "门店", format: "text" },
  { key: "supplierName", label: "供应商", format: "text" },
  { key: "documentNo", label: "单据编号", format: "text" },
  { key: "purchaserName", label: "实际采购人", format: "text" },
  { key: "payerName", label: "付款人", format: "text" },
  { key: "remark", label: "备注", format: "text" },
  { key: "status", label: "状态", format: "status" },
  { key: "totalAmount", label: "总金额", format: "money" },
  { key: "itemCount", label: "明细项数", format: "count" },
];

export function diffPurchaseOrderRevisions(
  current: PurchaseRevisionSnapshot,
  previous?: PurchaseRevisionSnapshot | null
): PurchaseRevisionDiff {
  if (!previous) {
    const initialItems: PurchaseRevisionItemDiff[] = buildIndexedItems(current.items).map(({ key, item }) => ({
      key,
      kind: "unchanged",
      ingredientId: item.ingredientId ?? null,
      ingredientName: item.ingredientName,
      purchaseUnit: item.purchaseUnit,
      expenseCategory: { changed: false, before: item.expenseCategory, after: item.expenseCategory },
      spec: { changed: false, before: item.spec, after: item.spec },
      unitPrice: { changed: false, before: Number(item.unitPrice), after: Number(item.unitPrice) },
      qty: { changed: false, before: Number(item.qty), after: Number(item.qty) },
      amount: { changed: false, before: Number(item.amount), after: Number(item.amount) },
    }));
    return {
      isInitial: true,
      fromVersion: null,
      toVersion: current.version,
      headerChanges: [],
      items: initialItems,
      summary: {
        headerChangedCount: 0,
        addedCount: 0,
        removedCount: 0,
        priceChangedCount: 0,
        qtyChangedCount: 0,
        categoryChangedCount: 0,
        modifiedCount: 0,
        totalChangeCount: 0,
      },
    };
  }

  const headerChanges: PurchaseRevisionHeaderDiff[] = [];
  for (const field of HEADER_FIELDS) {
    const beforeRaw = previous[field.key];
    const afterRaw = current[field.key];
    if (field.format === "money" || field.format === "count") {
      const beforeNum = Number(beforeRaw ?? 0);
      const afterNum = Number(afterRaw ?? 0);
      if (numbersDiffer(beforeNum, afterNum)) {
        headerChanges.push({
          key: String(field.key),
          label: field.label,
          before: beforeNum,
          after: afterNum,
          format: field.format,
        });
      }
      continue;
    }
    const beforeText = normalizeText(typeof beforeRaw === "string" ? beforeRaw : null);
    const afterText = normalizeText(typeof afterRaw === "string" ? afterRaw : null);
    if (beforeText !== afterText) {
      headerChanges.push({
        key: String(field.key),
        label: field.label,
        before: beforeText || null,
        after: afterText || null,
        format: field.format,
      });
    }
  }

  const prevIndexed = buildIndexedItems(previous.items);
  const currIndexed = buildIndexedItems(current.items);
  const prevMap = new Map(prevIndexed.map((entry) => [entry.key, entry.item]));
  const matchedPrevKeys = new Set<string>();

  const itemDiffs: PurchaseRevisionItemDiff[] = [];
  let addedCount = 0;
  let removedCount = 0;
  let priceChangedCount = 0;
  let qtyChangedCount = 0;
  let categoryChangedCount = 0;
  let modifiedCount = 0;

  for (const { key, item: currItem } of currIndexed) {
    const prevItem = prevMap.get(key);
    if (!prevItem) {
      addedCount += 1;
      itemDiffs.push({
        key,
        kind: "added",
        ingredientId: currItem.ingredientId ?? null,
        ingredientName: currItem.ingredientName,
        purchaseUnit: currItem.purchaseUnit,
        expenseCategory: { changed: true, before: "", after: currItem.expenseCategory },
        spec: { changed: true, before: "", after: currItem.spec },
        unitPrice: { changed: true, before: 0, after: Number(currItem.unitPrice) },
        qty: { changed: true, before: 0, after: Number(currItem.qty) },
        amount: { changed: true, before: 0, after: Number(currItem.amount) },
      });
      continue;
    }

    matchedPrevKeys.add(key);
    const priceChanged = numbersDiffer(prevItem.unitPrice, currItem.unitPrice);
    const qtyChanged = numbersDiffer(prevItem.qty, currItem.qty);
    const amountChanged = numbersDiffer(prevItem.amount, currItem.amount);
    const categoryChanged = normalizeText(prevItem.expenseCategory) !== normalizeText(currItem.expenseCategory);
    const specChanged = normalizeText(prevItem.spec) !== normalizeText(currItem.spec);
    const isModified = priceChanged || qtyChanged || amountChanged || categoryChanged || specChanged;

    if (isModified) {
      modifiedCount += 1;
      if (priceChanged) priceChangedCount += 1;
      if (qtyChanged) qtyChangedCount += 1;
      if (categoryChanged) categoryChangedCount += 1;
    }

    itemDiffs.push({
      key,
      kind: isModified ? "modified" : "unchanged",
      ingredientId: currItem.ingredientId ?? prevItem.ingredientId ?? null,
      ingredientName: currItem.ingredientName,
      purchaseUnit: currItem.purchaseUnit || prevItem.purchaseUnit,
      expenseCategory: {
        changed: categoryChanged,
        before: prevItem.expenseCategory,
        after: currItem.expenseCategory,
      },
      spec: {
        changed: specChanged,
        before: prevItem.spec,
        after: currItem.spec,
      },
      unitPrice: {
        changed: priceChanged,
        before: Number(prevItem.unitPrice),
        after: Number(currItem.unitPrice),
      },
      qty: {
        changed: qtyChanged,
        before: Number(prevItem.qty),
        after: Number(currItem.qty),
      },
      amount: {
        changed: amountChanged,
        before: Number(prevItem.amount),
        after: Number(currItem.amount),
      },
    });
  }

  for (const { key, item: prevItem } of prevIndexed) {
    if (matchedPrevKeys.has(key)) continue;
    removedCount += 1;
    itemDiffs.push({
      key,
      kind: "removed",
      ingredientId: prevItem.ingredientId ?? null,
      ingredientName: prevItem.ingredientName,
      purchaseUnit: prevItem.purchaseUnit,
      expenseCategory: { changed: true, before: prevItem.expenseCategory, after: "" },
      spec: { changed: true, before: prevItem.spec, after: "" },
      unitPrice: { changed: true, before: Number(prevItem.unitPrice), after: 0 },
      qty: { changed: true, before: Number(prevItem.qty), after: 0 },
      amount: { changed: true, before: Number(prevItem.amount), after: 0 },
    });
  }

  return {
    isInitial: false,
    fromVersion: previous.version,
    toVersion: current.version,
    headerChanges,
    items: itemDiffs,
    summary: {
      headerChangedCount: headerChanges.length,
      addedCount,
      removedCount,
      priceChangedCount,
      qtyChangedCount,
      categoryChangedCount,
      modifiedCount,
      totalChangeCount: headerChanges.length + addedCount + removedCount + modifiedCount,
    },
  };
}
