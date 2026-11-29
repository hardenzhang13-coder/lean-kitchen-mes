// 原材料类型字典域（2026-11-29「类型就是分类」）：
// 调味品分类 / 香料分类均为单层类型字典（ingredient_type_dicts），域与 Ingredient.kind 同名。
// 类型名（name）即落库值：Ingredient.seasoning_type 与 SeasoningProduct.product_type 存的就是该字符串。

export const INGREDIENT_TYPE_DOMAINS = ["seasoning", "spice"] as const;
export type IngredientTypeDomain = (typeof INGREDIENT_TYPE_DOMAINS)[number];

export interface IngredientTypeDomainOption {
  value: IngredientTypeDomain;
  /** 设置页页签文案 */
  label: string;
  /** 业务表单/清单里该类型字段的称呼 */
  fieldLabel: string;
}

export const INGREDIENT_TYPE_DOMAIN_OPTIONS: IngredientTypeDomainOption[] = [
  { value: "seasoning", label: "调味品分类", fieldLabel: "调料分类" },
  { value: "spice", label: "香料分类", fieldLabel: "香料分类" },
];

export function isIngredientTypeDomain(value: string): value is IngredientTypeDomain {
  return (INGREDIENT_TYPE_DOMAINS as readonly string[]).includes(value);
}

export function getIngredientTypeDomainOption(
  value: string | null | undefined
): IngredientTypeDomainOption | null {
  if (!value) return null;
  return INGREDIENT_TYPE_DOMAIN_OPTIONS.find((o) => o.value === value) ?? null;
}

/** Ingredient.kind → 类型字典域；food 无类型字典返回 null */
export function typeDomainForKind(kind: string | null | undefined): IngredientTypeDomain | null {
  return kind && isIngredientTypeDomain(kind) ? kind : null;
}

/** 客户端选项行（GET /api/ingredient-types 返回形态） */
export interface IngredientTypeLike {
  name: string;
  description: string | null;
  isActive: boolean;
  sortOrder: number;
}

/** Ingredient.kind 三值与中文标签（日志/文案统一口径） */
export const INGREDIENT_KINDS = ["food", "seasoning", "spice"] as const;
export type IngredientKind = (typeof INGREDIENT_KINDS)[number];

export const INGREDIENT_KIND_LABELS: Record<IngredientKind, string> = {
  food: "食材",
  seasoning: "调味品",
  spice: "香料",
};

export function ingredientKindLabel(kind: string | null | undefined): string {
  return kind && kind in INGREDIENT_KIND_LABELS
    ? INGREDIENT_KIND_LABELS[kind as IngredientKind]
    : "食材";
}
