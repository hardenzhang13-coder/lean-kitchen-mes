import { z } from "zod";

import { INGREDIENT_TYPE_DOMAINS } from "@/lib/shared/ingredient-type";

// 原材料类型字典（调味品分类/香料分类）。name 即落库值、全表唯一；
// domain 创建后不可改（改域 = 换语义，走「新建 + 停用旧」）。
export const createIngredientTypeSchema = z.object({
  domain: z.enum(INGREDIENT_TYPE_DOMAINS),
  name: z.string().trim().min(1, "类型名称不能为空").max(20, "类型名称最长 20 字符"),
  description: z.string().trim().max(200, "说明最长 200 字符").nullish(),
  isActive: z.boolean().optional(),
});

export const updateIngredientTypeSchema = createIngredientTypeSchema
  .omit({ domain: true })
  .partial();
