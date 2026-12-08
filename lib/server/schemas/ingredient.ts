import { z } from "zod";

import { INGREDIENT_KINDS } from "@/lib/shared/ingredient-type";

// Zod 4 的 .partial() 会保留 .default()：带默认值的字段不能作为 update 基座，
// 否则部分更新缺省时会被默认值覆盖（如 kind 缺省被填成 food，调味品被误判为食材）。
// 默认值只放 create 侧，update 侧显式 optional。
const ingredientFields = {
  name: z.string().min(1).max(100),
  alias: z.string().max(100).optional(),
  // 旧类型名仅保留一个发布周期；新代码写 typeL2Id。
  seasoningType: z.string().trim().min(1).max(20).nullish(),
  // 一级分类 ID（kind=seasoning/spice 时必填）；二级分类在转化产物时选择。
  typeL1Id: z.number().int().positive().nullish(),
  // 二级分类：仅 food 使用（必填，路由层校验）；调味品/香料归类走类型字典，恒为 null
  l2Code: z.string().min(1).max(20).nullish(),
  // 三级分类（可选，不做强限制；须为 l2Code 的子级；仅 food 域）
  l3Code: z.string().min(1).max(20).nullish(),
  purchaseUnit: z.string().min(1).max(20).optional(),
  stockUnit: z.string().min(1).max(20).optional(),
  // 入库数量：每 1 个采购单位对应的入库单位数（散称 = 1）
  unitsPerPurchase: z.number().int().min(1).max(100000).optional(),
  purchaseSpec: z.string().max(200).optional(),
  latestRefPrice: z.number().nonnegative().optional(),
  pricePerJin: z.number().nonnegative().optional(),
  // 出成率（%）：建档默认值，转化净料/调料时预填可改；可空 = 未设置
  yieldRate: z.number().min(0.01).max(500).nullish(),
  // 默认供应商：采购计划按供应商拆单用，可空
  defaultSupplierId: z.number().int().positive().nullish(),
};

const kindField = z.enum(INGREDIENT_KINDS);
const seasonField = z.string().max(50);
const storageField = z.string().max(50);

export const createIngredientSchema = z.object({
  ...ingredientFields,
  // 大类边界：food=食材（l2Code 必填，路由层校验）/ seasoning=调味品 / spice=香料（后两者归类走类型字典）
  kind: kindField.default("food"),
  season: seasonField.default("四季"),
  storage: storageField.default("常温"),
});

export const updateIngredientSchema = z
  .object(ingredientFields)
  .partial()
  .extend({
    kind: kindField.optional(),
    season: seasonField.optional(),
    storage: storageField.optional(),
  });

export const ingredientQuerySchema = z.object({
  l1Code: z.string().optional(),
  l2Code: z.string().optional(),
  typeL1Id: z.coerce.number().int().positive().optional(),
  // 供应商供应范围：默认供应商食材 + 非作废/未删除采购单中该供应商供应过的食材
  supplierId: z.coerce.number().int().positive().optional(),
  // 模块边界：raw = 仅食材（排除调味品/香料）；seasoning = 仅调味品；spice = 仅香料；缺省返回全部（采购识别等跨体系场景）
  kind: z.enum(["raw", "seasoning", "spice"]).optional(),
  q: z.string().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});
