import { z } from "zod";
import {
  PURCHASE_CATEGORY_VALUES,
  PURCHASE_EXPORT_FIELD_VALUES,
  PURCHASE_EXPORT_TYPE_VALUES,
  PURCHASE_ORDER_STATUS_VALUES,
  PURCHASE_ORDER_STATUS,
} from "@/lib/shared/purchase";

const dateString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => {
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}, "日期无效");

function validateDateRange(
  value: { startDate?: string; endDate?: string },
  ctx: z.RefinementCtx
) {
  if (value.startDate && value.endDate && value.startDate > value.endDate) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "开始日期不能晚于结束日期",
      path: ["endDate"],
    });
  }
}

export const purchaseOrderItemSchema = z.object({
  ingredientId: z.number().int().positive(),
  expenseCategory: z.enum(PURCHASE_CATEGORY_VALUES),
  qty: z.number().positive(),
  unitPrice: z.number().nonnegative().optional(),
  amount: z.number().nonnegative().optional(),
  brand: z.string().trim().max(100).optional(),
  remark: z.string().trim().max(500).optional(),
}).superRefine((value, ctx) => {
  if (value.unitPrice == null && value.amount == null) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "单价和金额至少填写一项",
      path: ["amount"],
    });
  }
});

export const createPurchaseOrderSchema = z.object({
  purchaseDate: dateString,
  storeId: z.number().int().positive(),
  supplierId: z.number().int().positive(),
  documentNo: z.string().trim().max(100).optional(),
  purchaserName: z.string().trim().max(50).optional(),
  payerName: z.string().trim().max(50).optional(),
  remark: z.string().trim().max(500).optional(),
  items: z.array(purchaseOrderItemSchema).min(1).max(200),
});

export const updatePurchaseOrderSchema = createPurchaseOrderSchema.extend({
  version: z.number().int().min(1),
});

export const voidPurchaseOrderSchema = z.object({
  reason: z.string().trim().min(1).max(500),
  version: z.number().int().min(1),
});

export const restorePurchaseOrderSchema = z.object({
  reason: z.string().trim().min(1).max(500),
  version: z.number().int().min(1),
});

export const deletePurchaseOrderSchema = z.object({
  reason: z.string().trim().min(1).max(500),
  version: z.number().int().min(1),
});

export const purchaseOrderFilterSchema = z.object({
  startDate: dateString.optional(),
  endDate: dateString.optional(),
  storeId: z.coerce.number().int().positive().optional(),
  supplierId: z.coerce.number().int().positive().optional(),
  category: z.enum(PURCHASE_CATEGORY_VALUES).optional(),
  status: z.enum(PURCHASE_ORDER_STATUS_VALUES).optional(),
  q: z.string().max(100).optional(),
});

export const purchaseOrderQuerySchema = purchaseOrderFilterSchema.extend({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
}).superRefine(validateDateRange);

export const purchaseOrderSummaryQuerySchema = purchaseOrderFilterSchema.extend({
  startDate: dateString,
  endDate: dateString,
  status: z.enum(PURCHASE_ORDER_STATUS_VALUES).default(PURCHASE_ORDER_STATUS.NORMAL),
}).superRefine(validateDateRange);

export const purchaseOrderExportQuerySchema = z.object({
  type: z.enum(PURCHASE_EXPORT_TYPE_VALUES).default("detail"),
  fields: z.enum(PURCHASE_EXPORT_FIELD_VALUES).default("standard"),
  startDate: dateString.optional(),
  endDate: dateString.optional(),
  storeId: z.coerce.number().int().positive().optional(),
  supplierId: z.coerce.number().int().positive().optional(),
  categories: z.string().max(300).optional(),
  q: z.string().max(100).optional(),
  status: z.enum(["normal", "all", "void"]).default("normal"),
  preview: z.enum(["1", "true"]).optional(),
  limit: z.coerce.number().int().min(1).max(20).optional(),
}).superRefine(validateDateRange);
