"use client";

import { useCallback, useMemo } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { useRecordForm } from "@/app/components/ui/use-record-form";
import { parseResponse } from "@/lib/client/api";
import { buildGramFactors } from "@/lib/shared/unit-conversion";
import { resolvePurchaseSpec } from "@/lib/shared/spec-parser";
import { toDateInputValue } from "@/lib/shared/date-format";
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
});

export function purchaseDraftItemFromIngredient(ingredient: PurchaseIngredientOption): PurchaseDraftItem {
  const category: PurchaseCategory = ingredient.kind === "food" ? "每日鲜采" : "调味品";
  const unitPrice = Number(ingredient.latestRefPrice || 0);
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
    items: order?.items.map((item, index) => ({ ...item, tempId: createTempId(), sortOrder: index })) ?? [],
  }), [order]);

  const validate = useCallback((values: PurchaseOrderFormValues) => {
    const errors: Record<string, string> = {};
    if (!values.storeId) errors.storeId = "请选择门店";
    if (!values.supplierId) errors.supplierId = "请选择供应商";
    if (values.items.length === 0) errors.items = "请至少添加一条采购明细";
    for (const [index, item] of values.items.entries()) {
      if (!item.ingredientId) errors[`item-${index}`] = "请选择原料";
      else if (!(item.qty > 0)) errors[`item-${index}`] = "数量必须大于 0";
      else {
        const conversion = resolvePurchaseSpec({
          spec: item.spec,
          purchaseUnit: item.purchaseUnit,
          stockUnit: item.stockUnit,
          gramFactors,
        });
        if (conversion.stockQtyPerPurchase == null) errors[`item-${index}`] = conversion.note;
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
      const result = await parseResponse<PurchaseOrder>(await fetch(order ? `/api/purchase-orders/${order.id}` : "/api/purchase-orders", {
        method: order ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      }));
      if (!result.success) {
        toast.error(result.error);
        return false;
      }
      toast.success(order ? "采购单已更新" : "采购单已保存");
      return true;
    } catch {
      toast.error(order ? "更新采购单失败" : "保存采购单失败");
      return false;
    }
  }, [order]);

  const form = useRecordForm<PurchaseOrderFormValues>({
    active: true,
    resetKey: order ? String(order.id) : "new",
    initialValues,
    validate,
    onSubmit,
    clearOnContinue: ["documentNo", "purchaserName", "payerName", "remark"],
  });

  const patchItem = useCallback((tempId: string, patch: Partial<PurchaseDraftItem>) => {
    form.setField("items", form.form.items.map((item) => {
      if (item.tempId !== tempId) return item;
      const next = { ...item, ...patch };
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
    }));
  }, [form, gramFactors]);

  const addIngredients = useCallback((ingredients: PurchaseIngredientOption[]) => {
    const existing = new Set(form.form.items.map((item) => item.ingredientId));
    const additions = ingredients
      .filter((ingredient) => !existing.has(ingredient.id))
      .map(purchaseDraftItemFromIngredient);
    form.setField("items", [...form.form.items, ...additions]);
    return additions.length;
  }, [form]);

  const submit = useCallback(async (continueNew: boolean) => {
    const errors = validate(form.form);
    if (Object.keys(errors).length > 0) {
      toast.error(Object.values(errors)[0]);
      return;
    }
    const success = continueNew ? await form.submitContinue() : await form.submit();
    if (success && continueNew) form.setField("items", []);
    if (success && !continueNew) router.push("/purchases?tab=orders");
  }, [form, validate, router]);

  return { ...form, patchItem, addIngredients, submit };
}
