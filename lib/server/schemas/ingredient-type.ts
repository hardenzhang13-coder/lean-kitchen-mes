import { z } from "zod";

import { INGREDIENT_TYPE_DOMAINS } from "@/lib/shared/ingredient-type";

// 调味品/香料两级分类。parentId 为空创建一级；有值时创建二级。
// domain 创建后不可改；二级的 parentId 可在同域内调整。
export const createIngredientTypeSchema = z
  .object({
    domain: z.enum(INGREDIENT_TYPE_DOMAINS).optional(),
    parentId: z.number().int().positive().nullish(),
    name: z.string().trim().min(1, "分类名称不能为空").max(50, "分类名称最长 50 字符"),
    description: z.string().trim().max(200, "说明最长 200 字符").nullish(),
    isActive: z.boolean().optional(),
  })
  .superRefine((value, ctx) => {
    if (value.parentId == null && !value.domain) {
      ctx.addIssue({
        code: "custom",
        path: ["domain"],
        message: "新增一级分类必须指定分类域",
      });
    }
  });

export const updateIngredientTypeSchema = z.object({
  parentId: z.number().int().positive().optional(),
  name: z.string().trim().min(1, "分类名称不能为空").max(50, "分类名称最长 50 字符").optional(),
  description: z.string().trim().max(200, "说明最长 200 字符").nullish(),
  isActive: z.boolean().optional(),
});

export const reorderIngredientTypesSchema = z.object({
  domain: z.enum(INGREDIENT_TYPE_DOMAINS),
  parentId: z.number().int().positive().nullish(),
  ids: z.array(z.number().int().positive()).min(1),
});
