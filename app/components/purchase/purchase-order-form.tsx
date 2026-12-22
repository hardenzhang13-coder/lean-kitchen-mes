"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Plus, Save } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/app/components/ui/page-header";
import { PageShell } from "@/app/components/ui/page-shell";
import { FormField, FormSection } from "@/app/components/ui/form-field";
import { SkeuButton } from "@/app/components/ui/skeu-button";
import { Input, Textarea } from "@/app/components/ui/form-controls";
import { DatePicker } from "@/app/components/ui/date-picker";
import { SelectField } from "@/app/components/ui/select-field";
import { AppDialogContent } from "@/app/components/ui/app-dialog";
import { DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FormDialog } from "@/app/components/ui/form-dialog";
import { SimpleForm } from "@/app/components/ui/record-dialog";
import { DiscardChangesDialog } from "@/app/components/ui/discard-changes-dialog";
import { useRecordGuard } from "@/app/components/ui/use-record-guard";
import { SupplierSelect } from "@/app/components/ingredients/supplier-select";
import { IngredientFormDialog, type CreatedIngredient } from "@/app/components/ingredients/ingredient-form-dialog";
import type { CategoryL1, IngredientFormMode, Unit } from "@/app/components/ingredients/ingredient-form-fields";
import { apiGet, apiPost } from "@/lib/client/api";
import { useCurrentAccess } from "@/lib/client/use-current-access";
import { formatMoney } from "@/lib/shared/display-format";
import { getErrorMessage } from "@/lib/shared/error-utils";
import { PurchaseOrderItemsTable } from "./purchase-order-items-table";
import { IngredientPickerDialog, type PurchaseIngredientKind, type PurchaseIngredientOption } from "./ingredient-picker-dialog";
import { SupplierFillDialog } from "./supplier-fill-dialog";
import { usePurchaseOrderForm } from "./use-purchase-order-form";
import type { PurchaseOrder } from "./purchase-types";

type StoreOption = { id: number; name: string };

export function PurchaseOrderForm({ order }: { order?: PurchaseOrder }) {
  const router = useRouter();
  const { hasPermission } = useCurrentAccess();
  const canCreateSupplier = hasPermission("supplier.create");
  const canCreateIngredient = hasPermission("ingredient.create");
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
  const [focusTempId, setFocusTempId] = useState<string | null>(null);
  const orderForm = usePurchaseOrderForm(order, units);
  const { form, errors, setField, isDirty, submitting, patchItem, addIngredients, removeItem, submit } = orderForm;
  const guard = useRecordGuard({
    open: true,
    isDirty,
    onDiscard: () => undefined,
    onClose: (nextOpen) => { if (!nextOpen) router.push("/purchases"); },
  });

  useEffect(() => {
    Promise.all([
      apiGet<StoreOption[]>("/api/stores?page=1&pageSize=100&activeOnly=1"),
      apiGet<CategoryL1[]>("/api/ingredient-categories?page=1&pageSize=100"),
      apiGet<Unit[]>("/api/units?page=1&pageSize=100"),
    ]).then(([storeList, categoryList, unitList]) => {
      setStores(storeList);
      setCategories(categoryList);
      setUnits(unitList);
    }).catch((error: unknown) => toast.error(getErrorMessage(error)));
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
    const { firstAddedTempId } = addIngredients(ingredients);
    setPickerOpen(false);
    if (firstAddedTempId) setFocusTempId(firstAddedTempId);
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
    const { firstAddedTempId } = addIngredients([option]);
    setIngredientCreateOpen(false);
    if (firstAddedTempId) setFocusTempId(firstAddedTempId);
  };

  const fillSupplierIngredients = (ingredients: PurchaseIngredientOption[]) => {
    const { addedCount, firstAddedTempId } = addIngredients(ingredients);
    const skipped = ingredients.length - addedCount;
    toast.success(`已加入 ${addedCount} 项${skipped ? `，跳过 ${skipped} 项重复原料` : ""}`);
    if (firstAddedTempId) setFocusTempId(firstAddedTempId);
  };

  const createSupplier = async () => {
    if (!supplierDraft.name.trim()) { toast.error("请填写供应商名称"); return; }
    setSupplierSubmitting(true);
    try {
      const supplier = await apiPost<{ id: number; name: string }>("/api/suppliers", supplierDraft);
      setField("supplierId", String(supplier.id));
      setSupplierCreateOpen(false);
      setSupplierDraft({ name: "", contact: "", phone: "", remark: "" });
      toast.success("供应商已创建");
    } catch (error: unknown) {
      toast.error(getErrorMessage(error));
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
        <div className="grid min-h-0 flex-1 gap-4 xl:grid-cols-[296px_minmax(0,1fr)] 2xl:grid-cols-[340px_minmax(0,1fr)]">
          <div className="min-h-0 min-w-0 overflow-auto xl:pr-1">
            <FormSection title="单据信息" cols={1} className="h-full border-skeu-border bg-card">
              <FormField id="purchase-date" label="采购日期" required error={errors.purchaseDate}>
                <DatePicker value={form.purchaseDate} onChange={(value) => setField("purchaseDate", value)} />
              </FormField>
              <FormField id="purchase-store" label="门店" required error={errors.storeId}>
                <SelectField
                  value={form.storeId}
                  onChange={(value) => setField("storeId", value)}
                  options={stores.map((store) => ({ value: String(store.id), label: store.name }))}
                  placeholder="选择门店"
                  ariaLabel="选择门店"
                />
              </FormField>
              <FormField id="purchase-supplier" label="供应商" required error={errors.supplierId}>
                <div className="flex min-w-0 flex-1 gap-2">
                  <SupplierSelect
                    className="min-w-0 flex-1"
                    value={supplierId ?? ""}
                    onChange={(id) => setField("supplierId", id ? String(id) : "")}
                    ariaLabel="选择供应商"
                  />
                  {canCreateSupplier ? (
                    <SkeuButton variant="outline" size="icon" onClick={() => setSupplierCreateOpen(true)} aria-label="新增供应商">
                      <Plus className="h-4 w-4" />
                    </SkeuButton>
                  ) : null}
                </div>
              </FormField>
              <FormField id="purchase-document-no" label="单据编号">
                <Input value={form.documentNo} onChange={(event) => setField("documentNo", event.target.value)} />
              </FormField>
              <FormField id="purchase-purchaser" label="实际采购人">
                <Input value={form.purchaserName} onChange={(event) => setField("purchaserName", event.target.value)} />
              </FormField>
              <FormField id="purchase-payer" label="付款人">
                <Input value={form.payerName} onChange={(event) => setField("payerName", event.target.value)} />
              </FormField>
              <FormField id="purchase-remark" label="备注">
                <Input value={form.remark} onChange={(event) => setField("remark", event.target.value)} />
              </FormField>
            </FormSection>
          </div>

          <section className="flex min-h-0 min-w-0 flex-col rounded-lg border border-skeu-border bg-card p-4">
            <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
              <PurchaseOrderItemsTable
                items={form.items}
                units={units}
                errors={errors}
                focusTempId={focusTempId}
                onFocusHandled={() => setFocusTempId(null)}
                onPatch={patchItem}
                onRemove={(tempId) => { removeItem(tempId); }}
                onAdd={() => setPickerOpen(true)}
                onFill={() => setFillOpen(true)}
                fillDisabled={!supplierId}
              />
            </div>
            <div className="mt-3 flex shrink-0 items-center justify-between rounded-lg border border-skeu-border bg-muted/40 px-4 py-3">
              <div className="text-sm text-muted-foreground">共 {form.items.length} 项</div>
              <div className="text-2xl font-bold tabular-nums text-foreground">合计 {formatMoney(totalAmount)}</div>
            </div>
          </section>
        </div>
      </PageShell>

      <IngredientPickerDialog
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        onSelect={selectIngredient}
        onCreate={canCreateIngredient ? openCreateIngredient : undefined}
        supplierId={supplierId}
        categories={categories}
      />
      <SupplierFillDialog open={fillOpen} onOpenChange={setFillOpen} supplierId={supplierId} onSelect={fillSupplierIngredients} />
      <IngredientFormDialog open={ingredientCreateOpen} onOpenChange={setIngredientCreateOpen} categories={categories} units={units} mode={ingredientCreateKind} onSuccess={handleIngredientCreated} />

      <FormDialog open={supplierCreateOpen} onOpenChange={setSupplierCreateOpen}>
        <AppDialogContent size="form">
          <DialogHeader><DialogTitle>新增供应商</DialogTitle></DialogHeader>
          <SimpleForm>
            <FormField label="供应商名称" required><Input value={supplierDraft.name} onChange={(event) => setSupplierDraft({ ...supplierDraft, name: event.target.value })} /></FormField>
            <FormField label="联系人"><Input value={supplierDraft.contact} onChange={(event) => setSupplierDraft({ ...supplierDraft, contact: event.target.value })} /></FormField>
            <FormField label="电话"><Input value={supplierDraft.phone} onChange={(event) => setSupplierDraft({ ...supplierDraft, phone: event.target.value })} /></FormField>
            <FormField label="备注"><Textarea value={supplierDraft.remark} onChange={(event) => setSupplierDraft({ ...supplierDraft, remark: event.target.value })} /></FormField>
          </SimpleForm>
          <DialogFooter>
            <SkeuButton variant="outline" onClick={() => setSupplierCreateOpen(false)}>取消</SkeuButton>
            <SkeuButton onClick={createSupplier} disabled={supplierSubmitting}>{supplierSubmitting ? "保存中..." : "保存"}</SkeuButton>
          </DialogFooter>
        </AppDialogContent>
      </FormDialog>

      <DiscardChangesDialog open={guard.discardOpen} onOpenChange={guard.cancelDiscard} entityLabel="采购单" onDiscard={guard.discardAndClose} />
    </>
  );
}
