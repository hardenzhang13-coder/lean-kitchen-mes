"use client";

import { useMemo } from "react";
import { toast } from "sonner";
import type {
  CategoryL1,
  NetIngredientFormData,
  RawIngredientOption,
} from "@/app/components/ingredients/net-ingredient-form-fields";
import { useRecordForm } from "@/app/components/ui/use-record-form";
import { calcNetUnitPrice } from "@/lib/shared/spec-parser";
import { apiFetch } from "@/lib/client/api";

export type NetIngredientFormInitialData = {
  id?: number;
  name?: string | null;
  packageSpec?: number | null;
  packageMaterial?: string | null;
  packageSize?: string | null;
  processingFeePerJin?: number | null;
  yieldRate?: number | null;
  unitPrice?: number | string | null;
  grossMarginRate?: number | null;
  /** 份量（小碗菜 / 社区口径） */
  portion?: string | null;
  sourceIngredientId?: number | null;
  l2Code?: string | null;
  l3Code?: string | null;
};

type UseNetIngredientFormOptions = {
  active: boolean;
  initialData?: NetIngredientFormInitialData | null;
  categories: CategoryL1[];
  rawIngredients?: RawIngredientOption[];
  sourcePricePerJin?: number | null;
  onSaved: () => void;
};

function findParentL1(categories: CategoryL1[], l2Code?: string | null) {
  if (!l2Code) return undefined;
  return categories.find((category) =>
    category.children.some((child) => child.code === l2Code)
  );
}

function buildForm(
  initialData: NetIngredientFormInitialData | null | undefined,
  categories: CategoryL1[]
): NetIngredientFormData {
  const parentL1 = findParentL1(categories, initialData?.l2Code);

  return {
    name: initialData?.name || "",
    l1Code: parentL1?.code || "",
    l2Code: initialData?.l2Code || "",
    l3Code: initialData?.l3Code || "",
    sourceIngredientId:
      initialData?.sourceIngredientId != null
        ? String(initialData.sourceIngredientId)
        : "",
    packageSpec:
      initialData?.packageSpec != null ? String(initialData.packageSpec) : "",
    packageMaterial: initialData?.packageMaterial || "",
    packageSize: initialData?.packageSize || "",
    processingFeePerJin:
      initialData?.processingFeePerJin != null
        ? String(initialData.processingFeePerJin)
        : "",
    yieldRate:
      initialData?.yieldRate != null ? String(initialData.yieldRate) : "",
    unitPrice:
      initialData?.unitPrice != null ? String(initialData.unitPrice) : "",
    grossMarginRate:
      initialData?.grossMarginRate != null
        ? String(initialData.grossMarginRate)
        : "0",
    portion: initialData?.portion || "",
  };
}

function validateNetIngredientForm(
  form: NetIngredientFormData,
  sourcePricePerJin: number | null
) {
  const next: Record<string, string> = {};

  if (!form.name.trim()) next.name = "净料名称不能为空";
  if (!form.l2Code) next.l2Code = "请选择二级分类";
  if (!form.sourceIngredientId) next.sourceIngredientId = "请选择来源食材";

  const yieldRate = Number(form.yieldRate);
  if (!form.yieldRate || yieldRate <= 0 || yieldRate > 500) {
    next.yieldRate =
      "出成率必须在 0.01-500 之间（上浆/挂糊类可超过 100）";
  }

  const packageSpec = Number(form.packageSpec);
  if (!form.packageSpec || !Number.isFinite(packageSpec) || packageSpec <= 0) {
    next.packageSpec = "请填写有效的包装规格（g）";
  } else if (Math.abs(packageSpec * 100 - Math.round(packageSpec * 100)) > 1e-8) {
    next.packageSpec = "规格最多保留两位小数";
  }

  if (!form.packageMaterial.trim()) {
    next.packageMaterial = "请选择包装名称";
  }
  if (!form.packageSize.trim()) {
    next.packageSize = "请选择包装尺寸";
  }

  if (
    form.processingFeePerJin &&
    Number(form.processingFeePerJin) < 0
  ) {
    next.processingFeePerJin = "封装加工费不能为负数";
  }

  if (
    form.grossMarginRate !== "" &&
    (Number.isNaN(Number(form.grossMarginRate)) ||
      Number(form.grossMarginRate) < 0 ||
      Number(form.grossMarginRate) >= 100)
  ) {
    next.grossMarginRate = "毛利率必须在 0-95 之间";
  }

  const unitPrice = calcNetUnitPrice({
    pricePerJin: sourcePricePerJin,
    yieldRate,
  });
  if (unitPrice == null) {
    next.unitPrice = "来源食材缺少每斤单价，无法计算净料单价";
  }

  return next;
}

/**
 * 净料编辑共用的表单状态与提交口径。
 * 新增和转净料仍由 NetIngredientFormDialog 负责来源选择与自动换算。
 */
export function useNetIngredientForm({
  active,
  initialData,
  categories,
  rawIngredients = [],
  sourcePricePerJin,
  onSaved,
}: UseNetIngredientFormOptions) {
  const initialValues = useMemo(
    () => buildForm(initialData, categories),
    [categories, initialData]
  );
  const resolvedSourcePrice = useMemo(() => {
    if (sourcePricePerJin != null) return sourcePricePerJin;
    const source = rawIngredients.find(
      (item) => String(item.id) === String(initialData?.sourceIngredientId)
    );
    return source?.pricePerJin != null ? Number(source.pricePerJin) : null;
  }, [initialData?.sourceIngredientId, rawIngredients, sourcePricePerJin]);

  const resetKey = [
    initialData?.id ?? "new",
    initialData?.name ?? "",
    initialData?.l2Code ?? "",
    initialData?.l3Code ?? "",
    initialData?.sourceIngredientId ?? "",
    initialData?.packageSpec ?? "",
    initialData?.packageMaterial ?? "",
    initialData?.packageSize ?? "",
    initialData?.processingFeePerJin ?? "",
    initialData?.yieldRate ?? "",
    initialData?.unitPrice ?? "",
    initialData?.grossMarginRate ?? "",
    initialData?.portion ?? "",
  ].join("\u0001");

  const submit = async (form: NetIngredientFormData) => {
    if (!initialData?.id) {
      toast.error("缺少待编辑记录");
      return false;
    }

    try {
      const payload = {
        name: form.name.trim(),
        l2Code: form.l2Code,
        l3Code: form.l3Code || null,
        sourceIngredientId: Number(form.sourceIngredientId),
        yieldRate: Number(form.yieldRate),
        packageSpec: Number(form.packageSpec),
        packageMaterial: form.packageMaterial.trim() || null,
        packageSize: form.packageSize.trim() || null,
        processingFeePerJin: form.processingFeePerJin
          ? Number(form.processingFeePerJin)
          : null,
        grossMarginRate:
          form.grossMarginRate !== ""
            ? Number(form.grossMarginRate)
            : 0,
        // 份量：留空 = 清空（存量档案允许无份量）
        portion: form.portion || null,
      };

      const response = await apiFetch(
        `/api/net-ingredients/${initialData.id}`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );
      const data: unknown = await response.json();

      if (!response.ok) {
        const message =
          typeof data === "object" &&
          data !== null &&
          "error" in data &&
          typeof data.error === "string"
            ? data.error
            : "更新失败";
        toast.error(message);
        return false;
      }

      toast.success("更新成功");
      onSaved();
      return true;
    } catch {
      toast.error("更新出错");
      return false;
    }
  };

  const formState = useRecordForm({
    active,
    resetKey,
    initialValues,
    validate: (values) =>
      validateNetIngredientForm(values, resolvedSourcePrice),
    onSubmit: submit,
  });

  return {
    ...formState,
    handleChange: (
      field: keyof NetIngredientFormData,
      value: string
    ) => {
      formState.setField(field, value);
      if (field === "l1Code") {
        formState.setField("l2Code", "");
        formState.setField("l3Code", "");
      }
      if (field === "l2Code") {
        formState.setField("l3Code", "");
      }
    },
  };
}
