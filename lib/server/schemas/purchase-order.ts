import { z } from "zod";
import {
  PURCHASE_CATEGORY_VALUES,
  PURCHASE_EXPORT_FIELD_VALUES,
  PURCHASE_EXPORT_TYPE_VALUES,
  PURCHASE_ORDER_STATUS_VALUES,
  PURCHASE_ORDER_STATUS,
} from "@/lib/shared/purchase";

const dateString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "日期格式须为 YYYY-MM-DD").refine((value) => {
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
  ingredientId: z.number({ message: "请选择原料" }).int("请选择有效的原料").positive("请选择原料"),
  expenseCategory: z.enum(PURCHASE_CATEGORY_VALUES, { message: "请选择有效的采购类别" }),
  qty: z.number({ message: "请填写采购数量" }).positive("采购数量必须大于 0"),
  unitPrice: z.number({ message: "单价必须为数字" }).nonnegative("单价不能为负数").optional(),
  amount: z.number({ message: "金额必须为数字" }).nonnegative("金额不能为负数").optional(),
  brand: z.string().trim().max(100, "品牌名称不能超过 100 字").optional(),
  remark: z.string().trim().max(500, "备注不能超过 500 字").optional(),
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
  storeId: z.number({ message: "请选择门店" }).int("请选择有效门店").positive("请选择门店"),
  supplierId: z.number({ message: "请选择供应商" }).int("请选择有效供应商").positive("请选择供应商"),
  documentNo: z.string().trim().max(100, "单据编号不能超过 100 字").optional(),
  purchaserName: z.string().trim().max(50, "采购人不能超过 50 字").optional(),
  payerName: z.string().trim().max(50, "付款人不能超过 50 字").optional(),
  remark: z.string().trim().max(500, "备注不能超过 500 字").optional(),
  items: z.array(purchaseOrderItemSchema)
    .min(1, "请至少添加一条采购明细")
    .max(200, "单张采购单最多支持 200 条明细"),
});

export const updatePurchaseOrderSchema = createPurchaseOrderSchema.extend({
  version: z.number({ message: "缺少单据版本号" }).int("单据版本号无效").min(1, "单据版本号无效"),
});

export const voidPurchaseOrderSchema = z.object({
  reason: z.string().trim().min(1, "请填写操作原因").max(500, "操作原因不能超过 500 字"),
  version: z.number({ message: "缺少单据版本号" }).int("单据版本号无效").min(1, "单据版本号无效"),
});

export const restorePurchaseOrderSchema = z.object({
  reason: z.string().trim().min(1, "请填写操作原因").max(500, "操作原因不能超过 500 字"),
  version: z.number({ message: "缺少单据版本号" }).int("单据版本号无效").min(1, "单据版本号无效"),
});

export const deletePurchaseOrderSchema = z.object({
  reason: z.string().trim().min(1, "请填写操作原因").max(500, "操作原因不能超过 500 字"),
  version: z.number({ message: "缺少单据版本号" }).int("单据版本号无效").min(1, "单据版本号无效"),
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
