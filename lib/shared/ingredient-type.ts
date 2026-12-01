// 原材料分类域：调味品 / 香料。每个域使用独立的一级、二级分类树。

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

/** 二级分类（业务档案的实际归属） */
export interface IngredientTypeL2Like {
  id: number;
  code: string;
  parentId: number;
  name: string;
  description: string | null;
  isActive: boolean;
  isSystem: boolean;
  sortOrder: number;
}

/** 一级分类 + 二级子级（GET /api/ingredient-types 返回形态） */
export interface IngredientTypeL1Like {
  id: number;
  code: string;
  domain: IngredientTypeDomain;
  name: string;
  description: string | null;
  isActive: boolean;
  sortOrder: number;
  children: IngredientTypeL2Like[];
}

/** 兼容旧命名；新代码应使用 IngredientTypeL2Like。 */
export type IngredientTypeLike = IngredientTypeL2Like;

export const SYSTEM_UNCLASSIFIED_TYPE_NAME = "未细分";

export function flattenIngredientTypeTree(
  tree: readonly IngredientTypeL1Like[]
): IngredientTypeL2Like[] {
  return tree.flatMap((row) => row.children);
}

export function findIngredientTypeL2(
  tree: readonly IngredientTypeL1Like[],
  typeId: number | null | undefined
): { l1: IngredientTypeL1Like; l2: IngredientTypeL2Like } | null {
  if (typeId == null) return null;
  for (const l1 of tree) {
    const l2 = l1.children.find((child) => child.id === typeId);
    if (l2) return { l1, l2 };
  }
  return null;
}

export function formatIngredientTypePath(
  l1Name: string | null | undefined,
  l2Name: string | null | undefined
): string {
  if (!l1Name) return l2Name || "—";
  return `${l1Name} / ${l2Name || SYSTEM_UNCLASSIFIED_TYPE_NAME}`;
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
