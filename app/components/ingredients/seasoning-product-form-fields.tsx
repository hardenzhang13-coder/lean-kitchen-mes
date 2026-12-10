"use client";

import { useMemo } from "react";
import {
  BusinessFieldInput,
  BusinessNumberInput,
  ReadOnlyValue,
} from "@/app/components/ui/form-controls";
import {
  FormField,
  FormLayout,
  FormSection,
} from "@/app/components/ui/form-field";
import { deriveSeasoningProductPrices } from "@/lib/shared/seasoning-spec";
import { SelectField } from "@/app/components/ui/select-field";
import { useIngredientTypes } from "@/lib/client/use-ingredient-types";

export interface SeasoningProductFormData {
  /** 产物名称：转化默认沿用来源调味品名，可改 */
  name: string;
  /** 转化产物二级分类 ID */
  typeL2Id: string;
  /** 规格（g）：新建默认 500 */
  packageSpec: string;
  /** 出成率（%） */
  yieldRate: string;
  /** 封装加工费（元/斤） */
  processingFeePerJin: string;
  /** 毛利率（%） */
  grossMarginRate: string;
}

export interface SeasoningProductSource {
  id: number;
  code: string;
  name: string;
  /** 来源域：seasoning=调味品 / spice=香料（文案适配用，缺省按调味品） */
  kind?: "seasoning" | "spice" | null;
  /** 采购规格（如 1.2kg/瓶），仅作对照展示，不参与计算 */
  purchaseSpec?: string | null;
  /** 来源当前每斤单价，用于派生单价 */
  pricePerJin?: number | null;
  /** 旧分类名称快照，仅兼容 */
  seasoningType?: string | null;
  /** 来源一级分类：产物只能在该一级下选择二级 */
  typeL1Id?: number | null;
  typeL1Name?: string | null;
  /** 来源建档默认出成率（%）：新建产物时预填，可修改 */
  yieldRate?: number | null;
}

export interface SeasoningProductFormFieldsProps {
  form: SeasoningProductFormData;
  onChange: (field: keyof SeasoningProductFormData, value: string) => void;
  /** 来源调味品/香料（只读展示；产物二级分类在表单内选择） */
  source: SeasoningProductSource;
  errors?: Record<string, string>;
  /** 查看模式：所有输入控件只读 */
  viewMode?: boolean;
}

/**
 * 调料产物标准规格表单（调味品/香料产物同构同表）。
 * 产物只能由原材料「转化」生成：产物类型继承来源，表单只维护
 * 名称、规格与加工/价格指标；版式与「转净料」弹窗一致（三列并排）。
 */
export function SeasoningProductFormFields({
  form,
  onChange,
  source,
  errors,
  viewMode = false,
}: SeasoningProductFormFieldsProps) {
  const sourceLabel = source.kind === "spice" ? "香料" : "调味品";
  const { types } = useIngredientTypes(
    source.kind === "spice" ? "spice" : source.kind === "seasoning" ? "seasoning" : null
  );
  const sourceL1 = types?.find((row) => row.id === source.typeL1Id) ?? null;
  const typeL2Options = (sourceL1?.children ?? [])
    .filter((row) => row.isActive && !row.isSystem)
    .map((row) => ({ value: String(row.id), label: row.name }));
  const selectedTypeL2 = sourceL1?.children.find(
    (row) => String(row.id) === form.typeL2Id
  );
  // 价格链路与净料同构，唯一真源在 lib/shared/seasoning-spec.ts
  const prices = useMemo(
    () =>
      deriveSeasoningProductPrices({
        yieldRate: Number(form.yieldRate),
        processingFeePerJin:
          form.processingFeePerJin === ""
            ? null
            : Number(form.processingFeePerJin),
        grossMarginRate:
          form.grossMarginRate === "" ? null : Number(form.grossMarginRate),
        packageSpec: Number(form.packageSpec),
        sourceIngredient: { pricePerJin: source.pricePerJin ?? null },
      }),
    [
      form.yieldRate,
      form.processingFeePerJin,
      form.grossMarginRate,
      form.packageSpec,
      source.pricePerJin,
    ]
  );

  const sectionClassName = "p-4 sm:p-4 [&>div:last-child]:gap-3";

  return (
    <div className="space-y-4">
      <FormSection cols={2} className={sectionClassName}>
        <FormField
          label="调料名称"
          required
          readOnly={viewMode}
          error={errors?.name}
          hint={`默认沿用来源${sourceLabel}名称；同一来源的不同规格调料以此区分`}
        >
          {viewMode ? (
            <ReadOnlyValue value={form.name} emphasis />
          ) : (
            <BusinessFieldInput
              value={form.name}
              onChange={(e) => onChange("name", e.target.value)}
              placeholder="如 蒸鱼双椒酱"
              className="h-11 text-base px-4"
            />
          )}
        </FormField>
        <FormField
          label={source.kind === "spice" ? "香料分类" : "调料分类"}
          required
          readOnly={viewMode}
          error={errors?.typeL2Id}
          hint={
            sourceL1
              ? `来源一级分类：${sourceL1.name}`
              : "来源尚未设置一级分类，请先完善来源档案"
          }
        >
          {viewMode ? (
            <ReadOnlyValue value={selectedTypeL2?.name || "—"} />
          ) : typeL2Options.length > 0 ? (
            <SelectField
              value={form.typeL2Id}
              onChange={(value) => onChange("typeL2Id", value)}
              options={typeL2Options}
              placeholder="选择二级分类"
            />
          ) : (
            <ReadOnlyValue
              value={
                sourceL1
                  ? "该一级分类尚未配置正式二级"
                  : "请先完善来源一级分类"
              }
            />
          )}
        </FormField>
      </FormSection>

      <FormLayout variant="workbench">
        <FormSection title="规格指标" cols={1} className={sectionClassName}>
          <FormField
            label="规格（g）"
            required
            readOnly={viewMode}
            optionalHint={false}
            labelClassName="text-primary"
            error={errors?.packageSpec}
            hint="标准包装装多少克；新建默认 500g，支持小数（如 1.5g）"
          >
            {viewMode ? (
              <ReadOnlyValue value={`${form.packageSpec}g`} numeric />
            ) : (
              <BusinessNumberInput
                min={0.01}
                step={0.01}
                value={form.packageSpec}
                onChange={(e) => onChange("packageSpec", e.target.value)}
                placeholder="如 500 或 1.5"
                className="h-11 text-base px-4"
                disabled={viewMode}
              />
            )}
          </FormField>
        </FormSection>

        <FormSection title="加工指标" cols={1} className={sectionClassName}>
          <FormField
            label="出成率（%）"
            required
            readOnly={viewMode}
            optionalHint={false}
            labelClassName="text-primary"
            error={errors?.yieldRate}
            hint="标准化分装的出成率；留空按 100 处理"
          >
            {viewMode ? (
              <ReadOnlyValue
                value={form.yieldRate !== "" ? `${form.yieldRate}%` : null}
                numeric
              />
            ) : (
              <BusinessNumberInput
                min={0.01}
                max={500}
                step="0.01"
                value={form.yieldRate}
                onChange={(e) => onChange("yieldRate", e.target.value)}
                placeholder="如 100"
                className="h-11 text-base px-4"
                disabled={viewMode}
              />
            )}
          </FormField>

          <FormField
            label="调料单价（元/斤）"
            readOnly={viewMode}
            optionalHint={false}
            error={errors?.unitPrice}
            hint={`根据来源${sourceLabel}当前每斤单价和出成率自动计算`}
          >
            <ReadOnlyValue
              value={
                prices.unitPrice != null
                  ? `¥${prices.unitPrice.toFixed(2)}`
                  : null
              }
              numeric
              emptyText="自动计算得出"
            />
          </FormField>

          <FormField
            label="封装加工费（元/斤）"
            readOnly={viewMode}
            optionalHint={false}
            error={errors?.processingFeePerJin}
            hint="封装环节每斤的加工成本，计入成本价；留空 = 0"
          >
            {viewMode ? (
              <ReadOnlyValue
                value={
                  prices.costPricePerJin != null && prices.unitPrice != null
                    ? `¥${(prices.costPricePerJin - prices.unitPrice).toFixed(2)}`
                    : null
                }
                numeric
              />
            ) : (
              <BusinessNumberInput
                min={0}
                step="0.01"
                value={form.processingFeePerJin}
                onChange={(e) => onChange("processingFeePerJin", e.target.value)}
                placeholder="留空 = 0"
                className="h-11 text-base px-4"
                disabled={viewMode}
              />
            )}
          </FormField>

          <FormField
            label="毛利率（%）"
            readOnly={viewMode}
            optionalHint={false}
            labelClassName="text-primary"
            error={errors?.grossMarginRate}
            hint="真毛利率口径：出库价 = 成本价 ÷ (1 - 毛利率/100)；默认 0"
          >
            {viewMode ? (
              <ReadOnlyValue value={`${form.grossMarginRate}%`} numeric />
            ) : (
              <BusinessNumberInput
                min={0}
                max={95}
                step="0.01"
                value={form.grossMarginRate}
                onChange={(e) => onChange("grossMarginRate", e.target.value)}
                placeholder="0"
                className="h-11 text-base px-4"
                disabled={viewMode}
                onBlur={() => {
                  if (form.grossMarginRate === "") {
                    onChange("grossMarginRate", "0");
                  }
                }}
              />
            )}
          </FormField>
        </FormSection>

        <FormSection title="价格指标" cols={1} className={sectionClassName}>
          <FormField
            label="成本价（元/斤）"
            readOnly={viewMode}
            optionalHint={false}
            hint="= 调料单价 + 封装加工费"
          >
            <ReadOnlyValue
              value={
                prices.costPricePerJin != null
                  ? `¥${prices.costPricePerJin.toFixed(2)}`
                  : null
              }
              numeric
              emptyText="自动计算得出"
            />
          </FormField>

          <FormField
            label="出库价（元/斤）"
            readOnly={viewMode}
            optionalHint={false}
            hint="= 成本价 ÷ (1 - 毛利率/100)，真毛利率口径；菜品 BOM 按克计价用它"
          >
            <ReadOnlyValue
              value={
                prices.outPricePerJin != null
                  ? `¥${prices.outPricePerJin.toFixed(2)}`
                  : null
              }
              numeric
              emptyText="自动计算得出"
            />
          </FormField>

          <FormField
            label="标准规格价（元/份）"
            readOnly={viewMode}
            optionalHint={false}
            hint="= 出库价 × 规格 ÷ 500，即每个标准包装的出库价"
          >
            <ReadOnlyValue
              value={
                prices.standardPackagePrice != null
                  ? `¥${prices.standardPackagePrice.toFixed(2)}`
                  : null
              }
              numeric
              emphasis
              emptyText="自动计算得出"
            />
          </FormField>
        </FormSection>
      </FormLayout>
    </div>
  );
}
