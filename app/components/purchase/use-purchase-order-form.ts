"use client";

import { useCallback, useMemo } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { useRecordForm } from "@/app/components/ui/use-record-form";
import { apiPatch, apiPost } from "@/lib/client/api";
import { buildGramFactors } from "@/lib/shared/unit-conversion";
import { resolvePurchaseSpec } from "@/lib/shared/spec-parser";
import { toDateInputValue } from "@/lib/shared/date-format";
import { getErrorMessage } from "@/lib/shared/error-utils";
import type { PurchaseCategory } from "@/lib/shared/purchase";
import type { PurchaseIngredientOption } from "./ingredient-picker-dialog";
import type { PurchaseDraftItem } from "./purchase-order-items-table";
import type { PurchaseOrder } from "./purchase-types";

type UnitOption = { id: number; name: string; gramsPerUnit?: number | string | null };

const createTempId = () => {
  try {
    return globalThis.crypto?.randomUUID?.() ??
      `purchase-item-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  } catch {
    return `purchase-item-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  }
};

export type PurchaseOrderFormValues = {
  purchaseDate: string;
  storeId: string;
  supplierId: string;
  documentNo: string;
  purchaserName: string;
  payerName: string;
  remark: string;
  items: PurchaseDraftItem[];
};

const emptyItem = (): PurchaseDraftItem => ({
  tempId: createTempId(),
  ingredientId: 0,
  ingredientName: "",
  ingredientKind: "food",
  ingredientCategory: null,
  brand: null,
  expenseCategory: "每日鲜采",
  spec: "",
  qty: 0,
  purchaseUnit: "斤",
  unitPrice: 0,
  amount: 0,
  stockUnit: "斤",
  stockQtyPerPurchase: null,
  stockQty: null,
  gramsPerStockUnit: null,
  totalGrams: null,
  conversionNote: null,
  remark: null,
  sortOrder: 0,
  isRefPricePrefilled: false,
  refPrice: null,
});

export function purchaseDraftItemFromIngredient(ingredient: PurchaseIngredientOption): PurchaseDraftItem {
  const category: PurchaseCategory = ingredient.kind === "food" ? "每日鲜采" : "调味品";
  const rawPrice = Number(ingredient.latestRefPrice || 0);
  const unitPrice = Number.isFinite(rawPrice) && rawPrice > 0 ? rawPrice : 0;
  return {
    ...emptyItem(),
    ingredientId: ingredient.id,
    ingredientName: ingredient.name,
    ingredientKind: ingredient.kind,
    ingredientCategory: ingredient.kind === "food" ? ingredient.l2Code : ingredient.ingredientTypeL1?.name ?? null,
    expenseCategory: category,
    spec: ingredient.purchaseSpec || "",
    purchaseUnit: ingredient.purchaseUnit || "斤",
    stockUnit: ingredient.stockUnit || "斤",
    unitPrice,
    isRefPricePrefilled: unitPrice > 0,
    refPrice: unitPrice > 0 ? unitPrice : null,
  };
}

export function usePurchaseOrderForm(order: PurchaseOrder | undefined, units: UnitOption[]) {
  const router = useRouter();
  const gramFactors = useMemo(() => buildGramFactors(units), [units]);
  const initialValues = useMemo<PurchaseOrderFormValues>(() => ({
    purchaseDate: order?.purchaseDate.slice(0, 10) ?? toDateInputValue(new Date()),
    storeId: order ? String(order.storeId) : "",
    supplierId: order?.supplierId ? String(order.supplierId) : "",
    documentNo: order?.documentNo ?? "",
    purchaserName: order?.purchaserName ?? "",
    payerName: order?.payerName ?? "",
    remark: order?.remark ?? "",
    items: order?.items.map((item, index) => ({
      ...item,
      tempId: createTempId(),
      sortOrder: index,
      isRefPricePrefilled: false,
      refPrice: null,
    })) ?? [],
  }), [order]);

  const validate = useCallback((values: PurchaseOrderFormValues) => {
    const errors: Record<string, string> = {};
    if (!values.purchaseDate) errors.purchaseDate = "请选择采购日期";
    if (!values.storeId) errors.storeId = "请选择门店";
    if (!values.supplierId) errors.supplierId = "请选择供应商";
    if (values.items.length === 0) errors.items = "请至少添加一条采购明细";
    for (const item of values.items) {
      const itemKey = `item:${item.tempId}`;
      if (!item.ingredientId) {
        errors[itemKey] = "请选择原料";
      } else if (!(item.qty > 0)) {
        errors[itemKey] = "请填写大于 0 的采购数量";
      } else {
        const conversion = resolvePurchaseSpec({
          spec: item.spec,
          purchaseUnit: item.purchaseUnit,
          stockUnit: item.stockUnit,
          gramFactors,
        });
        if (conversion.stockQtyPerPurchase == null) errors[itemKey] = conversion.note;
      }
    }
    return errors;
  }, [gramFactors]);

  const onSubmit = useCallback(async (values: PurchaseOrderFormValues) => {
    const payload = {
      purchaseDate: values.purchaseDate,
      storeId: Number(values.storeId),
      supplierId: Number(values.supplierId),
      documentNo: values.documentNo,
      purchaserName: values.purchaserName,
      payerName: values.payerName,
      remark: values.remark,
      items: values.items.map((item) => ({
        ingredientId: item.ingredientId,
        expenseCategory: item.expenseCategory,
        qty: item.qty,
        unitPrice: item.unitPrice,
        amount: item.amount,
      })),
      ...(order ? { version: order.version } : {}),
    };
    try {
      await (order
        ? apiPatch<PurchaseOrder>(`/api/purchase-orders/${order.id}`, payload)
        : apiPost<PurchaseOrder>("/api/purchase-orders", payload));
      toast.success(order ? "采购单已更新" : "采购单已保存");
      return true;
    } catch (error) {
      toast.error(getErrorMessage(error));
      return false;
    }
  }, [order]);

  const form = useRecordForm<PurchaseOrderFormValues>({
    active: true,
    resetKey: order ? String(order.id) : "new",
    initialValues,
    validate,
    onSubmit,
    // 连续录入时保留采购人、付款人、门店、供应商和采购日期，只清送货单号与备注
    clearOnContinue: ["documentNo", "remark"],
  });

  const { setForm, setErrors, setField } = form;

  const patchItem = useCallback((tempId: string, patch: Partial<PurchaseDraftItem>) => {
    setForm((previous) => ({
      ...previous,
      items: previous.items.map((item) => {
        if (item.tempId !== tempId) return item;
        const next = { ...item, ...patch };
        if (patch.unitPrice != null || patch.amount != null) {
          next.isRefPricePrefilled = false;
        }
        if (patch.qty != null || patch.unitPrice != null) {
          next.amount = Math.round((Number(next.qty || 0) * Number(next.unitPrice || 0)) * 100) / 100;
        }
        if (patch.amount != null && Number(next.qty) > 0) {
          next.unitPrice = Math.round((Number(next.amount || 0) / Number(next.qty)) * 10000) / 10000;
        }
        const conversion = resolvePurchaseSpec({
          spec: next.spec,
          purchaseUnit: next.purchaseUnit,
          stockUnit: next.stockUnit,
          gramFactors,
        });
        next.stockUnit = conversion.stockUnit;
        next.stockQtyPerPurchase = conversion.stockQtyPerPurchase;
        next.stockQty = conversion.stockQtyPerPurchase != null ? Number(next.qty) * conversion.stockQtyPerPurchase : null;
        next.gramsPerStockUnit = conversion.gramsPerStockUnit;
        next.totalGrams = next.stockQty != null && conversion.gramsPerStockUnit != null ? next.stockQty * conversion.gramsPerStockUnit : null;
        next.conversionNote = conversion.note;
        return next;
      }),
    }));
    setErrors((previous) => {
      const itemKey = `item:${tempId}`;
      if (!previous[itemKey] && !previous.items) return previous;
      const next = { ...previous };
      delete next[itemKey];
      delete next.items;
      return next;
    });
  }, [setForm, setErrors, gramFactors]);

  const addIngredients = useCallback((ingredients: PurchaseIngredientOption[]) => {
    const existing = new Set(form.form.items.map((item) => item.ingredientId));
    const additions = ingredients
      .filter((ingredient) => !existing.has(ingredient.id))
      .map(purchaseDraftItemFromIngredient);
    if (additions.length > 0) {
      setField("items", [...form.form.items, ...additions]);
    }
    return {
      addedCount: additions.length,
      firstAddedTempId: additions[0]?.tempId ?? null,
    };
  }, [form.form.items, setField]);

  const restoreItem = useCallback((item: PurchaseDraftItem, index: number) => {
    setForm((previous) => {
      if (previous.items.some((existing) => existing.tempId === item.tempId)) {
        return previous;
      }
      const nextItems = [...previous.items];
      const insertAt = Math.min(Math.max(index, 0), nextItems.length);
      nextItems.splice(insertAt, 0, item);
      return { ...previous, items: nextItems };
    });
  }, [setForm]);

  const removeItem = useCallback((tempId: string) => {
    const index = form.form.items.findIndex((item) => item.tempId === tempId);
    if (index === -1) return null;
    const removed = form.form.items[index];
    setField("items", form.form.items.filter((item) => item.tempId !== tempId));
    setErrors((previous) => {
      const itemKey = `item:${tempId}`;
      if (!previous[itemKey]) return previous;
      const next = { ...previous };
      delete next[itemKey];
      return next;
    });
    toast(`已删除明细「${removed.ingredientName}」`, {
      duration: 5000,
      action: {
        label: "撤销",
        onClick: () => restoreItem(removed, index),
      },
    });
    return { removed, index };
  }, [form.form.items, restoreItem, setErrors, setField]);

  const submit = useCallback(async (continueNew: boolean) => {
    const validationErrors = validate(form.form);
    const errorMessages = Object.values(validationErrors).filter(Boolean);
    if (errorMessages.length > 0) {
      setErrors(validationErrors);
      toast.error(
        errorMessages.length > 1
          ? `${errorMessages[0]}（共 ${errorMessages.length} 项待完善）`
          : errorMessages[0]
      );
      return;
    }
    const success = continueNew ? await form.submitContinue() : await form.submit();
    if (success && continueNew) {
      setForm((previous) => ({ ...previous, items: [] }));
      setErrors({});
      toast.success("已保留门店、供应商与采购人，可继续录入下一张");
    }
    if (success && !continueNew) router.push("/purchases?tab=orders");
  }, [form, validate, setErrors, setForm, router]);

  return { ...form, patchItem, addIngredients, removeItem, restoreItem, submit };
}
