export const PURCHASE_CATEGORY_VALUES = [
  "每日鲜采",
  "食用油",
  "大米",
  "调味品",
  "主食",
  "低值易耗品",
  "维修费",
  "其他",
] as const;

export type PurchaseCategory = (typeof PURCHASE_CATEGORY_VALUES)[number];
export type PurchaseCategoryTone =
  | "green"
  | "blue"
  | "orange"
  | "amber"
  | "pink"
  | "violet"
  | "teal"
  | "red"
  | "slate";

export interface PurchaseCategoryOption {
  value: PurchaseCategory;
  label: string;
  description: string;
  tone: PurchaseCategoryTone;
}

export const PURCHASE_CATEGORY_OPTIONS: readonly PurchaseCategoryOption[] = [
  { value: "每日鲜采", label: "每日鲜采", description: "当日生鲜、蔬菜、肉类、水产等食材", tone: "green" },
  { value: "食用油", label: "食用油", description: "食用油、黄油等油脂类", tone: "orange" },
  { value: "大米", label: "大米", description: "大米、米面粮油原料", tone: "amber" },
  { value: "调味品", label: "调味品", description: "调味品、香料、酱料", tone: "pink" },
  { value: "主食", label: "主食", description: "面粉、杂粮、米面主食原料", tone: "violet" },
  { value: "低值易耗品", label: "低值易耗品", description: "打包盒、包装袋、手套等", tone: "teal" },
  { value: "维修费", label: "维修费", description: "设备维修、配件更换", tone: "red" },
  { value: "其他", label: "其他", description: "未纳入上述类别的采购支出", tone: "slate" },
] as const;

export function getPurchaseCategoryOption(value?: string | null): PurchaseCategoryOption | null {
  if (!value) return null;
  return PURCHASE_CATEGORY_OPTIONS.find((option) => option.value === value) ?? null;
}

export function isValidPurchaseCategory(value: unknown): value is PurchaseCategory {
  return typeof value === "string" && (PURCHASE_CATEGORY_VALUES as readonly string[]).includes(value);
}

export const PURCHASE_ORDER_STATUS = {
  NORMAL: "正常",
  VOIDED: "已作废",
} as const;

export const PURCHASE_ORDER_STATUS_VALUES = [
  PURCHASE_ORDER_STATUS.NORMAL,
  PURCHASE_ORDER_STATUS.VOIDED,
] as const;
export type PurchaseOrderStatus = (typeof PURCHASE_ORDER_STATUS_VALUES)[number];

export interface PurchaseOrderStatusOption {
  value: PurchaseOrderStatus;
  label: string;
  description: string;
  variant: "success" | "danger";
}

export const PURCHASE_ORDER_STATUS_OPTIONS: readonly PurchaseOrderStatusOption[] = [
  { value: PURCHASE_ORDER_STATUS.NORMAL, label: "正常", description: "已保存的实际采购记录", variant: "success" },
  { value: PURCHASE_ORDER_STATUS.VOIDED, label: "已作废", description: "已作废并保留追溯信息", variant: "danger" },
] as const;

export function getPurchaseOrderStatusOption(value?: string | null): PurchaseOrderStatusOption | null {
  if (!value) return null;
  return PURCHASE_ORDER_STATUS_OPTIONS.find((option) => option.value === value) ?? null;
}

export function isValidPurchaseOrderStatus(value: unknown): value is PurchaseOrderStatus {
  return typeof value === "string" && (PURCHASE_ORDER_STATUS_VALUES as readonly string[]).includes(value);
}

export const PURCHASE_EXPORT_TYPE_VALUES = ["detail", "order", "category", "supplier"] as const;
export type PurchaseExportType = (typeof PURCHASE_EXPORT_TYPE_VALUES)[number];

export const PURCHASE_EXPORT_FIELD_VALUES = ["standard", "full"] as const;
export type PurchaseExportField = (typeof PURCHASE_EXPORT_FIELD_VALUES)[number];

export const PURCHASE_REVISION_ACTION_VALUES = ["CREATE", "UPDATE", "VOID", "RESTORE", "DELETE"] as const;
export type PurchaseRevisionAction = (typeof PURCHASE_REVISION_ACTION_VALUES)[number];

export const PURCHASE_REVISION_ACTION_LABELS: Record<PurchaseRevisionAction, string> = {
  CREATE: "创建",
  UPDATE: "修改",
  VOID: "作废",
  RESTORE: "撤销作废",
  DELETE: "删除",
};
