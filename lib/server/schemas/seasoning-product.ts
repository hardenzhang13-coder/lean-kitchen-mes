import { z } from "zod";

// 调料产物：单品调料 / 复合调料 / 成品酱料 / 香料类型同构，只能由调味品/香料「转化」生成。
// - 来源（kind=seasoning/spice）× 出成率派生单价，与净料转化同构
// - 产物类型不在此传入：服务端继承来源原材料的类型（类型字典动态值）
// 价格链路由服务端实时派生（单价/成本价/出库价/标准规格价），客户端传入的单价被忽略。
export const createSeasoningProductSchema = z.object({
  name: z.string().min(1).max(100),
  sourceIngredientId: z.number().int().positive(),
  // 转化时在来源档案的一级分类下选择二级分类。
  typeL2Id: z.number().int().positive(),
  yieldRate: z.number().min(0.01).max(500),
  // 封装规格（g），必填：标准规格价的计算基础；允许小数克数（如 1.5g 单品调料，最多两位小数）
  packageSpec: z
    .number()
    .positive()
    .max(1000000)
    .refine((v) => Math.abs(v * 100 - Math.round(v * 100)) < 1e-8, {
      message: "规格最多保留两位小数",
    }),
  // 封装加工费（元/斤），空 = 0
  processingFeePerJin: z.number().min(0).max(10000).nullish(),
  // 毛利率（%）：空 = 0；出库价 = 成本价 ÷ (1 - 毛利率/100)，上限 95
  grossMarginRate: z.number().min(0).max(95).nullish(),
  storage: z.string().trim().max(20).nullish(),
});

export const updateSeasoningProductSchema = createSeasoningProductSchema.partial();

export const seasoningProductQuerySchema = z.object({
  // 来源原料域与两级分类筛选。
  sourceKind: z.enum(["seasoning", "spice"]).optional(),
  typeL1Id: z.coerce.number().int().positive().optional(),
  typeL2Id: z.coerce.number().int().positive().optional(),
  // 旧产物类型名筛选仅保留一个发布周期。
  productType: z.string().trim().min(1).max(50).optional(),
  sourceIngredientId: z.coerce.number().int().positive().optional(),
  q: z.string().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});
