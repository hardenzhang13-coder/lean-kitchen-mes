/**
 * 调味品类型**内置基线常量**（前后端共用）。
 *
 * ⚠️ 分类已改为数据库维护的两级分类，本文件不再是写校验真源。
 * 本常量仅用于：SeasoningTypeTag 色相映射与历史测试基线。
 *
 * 口径：原材料档案只归属一级分类；产物（SeasoningProduct）只能由「转化」生成，
 * 并在转化时选择来源一级下的正式二级分类。
 * 渲染入口见 `app/components/ui/seasoning-type-tag.tsx`（SeasoningTypeTag）。
 */

export const SEASONING_PRODUCT_TYPES = ["单品调料", "复合调料", "成品酱料"] as const;

export type SeasoningProductType = (typeof SEASONING_PRODUCT_TYPES)[number];

export interface SeasoningProductTypeOption {
  value: SeasoningProductType;
  label: string;
  description: string;
}

export const SEASONING_PRODUCT_TYPE_OPTIONS: readonly SeasoningProductTypeOption[] = [
  {
    value: "单品调料",
    label: "单品调料",
    description: "单一调味品标准化转化而来（来源调味品 × 出成率）",
  },
  {
    value: "复合调料",
    label: "复合调料",
    description: "多种调味品调配而成的味型（如干碟蘸料）",
  },
  {
    value: "成品酱料",
    label: "成品酱料",
    description: "可直接使用的成品酱类（如牛肉酱）",
  },
] as const;

export function getSeasoningProductTypeOption(
  type?: string | null
): SeasoningProductTypeOption | null {
  if (!type) return null;
  return (
    SEASONING_PRODUCT_TYPE_OPTIONS.find((option) => option.value === type) ?? null
  );
}

export function isSeasoningProductType(type: unknown): type is SeasoningProductType {
  return (
    typeof type === "string" &&
    (SEASONING_PRODUCT_TYPES as readonly string[]).includes(type)
  );
}
