"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import type {
  CategoryL1,
  IngredientFormData,
  Unit,
} from "@/app/components/ingredients/ingredient-form-fields";
import {
  type RecordFormErrors,
  useRecordForm,
} from "@/app/components/ui/use-record-form";
import { calcPricePerJin, getDefaultSpec } from "@/lib/shared/spec-parser";
import { buildJinFactors } from "@/lib/shared/unit-conversion";
import { apiFetch } from "@/lib/client/api";

export type IngredientFormInitialData = {
  id?: number;
  code?: string;
  name?: string;
  l2Code?: string;
  l3Code?: string | null;
  alias?: string | null;
  typeL1Id?: number | null;
  purchaseSpec?: string | null;
  purchaseUnit?: string | null;
  stockUnit?: string | null;
  unitsPerPurchase?: number | null;
  latestRefPrice?: number | null;
  pricePerJin?: number | null;
  yieldRate?: number | null;
  defaultSupplierId?: number | null;
};

export type SavedIngredientRecord = {
  id: number;
  name: string;
  alias?: string | null;
  l2Code?: string | null;
  l3Code?: string | null;
  seasoningType?: string | null;
  typeL1Id?: number | null;
  typeL1Name?: string | null;
  purchaseSpec?: string | null;
  purchaseUnit?: string | null;
  stockUnit?: string | null;
  unitsPerPurchase?: number | null;
  latestRefPrice?: number | null;
  pricePerJin?: number | null;
  yieldRate?: number | null;
  defaultSupplierId?: number | null;
};

type UseIngredientFormOptions = {
  active: boolean;
  autoCalculate?: boolean;
  initialData?: IngredientFormInitialData | null;
  categories: CategoryL1[];
  units: Unit[];
  mode: "ingredient" | "seasoning" | "spice" | "auto";
  /** 保存成功回调：continued = true 表示走「保存并继续添加」，弹窗保持打开 */
  onSaved: (data: SavedIngredientRecord, continued: boolean) => void;
};

/** 表单 mode → Ingredient.kind：seasoning/spice 各自独立域，其余归食材 */
function kindForMode(mode: UseIngredientFormOptions["mode"]): "food" | "seasoning" | "spice" {
  return mode === "seasoning" ? "seasoning" : mode === "spice" ? "spice" : "food";
}

/** mode 中文标签（校验文案用） */
const MODE_LABELS: Record<string, string> = {
  ingredient: "食材",
  seasoning: "调味品",
  spice: "香料",
  auto: "食材",
};

function findParentL1(categories: CategoryL1[], l2Code?: string) {
  if (!l2Code) return undefined;
  return categories.find((category) =>
    category.children.some((child) => child.code === l2Code)
  );
}

function buildForm(
  initialData: IngredientFormInitialData | null | undefined,
  categories: CategoryL1[],
  mode: UseIngredientFormOptions["mode"]
): IngredientFormData {
  const parentL1 = findParentL1(categories, initialData?.l2Code);
  const isCreate = !initialData?.id && mode !== "seasoning" && mode !== "spice";

  return {
    name: initialData?.name || "",
    l1Code: parentL1?.code || "",
    l2Code: initialData?.l2Code || "",
    l3Code: initialData?.l3Code || "",
    alias: initialData?.alias || "",
    typeL1Id:
      initialData?.typeL1Id != null ? String(initialData.typeL1Id) : "",
    purchaseSpec: initialData?.purchaseSpec || (isCreate ? "散称" : ""),
    purchaseUnit: initialData?.purchaseUnit || (isCreate ? "斤" : ""),
    unitsPerPurchase:
      initialData?.unitsPerPurchase != null
        ? String(initialData.unitsPerPurchase)
        : "1",
    latestRefPrice:
      initialData?.latestRefPrice != null
        ? String(initialData.latestRefPrice)
        : "",
    pricePerJin:
      initialData?.pricePerJin != null ? String(initialData.pricePerJin) : "",
    yieldRate:
      initialData?.yieldRate != null ? String(initialData.yieldRate) : "",
    stockUnit: initialData?.stockUnit || (isCreate ? "斤" : ""),
    defaultSupplierId:
      initialData?.defaultSupplierId != null
        ? String(initialData.defaultSupplierId)
        : "",
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function readNullableNumber(
  value: unknown,
  fallback: number | null
): number | null {
  if (value == null || value === "") return fallback;
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function readString(value: unknown, fallback: string): string {
  return typeof value === "string" ? value : fallback;
}

function validateIngredientForm(
  form: IngredientFormData,
  categories: CategoryL1[],
  mode: UseIngredientFormOptions["mode"]
): RecordFormErrors {
  const next: RecordFormErrors = {};
  // 调味品/香料独立体系不挂食材分类：跳过分类必填
  const isTyped = mode === "seasoning" || mode === "spice";

  if (!form.name.trim()) next.name = "名称不能为空";
  if (!isTyped) {
    if (!form.l1Code) next.l1Code = "请选择一级分类";
    if (!form.l2Code) next.l2Code = "请选择二级分类";
  }
  if (isTyped && !form.alias.trim()) {
    next.alias = `${MODE_LABELS[mode]}必须填写商品名称`;
  }
  if (isTyped && !form.typeL1Id) {
    next.typeL1Id = "请选择一级分类";
  }
  if (!form.purchaseSpec.trim()) {
    next.purchaseSpec = "采购规格不能为空";
  }
  if (!form.purchaseUnit.trim()) {
    next.purchaseUnit = "请选择采购单位";
  }
  if (!form.stockUnit.trim()) {
    next.stockUnit = "请选择入库单位";
  }

  const unitsPerPurchase = Number(form.unitsPerPurchase);
  if (
    !form.unitsPerPurchase ||
    !Number.isInteger(unitsPerPurchase) ||
    unitsPerPurchase < 1
  ) {
    next.unitsPerPurchase = "请填写有效的入库数量（正整数）";
  }

  if (
    form.latestRefPrice &&
    (!Number.isFinite(Number(form.latestRefPrice)) ||
      Number(form.latestRefPrice) < 0)
  ) {
    next.latestRefPrice = "最新参照单价不能为负数";
  }
  if (
    form.pricePerJin &&
    (!Number.isFinite(Number(form.pricePerJin)) ||
      Number(form.pricePerJin) < 0)
  ) {
    next.pricePerJin = "每斤单价不能为负数";
  }
  if (
    form.yieldRate &&
    (!Number.isFinite(Number(form.yieldRate)) ||
      Number(form.yieldRate) < 0.01 ||
      Number(form.yieldRate) > 500)
  ) {
    next.yieldRate = "出成率需在 0.01–500 之间";
  }

  return next;
}

export function useIngredientForm({
  active,
  autoCalculate = true,
  initialData,
  categories,
  units,
  mode,
  onSaved,
}: UseIngredientFormOptions) {
  const [pricePerJinDirty, setPricePerJinDirty] = useState(false);
  /** 最近一次保存成功的记录：供 onSaved 回调回传给调用方 */
  const savedRef = useRef<SavedIngredientRecord | null>(null);

  const initialValues = buildForm(initialData, categories, mode);
  const categorySignature = categories
    .map(
      (category) =>
        `${category.code}:${category.children.map((child) => child.code).join(",")}`
    )
    .join("|");
  const resetKey = [
    mode,
    initialData?.id ?? "new",
    initialData?.name ?? "",
    initialData?.l2Code ?? "",
    initialData?.l3Code ?? "",
    initialData?.alias ?? "",
    initialData?.typeL1Id ?? "",
    initialData?.purchaseSpec ?? "",
    initialData?.purchaseUnit ?? "",
    initialData?.stockUnit ?? "",
    initialData?.unitsPerPurchase ?? "",
    initialData?.latestRefPrice ?? "",
    initialData?.pricePerJin ?? "",
    initialData?.yieldRate ?? "",
    initialData?.defaultSupplierId ?? "",
    categorySignature,
  ].join("\u0001");

  const jinFactors = useMemo(() => {
    const factors = buildJinFactors(units);
    return Object.keys(factors).length > 0 ? factors : undefined;
  }, [units]);

  const submitIngredient = async (
    form: IngredientFormData
  ): Promise<boolean> => {
    let nameExists = false;
    try {
      const duplicateResponse = await apiFetch(
        `/api/ingredients/check-name?name=${encodeURIComponent(form.name.trim())}` +
          (initialData?.id ? `&excludeId=${initialData.id}` : "")
      );
      if (duplicateResponse.status !== 401) {
        const duplicateData: unknown = await duplicateResponse.json();
        nameExists =
          isRecord(duplicateData) && Boolean(duplicateData.exists);
      }
    } catch {
      toast.error("网络异常，请检查网络后重试");
      return false;
    }

    if (nameExists) {
      toast.error(`${MODE_LABELS[mode]}名称已存在`);
      return false;
    }

    try {
      const latestRefPrice = form.latestRefPrice
        ? Number(form.latestRefPrice)
        : null;
      const pricePerJin = form.pricePerJin
        ? Number(form.pricePerJin)
        : null;
      const purchaseSpec =
        form.purchaseSpec.trim() || getDefaultSpec(form.stockUnit);
      const kind = kindForMode(mode);
      const isTyped = kind !== "food";
      const payload = {
        name: form.name.trim(),
        // 更新时传空字符串才能清空已有品牌；API 会把空字符串落为 null
        alias: form.alias.trim(),
        // 大类边界：食材必须带二级分类（food 域）、三级可选；调味品/香料不挂分类树
        // （归类走各自类型字典），恒提交 null
        kind,
        l2Code: isTyped ? null : form.l2Code || null,
        l3Code: isTyped ? null : form.l3Code || null,
        // 调味品/香料原材料只归属一级分类。
        typeL1Id: isTyped ? Number(form.typeL1Id) : null,
        purchaseSpec,
        purchaseUnit: form.purchaseUnit,
        stockUnit: form.stockUnit,
        unitsPerPurchase: Number(form.unitsPerPurchase) || 1,
        ...(latestRefPrice != null && { latestRefPrice }),
        ...(pricePerJin != null && { pricePerJin }),
        // 出成率：建档默认值，转化时预填；传 null 可清空
        yieldRate: form.yieldRate ? Number(form.yieldRate) : null,
        defaultSupplierId: form.defaultSupplierId
          ? Number(form.defaultSupplierId)
          : null,
      };

      const response = await apiFetch(
        initialData?.id
          ? `/api/ingredients/${initialData.id}`
          : "/api/ingredients",
        {
          method: initialData?.id ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );

      const responseData: unknown = await response.json();
      if (!response.ok) {
        const message =
          isRecord(responseData) &&
          (typeof responseData.error === "string" ||
            typeof responseData.message === "string")
            ? String(responseData.error || responseData.message)
            : "保存失败";
        toast.error(message);
        return false;
      }

      const source =
        isRecord(responseData) && isRecord(responseData.data)
          ? responseData.data
          : responseData;
      const record = isRecord(source) ? source : {};
      const typeRelation = isRecord(record.ingredientTypeL1)
        ? record.ingredientTypeL1
        : null;
      const saved: SavedIngredientRecord = {
        id: Number(record.id),
        name: readString(record.name, form.name.trim()),
        alias: typeof record.alias === "string" ? record.alias : null,
        l2Code:
          typeof record.l2Code === "string"
            ? record.l2Code
            : (form.l2Code || null),
        l3Code:
          typeof record.l3Code === "string"
            ? record.l3Code
            : (form.l3Code || null),
        seasoningType:
          typeRelation && typeof typeRelation.name === "string"
            ? typeRelation.name
            : typeof record.seasoningType === "string"
              ? record.seasoningType
              : null,
        typeL1Id:
          typeRelation && Number.isFinite(Number(typeRelation.id))
            ? Number(typeRelation.id)
            : form.typeL1Id
              ? Number(form.typeL1Id)
              : null,
        typeL1Name:
          typeRelation && typeof typeRelation.name === "string"
            ? typeRelation.name
            : null,
        purchaseSpec:
          typeof record.purchaseSpec === "string"
            ? record.purchaseSpec
            : purchaseSpec,
        purchaseUnit:
          typeof record.purchaseUnit === "string"
            ? record.purchaseUnit
            : form.purchaseUnit,
        stockUnit:
          typeof record.stockUnit === "string"
            ? record.stockUnit
            : form.stockUnit,
        unitsPerPurchase: readNullableNumber(
          record.unitsPerPurchase,
          Number(form.unitsPerPurchase) || 1
        ),
        latestRefPrice: readNullableNumber(
          record.latestRefPrice,
          latestRefPrice
        ),
        pricePerJin: readNullableNumber(record.pricePerJin, pricePerJin),
        yieldRate: readNullableNumber(
          record.yieldRate,
          form.yieldRate ? Number(form.yieldRate) : null
        ),
        defaultSupplierId: readNullableNumber(
          record.defaultSupplierId,
          form.defaultSupplierId ? Number(form.defaultSupplierId) : null
        ),
      };

      if (!Number.isFinite(saved.id)) {
        toast.error("保存成功，但返回数据异常，请刷新后确认");
        return false;
      }

      // 记录最近一次保存成功的档案，供 onSaved 回传给调用方
      savedRef.current = saved;
      return true;
    } catch {
      toast.error("保存出错");
      return false;
    }
  };

  const {
    form,
    setForm,
    errors,
    isDirty,
    submitting,
    setField,
    resetForm,
    submit,
    submitContinue,
  } = useRecordForm({
    active,
    resetKey,
    initialValues,
    validate: (values) => validateIngredientForm(values, categories, mode),
    onSubmit: submitIngredient,
    // 连续录入策略由 useRecordForm 统一处理：清空可重复录入字段，保留分类与单位
    clearOnContinue: [
      "name",
      "alias",
      "latestRefPrice",
      "pricePerJin",
      "yieldRate",
      "defaultSupplierId",
    ],
    onSaved: (_values, continued) => {
      const saved = savedRef.current;
      if (!saved) return;
      if (continued) {
        setPricePerJinDirty(false);
        toast.success("已保存，可继续添加下一条");
      } else {
        toast.success(initialData?.id ? "更新成功" : "创建成功");
      }
      onSaved(saved, continued);
    },
    onReset: () => {
      setPricePerJinDirty(false);
    },
  });

  useEffect(() => {
    if (!active || !autoCalculate || pricePerJinDirty) return;
    const jin = calcPricePerJin(
      form.latestRefPrice ? Number(form.latestRefPrice) : null,
      form.purchaseSpec,
      jinFactors,
      form.purchaseUnit
    );
    if (jin != null && String(jin) !== form.pricePerJin) {
      setForm((previous) => ({ ...previous, pricePerJin: String(jin) }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    active,
    autoCalculate,
    form.purchaseSpec,
    form.latestRefPrice,
    form.purchaseUnit,
    jinFactors,
    pricePerJinDirty,
  ]);

  const handleChange = (
    field: keyof IngredientFormData,
    value: string
  ) => {
    setField(field, value);
    if (field === "pricePerJin") setPricePerJinDirty(true);
  };

  return {
    form,
    errors,
    submitting,
    isDirty,
    handleChange,
    submit,
    submitContinue,
    resetForm,
  };
}
