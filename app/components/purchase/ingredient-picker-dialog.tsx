"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, Plus } from "lucide-react";
import { WorkbenchDialog } from "@/app/components/ui/workbench-dialog";
import { PageTabs } from "@/app/components/ui/page-tabs";
import { DataTable } from "@/app/components/ui/data-table";
import { CategoryFilter } from "@/app/components/ui/category-filter";
import { CategoryTag } from "@/app/components/ui/category-tag";
import { SeasoningTypeTag } from "@/app/components/ui/seasoning-type-tag";
import { CodeText } from "@/app/components/ui/code-text";
import { EmptyValue } from "@/app/components/ui/empty-value";
import { SkeuSearch } from "@/app/components/ui/skeu-search";
import { SkeuButton } from "@/app/components/ui/skeu-button";
import { SkeuSegmented } from "@/app/components/ui/skeu-segmented";
import { apiGetPaginated } from "@/lib/client/api";
import { formatMoney } from "@/lib/shared/display-format";
import { getErrorMessage } from "@/lib/shared/error-utils";
import { toast } from "sonner";

export type PurchaseIngredientOption = {
  id: number;
  code: string;
  name: string;
  alias: string | null;
  kind: string;
  l2Code: string | null;
  ingredientTypeL1?: { name: string } | null;
  purchaseSpec: string | null;
  purchaseUnit: string | null;
  stockUnit: string | null;
  latestRefPrice: number | string | null;
};

export type IngredientCategoryOption = {
  code: string;
  name: string;
  children: Array<{ code: string; name: string }>;
};

export type PurchaseIngredientKind = "food" | "seasoning" | "spice";
type IngredientSource = "all" | "supplier";

interface IngredientPickerDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelect: (ingredients: PurchaseIngredientOption[]) => void;
  onCreate?: (kind: PurchaseIngredientKind) => void;
  supplierId?: number | null;
  categories?: IngredientCategoryOption[];
}

const KIND_TABS = [
  { value: "food", label: "原料" },
  { value: "seasoning", label: "调味品" },
  { value: "spice", label: "香料" },
] as const;

export function IngredientPickerDialog({
  open,
  onOpenChange,
  onSelect,
  onCreate,
  supplierId,
  categories = [],
}: IngredientPickerDialogProps) {
  const [source, setSource] = useState<IngredientSource>("all");
  const [kind, setKind] = useState<PurchaseIngredientKind>("food");
  const [l1Code, setL1Code] = useState("");
  const [l2Code, setL2Code] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [items, setItems] = useState<PurchaseIngredientOption[]>([]);
  const [selected, setSelected] = useState<Map<number, PurchaseIngredientOption>>(new Map());
  const [loading, setLoading] = useState(false);
  const [totalItems, setTotalItems] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  /* eslint-disable react-hooks/set-state-in-effect -- 弹窗打开时重置筛选与多选状态 */
  useEffect(() => {
    if (!open) return;
    setSource("all");
    setKind("food");
    setL1Code("");
    setL2Code("");
    setSearch("");
    setPage(1);
    setSelected(new Map());
  }, [open, supplierId]);
  /* eslint-enable react-hooks/set-state-in-effect */

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize), kind: kind === "food" ? "raw" : kind });
        if (search.trim()) params.set("q", search.trim());
        if (source === "supplier" && supplierId) params.set("supplierId", String(supplierId));
        if (kind === "food" && l1Code) params.set("l1Code", l1Code);
        if (kind === "food" && l2Code) params.set("l2Code", l2Code);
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
  }, [open, source, supplierId, kind, l1Code, l2Code, search, page, pageSize]);

  const categoryByCode = useMemo(() => new Map(categories.flatMap((l1) => l1.children.map((l2) => [l2.code, { name: l2.name, l1Code: l1.code }] as const))), [categories]);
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
      title="选择原料"
      description="支持跨页多选；先选择供应范围与原料类型，再按分类、名称或编码查找"
      bodyClassName="flex min-h-0 flex-col gap-4 overflow-hidden"
      footer={
        <div className="flex flex-wrap items-center justify-end gap-2">
          <span className="mr-auto text-xs text-muted-foreground">已选择 {selected.size} 项</span>
          <SkeuButton variant="outline" onClick={() => onOpenChange(false)}>取消</SkeuButton>
          {onCreate ? (
            <SkeuButton variant="outline" onClick={() => onCreate(kind)}>
              <Plus className="h-4 w-4" />
              {kind === "food" ? "新增原料并选择" : kind === "seasoning" ? "新增调味品并选择" : "新增香料并选择"}
            </SkeuButton>
          ) : null}
          <SkeuButton onClick={() => { onSelect([...selected.values()]); onOpenChange(false); }} disabled={selected.size === 0}>加入明细</SkeuButton>
        </div>
      }
    >

        <PageTabs
          tabs={[
            { value: "all", label: "全部原料" },
            { value: "supplier", label: "该供应商常供", disabled: !supplierId },
          ]}
          value={source}
          onChange={(value) => { setSource(value as IngredientSource); setPage(1); }}
          ariaLabel="原料供应范围"
        />

        <div className="flex flex-wrap items-center gap-2">
          <SkeuSegmented value={kind} onChange={(value) => { setKind(value as PurchaseIngredientKind); setL1Code(""); setL2Code(""); setPage(1); }} options={[...KIND_TABS]} ariaLabel="原料类型" />
          <SkeuSearch value={search} onChange={(value) => { setSearch(value); setPage(1); }} placeholder="搜索名称或编码" className="w-[320px]" />
          {kind === "food" && (
            <CategoryFilter
              categories={categories}
              l1={l1Code}
              l2={l2Code}
              onChange={(nextL1, nextL2) => { setL1Code(nextL1); setL2Code(nextL2); setPage(1); }}
              className="w-[240px]"
            />
          )}
        </div>

        {source === "supplier" && (
          <p className="rounded-md bg-muted/50 px-3 py-2 text-xs text-muted-foreground">包含默认供应商原料，以及历史采购单中该供应商供应过的原料；已作废采购单不计入。</p>
        )}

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
            { header: "分类", cell: (row) => {
              const category = row.l2Code ? categoryByCode.get(row.l2Code) : undefined;
              if (row.kind === "food") return category ? <CategoryTag l1Code={category.l1Code} l2Code={row.l2Code} name={category.name} /> : <EmptyValue />;
              return row.ingredientTypeL1?.name
                ? <SeasoningTypeTag type={row.ingredientTypeL1.name} />
                : <EmptyValue />;
            }, className: "w-[120px]" },
            { header: "采购规格", cell: (row) => row.purchaseSpec || <EmptyValue />, className: "w-[120px]" },
            { header: "采购单位", cell: (row) => row.purchaseUnit || <EmptyValue />, className: "w-[100px]" },
            { header: "入库单位", cell: (row) => row.stockUnit || <EmptyValue />, className: "w-[100px]" },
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
          emptyState={source === "supplier" && !supplierId
            ? { title: "请先选择供应商", description: "选择供应商后可查看该供应商供应过的原料" }
            : source === "supplier"
              ? { title: "该供应商暂无常供原料", description: "可切换到“全部原料”继续选择，或新增原料" }
              : { title: "没有匹配原料", description: "可调整搜索条件，或新增原料" }}
        />

    </WorkbenchDialog>
  );
}
