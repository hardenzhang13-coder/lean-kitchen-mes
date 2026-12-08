"use client";

import { useMemo } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { BusinessNumberInputWithSuffix } from "@/app/components/ui/form-controls";
import { SkeuButton } from "@/app/components/ui/skeu-button";
import { DataTable } from "@/app/components/ui/data-table";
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
}

export function PurchaseOrderItemsTable({ items, units, onPatch, onRemove, onAdd }: PurchaseOrderItemsTableProps) {
  const gramFactors = useMemo(() => buildGramFactors(units), [units]);

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-3">
      <div className="flex shrink-0 items-center justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold tracking-wide text-muted-foreground">采购明细</h3>
          <p className="mt-1 text-xs text-muted-foreground">原料信息来自档案，只读；数量、单价、金额和类别可按实际单据修改</p>
        </div>
        <SkeuButton variant="outline" size="sm" onClick={onAdd} className="shrink-0">
          <Plus className="h-4 w-4" />
          添加原料
        </SkeuButton>
      </div>

      <DataTable<PurchaseDraftItem>
        variant="skeu"
        data={items}
        fillHeight
        tableClassName="table-fixed w-full"
        columns={[
          {
            header: "原料",
            cell: (row) => <span className="block break-words pr-1 font-semibold text-primary">{row.ingredientName}</span>,
            className: "w-[22%] pr-1",
          },
          {
            header: "类别",
            cell: (row) => (
              <Popover>
                <PopoverTrigger data-focus="field" aria-label={`选择类别 ${row.ingredientName}`} className="rounded-full">
                  <PurchaseCategoryTag category={row.expenseCategory} />
                </PopoverTrigger>
                <PopoverContent align="start" className="w-[360px]">
                  <div className="grid grid-cols-3 gap-2">
                    {PURCHASE_CATEGORY_OPTIONS.map((option) => (
                      <button
                        key={option.value}
                        type="button"
                        className="rounded-lg p-1 text-left hover:bg-muted"
                        onClick={() => onPatch(row.tempId, { expenseCategory: option.value as PurchaseCategory })}
                      >
                        <PurchaseCategoryTag category={option.value} />
                      </button>
                    ))}
                  </div>
                </PopoverContent>
              </Popover>
            ),
            className: "w-[14%] pl-1",
          },
          {
            header: "采购规格",
            cell: (row) => {
              const conversion = resolvePurchaseSpec({ spec: row.spec, purchaseUnit: row.purchaseUnit, stockUnit: row.stockUnit, gramFactors });
              return (
                <div className="min-w-0 break-words">
                  <span className="inline-flex max-w-full items-center rounded-full border border-skeu-border bg-muted/50 px-2 py-0.5 text-xs font-medium text-foreground">
                    {row.spec || "—"}
                  </span>
                  {conversion.stockQtyPerPurchase == null && <div className="mt-1 text-xs text-amber-700">{conversion.note}</div>}
                </div>
              );
            },
            className: "w-[16%]",
          },
          { header: "单价", cell: (row) => <BusinessNumberInputWithSuffix aria-label={`单价 ${row.ingredientName}`} value={row.unitPrice} onValueChange={(value) => onPatch(row.tempId, { unitPrice: value })} min="0" step="0.01" suffix="元" className="h-9 w-full min-w-0" />, className: "w-[14%]" },
          { header: "数量", cell: (row) => <BusinessNumberInputWithSuffix aria-label={`数量 ${row.ingredientName}`} value={row.qty} onValueChange={(value) => onPatch(row.tempId, { qty: value })} min="0" step="0.01" className="h-9 w-full min-w-0" />, className: "w-[12%]" },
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
