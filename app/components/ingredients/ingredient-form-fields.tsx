"use client";

import { useMemo } from "react";
import {
  FormField,
  FormLayout,
  FormSection,
} from "@/app/components/ui/form-field";
import { SelectTileMode } from "@/app/components/ui/select-tile-mode";
import { SelectField } from "@/app/components/ui/select-field";
import { CategoryCascadeSelect } from "@/app/components/ui/category-cascade-select";
import { calcJinPerPurchaseUnit } from "@/lib/shared/spec-parser";
import { buildJinFactors } from "@/lib/shared/unit-conversion";
import { SupplierSelect } from "@/app/components/ingredients/supplier-select";
import { IngredientFieldInput } from "@/app/components/ingredients/ingredient-field-input";
import { ReadOnlyValue } from "@/app/components/ui/form-controls";
import { useIngredientTypes } from "@/lib/client/use-ingredient-types";
import {
  getIngredientTypeDomainOption,
  type IngredientTypeDomain,
} from "@/lib/shared/ingredient-type";

/** 表单模式：ingredient=食材（挂分类树）；seasoning/spice=调味品/香料（归类走各自两级分类）；auto=兼容旧食材布局 */
export type IngredientFormMode = "ingredient" | "seasoning" | "spice" | "auto";

/** mode → 调味品/香料分类域（食材无该字段返回 null） */
function typeDomainForMode(mode: IngredientFormMode): IngredientTypeDomain | null {
  return mode === "seasoning" || mode === "spice" ? mode : null;
}

/** mode 中文标签（名称/标题文案统一口径） */
export const INGREDIENT_MODE_LABELS: Record<IngredientFormMode, string> = {
  ingredient: "食材",
  seasoning: "调味品",
  spice: "香料",
  auto: "食材",
};

export type CategoryL3 = { code: string; name: string };
export type CategoryL2 = {
  code: string;
  name: string;
  /** 三级子级（可选层） */
  children?: CategoryL3[];
};
export type CategoryL1 = {
  code: string;
  name: string;
  children: CategoryL2[];
};

export type Unit = {
  id: number;
  name: string;
  category: string;
  gramsPerUnit?: number | string | null;
  isActive?: boolean;
};

export interface IngredientFormData {
  name: string;
  l1Code: string;
  l2Code: string;
  /** 三级分类（可选，不做强限制）；空字符串 = 不限三级 */
  l3Code: string;
  alias: string;
  /** 调味品/香料一级分类 ID（mode=seasoning/spice 时必填） */
  typeL1Id: string;
  purchaseSpec: string;
  purchaseUnit: string;
  stockUnit: string;
  /** 入库数量：每 1 个采购单位对应的入库单位数（散称 = 1） */
  unitsPerPurchase: string;
  latestRefPrice: string;
  pricePerJin: string;
  /** 出成率（%）：建档默认值，转化净料/调料时预填可改；空 = 未设置 */
  yieldRate: string;
  /** 默认供应商 ID，空字符串 = 未设置 */
  defaultSupplierId: string;
}

export interface IngredientFormFieldsProps {
  form: IngredientFormData;
  onChange: (field: keyof IngredientFormData, value: string) => void;
  errors: Record<string, string>;
  categories: CategoryL1[];
  units: Unit[];
  mode: IngredientFormMode;
  /** 查看模式：所有输入控件只读，仅用于展示 */
  viewMode?: boolean;
  /** 新增弹窗使用三列工作台布局，详情抽屉使用纵向布局 */
  layout?: "workbench" | "sheet";
  /** 食材查看态直接展示供应商名称，避免额外拉取供应商列表 */
  supplierName?: string | null;
}

export function IngredientFormFields({
  form,
  onChange,
  errors,
  categories,
  units,
  mode,
  viewMode = false,
  layout = "workbench",
  supplierName,
}: IngredientFormFieldsProps) {
  const unitOptions = useMemo(
    () => units.map((u) => ({ value: u.name, label: u.name })),
    [units]
  );

  // 分类树唯一真源 = 设置 › 原料分类；食材模式不拉取
  const typeDomain = typeDomainForMode(mode);
  const { types: dictTypes } = useIngredientTypes(typeDomain);
  const typeL1Options = useMemo(
    () =>
      (dictTypes ?? []).map((row) => ({
        value: String(row.id),
        label: row.name,
      })),
    [dictTypes]
  );
  const selectedTypeL1 = useMemo(
    () => (dictTypes ?? []).find((row) => String(row.id) === form.typeL1Id),
    [dictTypes, form.typeL1Id]
  );

  const isTyped = typeDomain != null;
  const modeLabel = INGREDIENT_MODE_LABELS[mode];
  const typeFieldLabel = getIngredientTypeDomainOption(typeDomain)?.fieldLabel ?? "分类";
  const typeLevelPrefix = mode === "spice" ? "香料" : "调料";
  const aliasLabel = mode === "ingredient" ? "品牌名称" : "商品名称";
  const hidePlaceholderOnFocus = mode === "ingredient";
  const namePlaceholder =
    mode === "seasoning" ? "如 海天金标生抽" : mode === "spice" ? "如 干八角" : "如 带皮五花肉";
  const aliasPlaceholder =
    mode === "seasoning" ? "如 海天金标生抽" : mode === "spice" ? "如 王守义十三香" : "如 双汇";

  // 规格可换算性即时反馈：换算系数来自单位字典，字典为空时回退内置兜底值
  const jinFactors = useMemo(() => {
    const factors = buildJinFactors(units);
    return Object.keys(factors).length > 0 ? factors : undefined;
  }, [units]);
  const jinPerUnit = useMemo(
    () => calcJinPerPurchaseUnit(form.purchaseSpec, jinFactors),
    [form.purchaseSpec, jinFactors]
  );
  // 按重直采：采购单位本身是重量单位时，参照单价可按字典系数直接换算为每斤单价
  const weightJinPerUnit =
    form.purchaseUnit && jinFactors?.[form.purchaseUnit] != null
      ? jinFactors[form.purchaseUnit]
      : null;
  const convertible = jinPerUnit != null || weightJinPerUnit != null;

  if (mode === "ingredient" || mode === "seasoning" || mode === "spice") {
    const groupCols = layout === "sheet" ? 3 : 1;

    return (
      <div className="space-y-4">
        <FormSection cols={1}>
          <FormField
            id="ingredient-name"
            label={`${modeLabel}名称`}
            required
            readOnly={viewMode}
            error={errors.name}
          >
            {viewMode ? (
              <ReadOnlyValue value={form.name} emphasis />
            ) : (
              <IngredientFieldInput
                value={form.name}
                onChange={(event) => onChange("name", event.target.value)}
                placeholder={namePlaceholder}
                className="h-11 text-base px-4"
                hidePlaceholderOnFocus={hidePlaceholderOnFocus}
              />
            )}
          </FormField>
        </FormSection>

        <FormLayout variant={layout}>
          <FormSection title="基础信息" cols={groupCols} className="h-full">
            {/* 调味品/香料走独立两级分类，不挂食材分类树 */}
            {!isTyped && (
              <FormField
                label="食材分类"
                required
                readOnly={viewMode}
                error={errors.l1Code || errors.l2Code}
              >
                <CategoryCascadeSelect
                  categories={categories}
                  l1Code={form.l1Code}
                  l2Code={form.l2Code}
                  l3Code={form.l3Code}
                  onChange={(l1, l2, l3) => {
                    onChange("l1Code", l1);
                    onChange("l2Code", l2);
                    onChange("l3Code", l3);
                  }}
                  viewMode={viewMode}
                />
              </FormField>
            )}

            <FormField
              label={aliasLabel}
              required={isTyped}
              readOnly={viewMode}
              error={errors.alias}
              hint="采购包装或标签上的品牌名称，用于采购识别与检索"
            >
              {viewMode ? (
                <ReadOnlyValue value={form.alias} />
              ) : (
                <IngredientFieldInput
                  value={form.alias}
                  onChange={(event) => onChange("alias", event.target.value)}
                  placeholder={aliasPlaceholder}
                  className="h-11 text-base px-4"
                  hidePlaceholderOnFocus={hidePlaceholderOnFocus}
                />
              )}
            </FormField>

            {isTyped && (
              <FormField
                label={`${typeLevelPrefix}一级分类`}
                required
                readOnly={viewMode}
                error={errors.typeL1Id}
                hint={`分类在「设置 › 原料分类 › ${typeFieldLabel}」维护；二级分类在转化调料时选择`}
              >
                {viewMode ? (
                  <ReadOnlyValue value={selectedTypeL1?.name || "—"} />
                ) : (
                  <SelectField
                    value={form.typeL1Id}
                    onChange={(value) => onChange("typeL1Id", value)}
                    options={typeL1Options}
                    placeholder="选择一级分类"
                  />
                )}
              </FormField>
            )}

            <FormField
              label={isTyped ? "默认供应商" : "供应商名称"}
              readOnly={viewMode}
              hint="用于排程采购计划按供应商拆单打印；不设置则该食材不参与拆单"
            >
              {viewMode ? (
                <ReadOnlyValue value={supplierName} />
              ) : (
                <SupplierSelect
                  value={
                    form.defaultSupplierId
                      ? Number(form.defaultSupplierId)
                      : ""
                  }
                  onChange={(value) =>
                    onChange(
                      "defaultSupplierId",
                      value === "" ? "" : String(value)
                    )
                  }
                  placeholder="选择供应商"
                />
              )}
            </FormField>
          </FormSection>

          <FormSection title="采购与计量" cols={groupCols} className="h-full">
            <FormField
              label="采购规格"
              required
              readOnly={viewMode}
              optionalHint={false}
              error={errors.purchaseSpec}
              hint={
                jinPerUnit != null
                  ? `可自动换算：1${form.purchaseUnit || "个采购单位"} ≈ ${jinPerUnit} 斤`
                  : weightJinPerUnit != null
                    ? `按重直采：1${form.purchaseUnit} = ${weightJinPerUnit} 斤，按参照单价直接换算每斤单价`
                    : "当前规格无法换算为重量，每斤单价需手动填写"
              }
            >
              {viewMode ? (
                <ReadOnlyValue value={form.purchaseSpec} />
              ) : (
                <IngredientFieldInput
                  value={form.purchaseSpec}
                  onChange={(event) =>
                    onChange("purchaseSpec", event.target.value)
                  }
                  placeholder="如 1千克*10袋、5斤/袋、散装称斤"
                  className="h-11 text-base px-4"
                  hidePlaceholderOnFocus={hidePlaceholderOnFocus}
                />
              )}
            </FormField>

            <FormField
              label="采购单位"
              required
              readOnly={viewMode}
              error={errors.purchaseUnit}
            >
              {viewMode ? (
                <ReadOnlyValue value={form.purchaseUnit} />
              ) : (
                <SelectTileMode
                  options={unitOptions}
                  value={form.purchaseUnit}
                  onChange={(value) => onChange("purchaseUnit", value)}
                  placeholder="选择采购单位"
                  title="选择采购单位"
                  searchable={false}
                  cols={3}
                  required
                />
              )}
            </FormField>

            <FormField
              label="入库单位"
              required
              readOnly={viewMode}
              error={errors.stockUnit}
            >
              {viewMode ? (
                <ReadOnlyValue value={form.stockUnit} />
              ) : (
                <SelectTileMode
                  options={unitOptions}
                  value={form.stockUnit}
                  onChange={(value) => onChange("stockUnit", value)}
                  placeholder="选择入库单位"
                  title="选择入库单位"
                  searchable={false}
                  cols={3}
                  required
                />
              )}
            </FormField>
          </FormSection>

          <FormSection title="价格与出成率" cols={groupCols} className="h-full">
            <FormField
              label="最新参照单价"
              readOnly={viewMode}
              optionalHint={false}
              error={errors.latestRefPrice}
            >
              {viewMode ? (
                <ReadOnlyValue
                  value={form.latestRefPrice}
                  numeric
                />
              ) : (
                <IngredientFieldInput
                  numeric
                  step="0.01"
                  value={form.latestRefPrice}
                  onChange={(event) =>
                    onChange("latestRefPrice", event.target.value)
                  }
                  placeholder="可选"
                  className="h-11 text-base px-4"
                  hidePlaceholderOnFocus={hidePlaceholderOnFocus}
                />
              )}
            </FormField>

            <FormField
              label="每斤单价（元/斤）"
              readOnly={viewMode}
              optionalHint={false}
              error={errors.pricePerJin}
              hint={
                convertible
                  ? "= 最新参照单价 ÷ 每采购单位斤数；手动修改后不再自动覆盖"
                  : "建议格式：5斤/袋、1千克*10袋（含重量单位才可自动换算），或采购单位直接用斤/公斤"
              }
            >
              {viewMode ? (
                <ReadOnlyValue
                  value={form.pricePerJin}
                  numeric
                  emphasis
                />
              ) : (
                <IngredientFieldInput
                  numeric
                  step="0.0001"
                  value={form.pricePerJin}
                  onChange={(event) =>
                    onChange("pricePerJin", event.target.value)
                  }
                  placeholder={
                    convertible
                      ? "按采购规格自动计算，可手动修改"
                      : "规格无法换算，请手动填写"
                  }
                  className="h-11 text-base px-4"
                  hidePlaceholderOnFocus={hidePlaceholderOnFocus}
                />
              )}
            </FormField>

            <FormField
              label="出成率（%）"
              readOnly={viewMode}
              optionalHint={false}
              error={errors.yieldRate}
              hint={
                isTyped
                  ? "转化调料时默认读取，转化时可修改；不填则转化时手动填写"
                  : "转化净料时默认读取，转化时可修改；不填则转化时手动填写"
              }
            >
              {viewMode ? (
                <ReadOnlyValue
                  value={form.yieldRate ? `${form.yieldRate}%` : ""}
                  numeric
                />
              ) : (
                <IngredientFieldInput
                  numeric
                  min={0.01}
                  max={500}
                  step="0.01"
                  value={form.yieldRate}
                  onChange={(event) =>
                    onChange("yieldRate", event.target.value)
                  }
                  placeholder="可选，如 65"
                  className="h-11 text-base px-4"
                  hidePlaceholderOnFocus={hidePlaceholderOnFocus}
                />
              )}
            </FormField>
          </FormSection>
        </FormLayout>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <FormSection title="基础信息" cols={2}>
        <FormField
          label="食材分类"
          required
          className="col-span-2"
          error={errors.l1Code || errors.l2Code}
        >
          <CategoryCascadeSelect
            categories={categories}
            l1Code={form.l1Code}
            l2Code={form.l2Code}
            l3Code={form.l3Code}
            onChange={(l1, l2, l3) => {
              onChange("l1Code", l1);
              onChange("l2Code", l2);
              onChange("l3Code", l3);
            }}
            viewMode={viewMode}
          />
        </FormField>
        <FormField label="食材名称" required error={errors.name}>
          <IngredientFieldInput
            value={form.name}
            onChange={(e) => onChange("name", e.target.value)}
            placeholder="如 带皮五花肉"
            className="h-11 text-base px-4"
            disabled={viewMode}
          />
        </FormField>
        <FormField label={aliasLabel} error={errors.alias}>
          <IngredientFieldInput
            value={form.alias}
            onChange={(e) => onChange("alias", e.target.value)}
            placeholder="如 五花肉"
            className="h-11 text-base px-4"
            disabled={viewMode}
          />
        </FormField>
      </FormSection>

      <FormSection title="采购与入库" cols={2}>
        <FormField
          label="采购规格"
          required
          optionalHint={false}
          error={errors.purchaseSpec}
          hint={
            jinPerUnit != null
              ? `可自动换算：1${form.purchaseUnit || "个采购单位"} ≈ ${jinPerUnit} 斤`
              : weightJinPerUnit != null
                ? `按重直采：1${form.purchaseUnit} = ${weightJinPerUnit} 斤，按参照单价直接换算每斤单价`
                : "当前规格无法换算为重量，每斤单价需手动填写"
          }
        >
          <IngredientFieldInput
            value={form.purchaseSpec}
            onChange={(e) => onChange("purchaseSpec", e.target.value)}
            placeholder="如 1千克*10袋、5斤/袋、散装称斤"
            className="h-11 text-base px-4"
            disabled={viewMode}
          />
        </FormField>
        <FormField label="采购单位" required error={errors.purchaseUnit}>
          {viewMode ? (
            <div className="h-11 flex items-center px-4 rounded-md bg-muted text-foreground">
              {form.purchaseUnit || "—"}
            </div>
          ) : (
            <SelectTileMode
              options={unitOptions}
              value={form.purchaseUnit}
              onChange={(v) => onChange("purchaseUnit", v)}
              placeholder="选择采购单位"
              title="选择采购单位"
              searchable={false}
              cols={3}
              required
            />
          )}
        </FormField>
        <FormField label="入库单位" required error={errors.stockUnit}>
          {viewMode ? (
            <div className="h-11 flex items-center px-4 rounded-md bg-muted text-foreground">
              {form.stockUnit || "—"}
            </div>
          ) : (
            <SelectTileMode
              options={unitOptions}
              value={form.stockUnit}
              onChange={(v) => onChange("stockUnit", v)}
              placeholder="选择入库单位"
              title="选择入库单位"
              searchable={false}
              cols={3}
              required
            />
          )}
        </FormField>
        <FormField
          label="入库数量"
          required
          optionalHint={false}
          error={errors.unitsPerPurchase}
          hint="每 1 个采购单位对应的入库数量，如 200g/袋*10袋 填 10；散称填 1"
        >
          <IngredientFieldInput
            numeric
            min={1}
            step="1"
            value={form.unitsPerPurchase}
            onChange={(e) => onChange("unitsPerPurchase", e.target.value)}
            placeholder="如 10"
            className="h-11 text-base px-4"
            disabled={viewMode}
          />
        </FormField>
        <FormField
          label="最新参照单价"
          optionalHint={false}
          error={errors.latestRefPrice}
        >
          <IngredientFieldInput
            numeric
            step="0.01"
            value={form.latestRefPrice}
            onChange={(e) => onChange("latestRefPrice", e.target.value)}
            placeholder="可选"
            className="h-11 text-base px-4"
            disabled={viewMode}
          />
        </FormField>
        <FormField
          label="每斤单价（元/斤）"
          optionalHint={false}
          error={errors.pricePerJin}
          hint={
            convertible
              ? "= 最新参照单价 ÷ 每采购单位斤数；手动修改后不再自动覆盖"
              : "建议格式：5斤/袋、1千克*10袋（含重量单位才可自动换算），或采购单位直接用斤/公斤"
          }
        >
          <IngredientFieldInput
            numeric
            step="0.0001"
            value={form.pricePerJin}
            onChange={(e) => onChange("pricePerJin", e.target.value)}
            placeholder={
              convertible
                ? "按采购规格自动计算，可手动修改"
                : "规格无法换算，请手动填写"
            }
            className="h-11 text-base px-4"
            disabled={viewMode}
          />
        </FormField>
        <FormField
          label="默认供应商"
          className="col-span-2"
          hint="用于排程采购计划按供应商拆单打印；不设置则该食材不参与拆单"
        >
          <SupplierSelect
            value={form.defaultSupplierId ? Number(form.defaultSupplierId) : ""}
            onChange={(v) => onChange("defaultSupplierId", v === "" ? "" : String(v))}
            placeholder="选择供应商"
            disabled={viewMode}
          />
        </FormField>
      </FormSection>
    </div>
  );
}
