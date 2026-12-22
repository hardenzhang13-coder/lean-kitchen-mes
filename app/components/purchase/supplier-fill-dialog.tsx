"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, Download } from "lucide-react";
import { WorkbenchDialog } from "@/app/components/ui/workbench-dialog";
import { DataTable } from "@/app/components/ui/data-table";
import { CodeText } from "@/app/components/ui/code-text";
import { EmptyValue } from "@/app/components/ui/empty-value";
import { SkeuButton } from "@/app/components/ui/skeu-button";
import { SkeuSearch } from "@/app/components/ui/skeu-search";
import { SkeuSegmented } from "@/app/components/ui/skeu-segmented";
import { apiGetPaginated } from "@/lib/client/api";
import { formatMoney } from "@/lib/shared/display-format";
import { getErrorMessage } from "@/lib/shared/error-utils";
import { toast } from "sonner";
import type { PurchaseIngredientKind, PurchaseIngredientOption } from "./ingredient-picker-dialog";

const KIND_TABS = [
  { value: "food", label: "原料" },
  { value: "seasoning", label: "调味品" },
  { value: "spice", label: "香料" },
] as const;

export function SupplierFillDialog({
  open,
  onOpenChange,
  supplierId,
  onSelect,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  supplierId: number | null;
  onSelect: (ingredients: PurchaseIngredientOption[]) => void;
}) {
  const [kind, setKind] = useState<PurchaseIngredientKind>("food");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [items, setItems] = useState<PurchaseIngredientOption[]>([]);
  const [selected, setSelected] = useState<Map<number, PurchaseIngredientOption>>(new Map());
  const [totalItems, setTotalItems] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(false);

  /* eslint-disable react-hooks/set-state-in-effect -- 弹窗打开时重置选择与筛选 */
  useEffect(() => {
    if (!open) return;
    setKind("food");
    setSearch("");
    setPage(1);
    setSelected(new Map());
  }, [open, supplierId]);
  /* eslint-enable react-hooks/set-state-in-effect */

  useEffect(() => {
    if (!open || !supplierId) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const params = new URLSearchParams({
          page: String(page),
          pageSize: String(pageSize),
          supplierId: String(supplierId),
          kind: kind === "food" ? "raw" : kind,
        });
        if (search.trim()) params.set("q", search.trim());
        const result = await apiGetPaginated<PurchaseIngredientOption>(
          `/api/ingredients?${params.toString()}`,
          { signal: controller.signal }
        );
        setItems(result.items);
        setTotalItems(result.totalItems);
        setTotalPages(result.totalPages);
      } catch (error) {
        if (!(error instanceof DOMException && error.name === "AbortError")) {
          toast.error(getErrorMessage(error));
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 200);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [open, supplierId, kind, search, page, pageSize]);

  const selectedIds = useMemo(() => new Set(selected.keys()), [selected]);
  const toggle = (ingredient: PurchaseIngredientOption) => {
    setSelected((previous) => {
      const next = new Map(previous);
      if (next.has(ingredient.id)) next.delete(ingredient.id);
      else next.set(ingredient.id, ingredient);
      return next;
    });
  };

  return (
    <WorkbenchDialog
      open={open}
      onOpenChange={onOpenChange}
      disablePointerDismissal
      title="载入常供原料"
      description="选择本次实际采购的原料，加入后数量与金额由业务人员填写"
      bodyClassName="flex min-h-0 flex-col gap-4 overflow-hidden"
      footer={
        <div className="flex flex-wrap items-center justify-end gap-2">
          <span className="mr-auto text-xs text-muted-foreground">已选择 {selected.size} 项</span>
          <SkeuButton variant="outline" onClick={() => onOpenChange(false)}>取消</SkeuButton>
          <SkeuButton onClick={() => { onSelect([...selected.values()]); onOpenChange(false); }} disabled={selected.size === 0}>
            <Download className="h-4 w-4" />
            加入明细
          </SkeuButton>
        </div>
      }
    >
        <div className="flex flex-wrap items-center gap-2">
          <SkeuSegmented value={kind} onChange={(value) => { setKind(value as PurchaseIngredientKind); setPage(1); }} options={[...KIND_TABS]} ariaLabel="常供原料类型" />
          <SkeuSearch value={search} onChange={(value) => { setSearch(value); setPage(1); }} placeholder="搜索名称或编码" className="w-[320px]" />
        </div>
        <DataTable<PurchaseIngredientOption>
          variant="skeu"
          data={items}
          loading={loading}
          fillHeight
          tableClassName="min-w-max"
          onRowClick={toggle}
          isRowSelected={(row) => selectedIds.has(row.id)}
          columns={[
            { header: "", className: "w-10", cell: (row) => selectedIds.has(row.id) ? <Check className="h-4 w-4 text-primary" /> : null },
            { header: "序号", cell: (_row, index) => <span className="text-muted-foreground">{(page - 1) * pageSize + index + 1}</span>, className: "w-[56px]" },
            { header: "编号", cell: (row) => <CodeText>{row.code}</CodeText>, className: "w-[100px]" },
            { header: "名称", cell: (row) => <span className="font-semibold text-primary">{row.name}</span> },
            { header: "采购规格", cell: (row) => row.purchaseSpec || <EmptyValue />, className: "w-[120px]" },
            { header: "采购单位", cell: (row) => row.purchaseUnit || <EmptyValue />, className: "w-[100px]" },
            { header: "最近单价", cell: (row) => formatMoney(row.latestRefPrice) },
          ]}
          pagination={{
            currentPage: page,
            totalPages,
            totalItems,
            pageSize,
            onPageChange: setPage,
            onPageSizeChange: (size) => { setPageSize(size); setPage(1); },
            totalLabel: `共 ${totalItems} 条`,
            showPageSize: true,
          }}
          emptyState={{ title: "暂无常用原料", description: "该供应商暂无默认供应或历史采购记录" }}
        />
    </WorkbenchDialog>
  );
}
