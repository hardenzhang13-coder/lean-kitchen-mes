"use client";

import { useMemo } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger } from "@/components/ui/select";
import { BusinessNumberInputWithSuffix } from "@/app/components/ui/form-controls";
import { SkeuButton } from "@/app/components/ui/skeu-button";
import { DataTable } from "@/app/components/ui/data-table";
import { EmptyValue } from "@/app/components/ui/empty-value";
import { PurchaseCategoryTag } from "@/app/components/ui/purchase-category-tag";
import { PURCHASE_CATEGORY_OPTIONS, type PurchaseCategory } from "@/lib/shared/purchase";
import { buildGramFactors } from "@/lib/shared/unit-conversion";
import { resolvePurchaseSpec } from "@/lib/shared/spec-parser";
import type { PurchaseOrderItem } from "./purchase-types";

export type PurchaseDraftItem = Omit<PurchaseOrderItem, "id"> & { tempId: string; id?: number };

type UnitOption = { id: number; name: string; gramsPerUnit?: number | string | null };

interface PurchaseOrderItemsTableProps {
  items: PurchaseDraftItem[];
  units: UnitOption[];
  onPatch: (tempId: string, patch: Partial<PurchaseDraftItem>) => void;
  onRemove: (tempId: string) => void;
  onAdd: () => void;
  onFill: () => void;
  fillDisabled?: boolean;
}

export function PurchaseOrderItemsTable({ items, units, onPatch, onRemove, onAdd, onFill, fillDisabled = false }: PurchaseOrderItemsTableProps) {
  const gramFactors = useMemo(() => buildGramFactors(units), [units]);

  return (
    <div className="flex h-full min-h-0 min-w-0 flex-1 flex-col gap-3">
      <div className="flex shrink-0 items-center justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold tracking-wide text-muted-foreground">采购明细</h3>
          <p className="mt-1 text-xs text-muted-foreground">原料信息来自档案，只读；数量、单价、金额和类别可按实际单据修改</p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <SkeuButton variant="outline" size="sm" onClick={onFill} disabled={fillDisabled}>
            载入常供原料
          </SkeuButton>
          <SkeuButton variant="primary" size="sm" onClick={onAdd}>
            <Plus className="h-4 w-4" />
            添加原料
          </SkeuButton>
        </div>
      </div>

      <DataTable<PurchaseDraftItem>
        variant="skeu"
        data={items}
        fillHeight
        className="min-h-0 flex-1"
        tableClassName="w-full table-fixed"
        columns={[
          { header: "序号", cell: (_row, index) => <span className="text-muted-foreground">{index + 1}</span>, className: "w-[6%]" },
          {
            header: "原料",
            cell: (row) => <span className="block truncate font-semibold text-primary" title={row.ingredientName}>{row.ingredientName}</span>,
            className: "w-[20%]",
          },
          {
            header: "类别",
            cell: (row) => (
              <Select value={row.expenseCategory} onValueChange={(value) => onPatch(row.tempId, { expenseCategory: value as PurchaseCategory })}>
                <SelectTrigger data-focus="field" aria-label={`选择类别 ${row.ingredientName}`} className="h-9 w-full border-0 bg-transparent px-0 shadow-none">
                  <PurchaseCategoryTag category={row.expenseCategory} />
                </SelectTrigger>
                <SelectContent className="skeu-popover">
                  {PURCHASE_CATEGORY_OPTIONS.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      <PurchaseCategoryTag category={option.value} />
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ),
            className: "w-[13%]",
          },
          {
            header: "采购规格",
            cell: (row) => {
              const conversion = resolvePurchaseSpec({ spec: row.spec, purchaseUnit: row.purchaseUnit, stockUnit: row.stockUnit, gramFactors });
              return (
                <div className="min-w-0">
                  <span className="inline-flex max-w-full items-center overflow-hidden text-ellipsis whitespace-nowrap rounded-full border border-skeu-border bg-muted/50 px-2 py-0.5 text-xs font-medium text-foreground">
                    {row.spec || <EmptyValue />}
                  </span>
                  {conversion.stockQtyPerPurchase == null && <div className="mt-1 text-xs text-amber-700">{conversion.note}</div>}
                </div>
              );
            },
            className: "w-[15%]",
          },
          { header: "单价", cell: (row) => <BusinessNumberInputWithSuffix aria-label={`单价 ${row.ingredientName}`} value={row.unitPrice} onValueChange={(value) => onPatch(row.tempId, { unitPrice: value })} min="0" step="0.01" suffix="元" className="h-9 w-full min-w-0" />, className: "w-[13%]" },
          { header: "数量", cell: (row) => <BusinessNumberInputWithSuffix aria-label={`数量 ${row.ingredientName}`} value={row.qty} onValueChange={(value) => onPatch(row.tempId, { qty: value })} min="0" step="0.01" className="h-9 w-full min-w-0" />, className: "w-[11%]" },
          { header: "金额", cell: (row) => <BusinessNumberInputWithSuffix aria-label={`金额 ${row.ingredientName}`} value={row.amount} onValueChange={(value) => onPatch(row.tempId, { amount: value })} min="0" step="0.01" suffix="元" className="h-9 w-full min-w-0 font-semibold" />, className: "w-[14%]" },
        ]}
        rowActions={(row) => (
          <SkeuButton variant="ghost" size="icon-sm" onClick={() => onRemove(row.tempId)} aria-label="删除明细">
            <Trash2 className="h-4 w-4 text-destructive" />
          </SkeuButton>
        )}
        actionsWidth="w-[48px]"
        emptyState={{ title: "还没有采购明细", description: "点击“添加原料”开始" }}
      />
    </div>
  );
}
