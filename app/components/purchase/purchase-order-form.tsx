"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Download, Loader2, Plus, Save } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/app/components/ui/page-header";
import { PageShell } from "@/app/components/ui/page-shell";
import { FormField, FormSection } from "@/app/components/ui/form-field";
import { SkeuButton } from "@/app/components/ui/skeu-button";
import { Input, Textarea } from "@/app/components/ui/form-controls";
import { DatePicker } from "@/app/components/ui/date-picker";
import { SelectField } from "@/app/components/ui/select-field";
import { AppDialogContent } from "@/app/components/ui/app-dialog";
import { Dialog, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DiscardChangesDialog } from "@/app/components/ui/discard-changes-dialog";
import { useRecordGuard } from "@/app/components/ui/use-record-guard";
import { SupplierSelect } from "@/app/components/ingredients/supplier-select";
import { IngredientFormDialog, type CreatedIngredient } from "@/app/components/ingredients/ingredient-form-dialog";
import type { CategoryL1, IngredientFormMode, Unit } from "@/app/components/ingredients/ingredient-form-fields";
import { parseResponse } from "@/lib/client/api";
import { formatMoney } from "@/lib/shared/display-format";
import { PurchaseOrderItemsTable } from "./purchase-order-items-table";
import { IngredientPickerDialog, type PurchaseIngredientKind, type PurchaseIngredientOption } from "./ingredient-picker-dialog";
import { SupplierFillDialog } from "./supplier-fill-dialog";
import { usePurchaseOrderForm } from "./use-purchase-order-form";
import type { PurchaseOrder } from "./purchase-types";

type StoreOption = { id: number; name: string };

export function PurchaseOrderForm({ order }: { order?: PurchaseOrder }) {
  const router = useRouter();
  const [stores, setStores] = useState<StoreOption[]>([]);
  const [categories, setCategories] = useState<CategoryL1[]>([]);
  const [units, setUnits] = useState<Unit[]>([]);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [fillOpen, setFillOpen] = useState(false);
  const [ingredientCreateOpen, setIngredientCreateOpen] = useState(false);
  const [ingredientCreateKind, setIngredientCreateKind] = useState<IngredientFormMode>("ingredient");
  const [supplierCreateOpen, setSupplierCreateOpen] = useState(false);
  const [supplierSubmitting, setSupplierSubmitting] = useState(false);
  const [supplierDraft, setSupplierDraft] = useState({ name: "", contact: "", phone: "", remark: "" });
  const orderForm = usePurchaseOrderForm(order, units);
  const { form, setField, isDirty, submitting, patchItem, addIngredients, submit } = orderForm;
  const guard = useRecordGuard({
    open: true,
    isDirty,
    onDiscard: () => undefined,
    onClose: (nextOpen) => { if (!nextOpen) router.push("/purchases"); },
  });

  useEffect(() => {
    Promise.all([
      fetch("/api/stores?page=1&pageSize=100&activeOnly=1").then((res) => res.json()),
      fetch("/api/ingredient-categories?page=1&pageSize=100").then((res) => res.json()),
      fetch("/api/units?page=1&pageSize=100").then((res) => res.json()),
    ]).then(([storeJson, categoryJson, unitJson]) => {
      setStores(storeJson.data ?? []);
      setCategories(categoryJson.data ?? []);
      setUnits(unitJson.data ?? []);
    }).catch(() => toast.error("加载基础数据失败"));
  }, []);

  useEffect(() => {
    const handler = (event: BeforeUnloadEvent) => {
      if (!isDirty) return;
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [isDirty]);

  const selectIngredient = (ingredients: PurchaseIngredientOption[]) => {
    addIngredients(ingredients);
    setPickerOpen(false);
  };

  const openCreateIngredient = (kind: PurchaseIngredientKind) => {
    setIngredientCreateKind(kind === "food" ? "ingredient" : kind);
    setPickerOpen(false);
    setIngredientCreateOpen(true);
  };

  const handleIngredientCreated = (ingredient: CreatedIngredient) => {
    const option: PurchaseIngredientOption = {
      id: ingredient.id,
      code: "",
      name: ingredient.name,
      alias: null,
      kind: ingredientCreateKind === "ingredient" ? "food" : ingredientCreateKind,
      l2Code: ingredient.l2Code ?? null,
      ingredientTypeL1: ingredient.typeL1Name ? { name: ingredient.typeL1Name } : null,
      purchaseSpec: ingredient.purchaseSpec ?? null,
      purchaseUnit: ingredient.purchaseUnit ?? null,
      stockUnit: ingredient.stockUnit ?? null,
      latestRefPrice: ingredient.latestRefPrice ?? null,
    };
    addIngredients([option]);
    setIngredientCreateOpen(false);
  };

  const fillSupplierIngredients = (ingredients: PurchaseIngredientOption[]) => {
    const added = addIngredients(ingredients);
    const skipped = ingredients.length - added;
    toast.success(`已加入 ${added} 项${skipped ? `，跳过 ${skipped} 项重复原料` : ""}`);
  };

  const createSupplier = async () => {
    if (!supplierDraft.name.trim()) { toast.error("请填写供应商名称"); return; }
    setSupplierSubmitting(true);
    try {
      const result = await parseResponse<{ id: number; name: string }>(await fetch("/api/suppliers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(supplierDraft),
      }));
      if (!result.success) { toast.error(result.error); return; }
      setField("supplierId", String(result.data.id));
      setSupplierCreateOpen(false);
      setSupplierDraft({ name: "", contact: "", phone: "", remark: "" });
      toast.success("供应商已创建");
    } catch {
      toast.error("创建供应商失败");
    } finally {
      setSupplierSubmitting(false);
    }
  };

  const totalAmount = form.items.reduce((sum, item) => sum + Number(item.amount || 0), 0);
  const supplierId = form.supplierId ? Number(form.supplierId) : null;

  return (
    <>
      <PageShell
        variant="panel"
        header={
          <PageHeader
            variant="topbar"
            showBack
            onBack={() => guard.requestClose(false)}
            title={order ? `编辑采购单 · ${order.code}` : "新增采购单"}
            description="一张供应商单据可录入多个原料，保存后进入采购台账"
            actions={
              <div className="flex items-center gap-2">
                {!order && <SkeuButton variant="outline" onClick={() => submit(true)} disabled={submitting}>保存并新增下一张</SkeuButton>}
                <SkeuButton onClick={() => submit(false)} disabled={submitting}>
                  {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                  保存采购单
                </SkeuButton>
              </div>
            }
          />
        }
      >
        <div className="grid min-h-0 flex-1 gap-4 xl:grid-cols-[360px_minmax(0,1fr)]">
          <div className="min-h-0 min-w-0 overflow-auto xl:pr-1">
            <FormSection title="单据信息" cols={1} className="h-full">
              <FormField label="采购日期" required><DatePicker value={form.purchaseDate} onChange={(value) => setField("purchaseDate", value)} /></FormField>
              <FormField label="门店" required><SelectField value={form.storeId} onChange={(value) => setField("storeId", value)} options={stores.map((store) => ({ value: String(store.id), label: store.name }))} placeholder="选择门店" /></FormField>
              <FormField label="供应商" required>
                <div className="flex min-w-0 flex-1 gap-2">
                  <SupplierSelect className="min-w-0 flex-1" value={supplierId ?? ""} onChange={(id) => setField("supplierId", id ? String(id) : "")} />
                  <SkeuButton variant="outline" size="icon" onClick={() => setSupplierCreateOpen(true)} aria-label="新增供应商"><Plus className="h-4 w-4" /></SkeuButton>
                </div>
              </FormField>
              <FormField label="单据编号"><Input value={form.documentNo} onChange={(event) => setField("documentNo", event.target.value)} /></FormField>
              <FormField label="实际采购人"><Input value={form.purchaserName} onChange={(event) => setField("purchaserName", event.target.value)} /></FormField>
              <FormField label="付款人"><Input value={form.payerName} onChange={(event) => setField("payerName", event.target.value)} /></FormField>
              <FormField label="备注"><Input value={form.remark} onChange={(event) => setField("remark", event.target.value)} /></FormField>
            </FormSection>
          </div>

          <section className="flex min-h-0 min-w-0 flex-col rounded-lg border bg-white p-4">
            <div className="mb-3 flex shrink-0 items-center justify-end gap-2">
              <SkeuButton variant="outline" size="sm" onClick={() => setFillOpen(true)} disabled={!supplierId}>
                <Download className="h-4 w-4" />
                载入常供原料
              </SkeuButton>
            </div>
            <div className="min-h-0 flex-1 overflow-auto">
              <PurchaseOrderItemsTable
                items={form.items}
                units={units}
                onPatch={patchItem}
                onRemove={(tempId) => setField("items", form.items.filter((item) => item.tempId !== tempId))}
                onAdd={() => setPickerOpen(true)}
              />
            </div>
            <div className="mt-3 flex shrink-0 items-center justify-between rounded-lg border border-orange-200 bg-orange-50 px-4 py-3">
              <div className="text-sm text-muted-foreground">共 {form.items.length} 项</div>
              <div className="text-2xl font-bold tabular-nums text-primary">合计 {formatMoney(totalAmount)}</div>
            </div>
          </section>
        </div>
      </PageShell>

      <IngredientPickerDialog open={pickerOpen} onOpenChange={setPickerOpen} onSelect={selectIngredient} onCreate={openCreateIngredient} supplierId={supplierId} categories={categories} />
      <SupplierFillDialog open={fillOpen} onOpenChange={setFillOpen} supplierId={supplierId} onSelect={fillSupplierIngredients} />
      <IngredientFormDialog open={ingredientCreateOpen} onOpenChange={setIngredientCreateOpen} categories={categories} units={units} mode={ingredientCreateKind} onSuccess={handleIngredientCreated} />

      <Dialog open={supplierCreateOpen} onOpenChange={setSupplierCreateOpen}>
        <AppDialogContent size="form">
          <DialogHeader><DialogTitle>新增供应商</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <FormField label="供应商名称" required><Input value={supplierDraft.name} onChange={(event) => setSupplierDraft({ ...supplierDraft, name: event.target.value })} /></FormField>
            <FormField label="联系人"><Input value={supplierDraft.contact} onChange={(event) => setSupplierDraft({ ...supplierDraft, contact: event.target.value })} /></FormField>
            <FormField label="电话"><Input value={supplierDraft.phone} onChange={(event) => setSupplierDraft({ ...supplierDraft, phone: event.target.value })} /></FormField>
            <FormField label="备注"><Textarea value={supplierDraft.remark} onChange={(event) => setSupplierDraft({ ...supplierDraft, remark: event.target.value })} /></FormField>
          </div>
          <DialogFooter>
            <SkeuButton variant="outline" onClick={() => setSupplierCreateOpen(false)}>取消</SkeuButton>
            <SkeuButton onClick={createSupplier} disabled={supplierSubmitting}>{supplierSubmitting ? "保存中..." : "保存"}</SkeuButton>
          </DialogFooter>
        </AppDialogContent>
      </Dialog>

      <DiscardChangesDialog open={guard.discardOpen} onOpenChange={guard.cancelDiscard} entityLabel="采购单" onDiscard={guard.discardAndClose} />
    </>
  );
}
