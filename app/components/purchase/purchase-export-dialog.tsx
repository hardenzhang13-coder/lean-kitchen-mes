"use client";

import { useEffect, useMemo, useState } from "react";
import { Columns3, Download, List, Loader2, WalletCards } from "lucide-react";
import { DialogFooter } from "@/components/ui/dialog";
import { WorkbenchDialog } from "@/app/components/ui/workbench-dialog";
import { SkeuButton } from "@/app/components/ui/skeu-button";
import { SelectField } from "@/app/components/ui/select-field";
import { DateRangePicker, type DateRangeValue } from "@/app/components/ui/date-range-picker";
import { TileGroup } from "@/app/components/ui/tile-group";
import { FormField, FormSection } from "@/app/components/ui/form-field";
import { DataTable, type ColumnDef } from "@/app/components/ui/data-table";
import { EmptyState } from "@/app/components/ui/empty-state";
import { LoadingState } from "@/app/components/ui/loading-state";
import { MetricCard } from "@/app/components/ui/metric-card";
import {
  PURCHASE_EXPORT_TYPE_VALUES,
  type PurchaseExportType,
} from "@/lib/shared/purchase";
import { apiDownload, apiGet } from "@/lib/client/api";
import { toast } from "sonner";
import { toDateInputValue } from "@/lib/shared/date-format";
import { formatMoney } from "@/lib/shared/display-format";
import { getErrorMessage } from "@/lib/shared/error-utils";
import type { PurchaseExportFilters } from "./purchase-types";

type PreviewData = {
  headers: string[];
  rows: unknown[][];
  rowCount: number;
  totalAmount: number;
  filename: string;
};

type PreviewRow = { cells: unknown[] };

const TYPE_LABEL: Record<PurchaseExportType, string> = {
  detail: "采购明细",
  order: "采购单汇总",
  category: "类别汇总",
  supplier: "供应商汇总",
};

export function PurchaseExportDialog({
  open,
  onOpenChange,
  filters,
  stores,
  suppliers,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  filters: PurchaseExportFilters;
  stores: Array<{ id: number; name: string }>;
  suppliers: Array<{ id: number; name: string }>;
}) {
  const [type, setType] = useState<PurchaseExportType>("detail");
  const [rangeMode, setRangeMode] = useState<"filter" | "today" | "week" | "month" | "custom">("filter");
  const [startDate, setStartDate] = useState(filters.startDate ?? "");
  const [endDate, setEndDate] = useState(filters.endDate ?? "");
  const [storeId, setStoreId] = useState(filters.storeId ? String(filters.storeId) : "");
  const [supplierId, setSupplierId] = useState(filters.supplierId ? String(filters.supplierId) : "");
  const [status, setStatus] = useState<"normal" | "all" | "void">(filters.status ?? "normal");
  const [preview, setPreview] = useState<PreviewData | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [exporting, setExporting] = useState(false);

  const params = useMemo(() => {
    const search = new URLSearchParams({ type, status });
    const today = toDateInputValue(new Date());
    if (rangeMode === "filter") {
      if (filters.startDate) search.set("startDate", filters.startDate);
      if (filters.endDate) search.set("endDate", filters.endDate);
    } else if (rangeMode === "today") {
      search.set("startDate", today);
      search.set("endDate", today);
    } else if (rangeMode === "week") {
      const day = new Date(`${today}T00:00:00`);
      const offset = (day.getDay() + 6) % 7;
      day.setDate(day.getDate() - offset);
      const end = new Date(day);
      end.setDate(end.getDate() + 6);
      search.set("startDate", toDateInputValue(day));
      search.set("endDate", toDateInputValue(end));
    } else if (rangeMode === "month") {
      search.set("startDate", `${today.slice(0, 7)}-01`);
      const monthEnd = new Date(`${today.slice(0, 7)}-01T00:00:00`);
      monthEnd.setMonth(monthEnd.getMonth() + 1);
      monthEnd.setDate(0);
      search.set("endDate", toDateInputValue(monthEnd));
    } else {
      if (startDate) search.set("startDate", startDate);
      if (endDate) search.set("endDate", endDate);
    }
    if (rangeMode === "filter" && filters.q) search.set("q", filters.q);
    if (storeId) search.set("storeId", storeId);
    if (supplierId) search.set("supplierId", supplierId);
    return search;
  }, [type, status, rangeMode, startDate, endDate, storeId, supplierId, filters.startDate, filters.endDate, filters.q]);

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setPreviewLoading(true);
      setPreview(null);
      try {
        const search = new URLSearchParams(params);
        search.set("preview", "1");
        search.set("limit", "6");
        const data = await apiGet<PreviewData>(
          `/api/purchase-orders/export?${search.toString()}`,
          { signal: controller.signal }
        );
        setPreview(data);
      } catch (error) {
        if (!(error instanceof DOMException && error.name === "AbortError")) {
          setPreview(null);
          toast.error(getErrorMessage(error));
        }
      } finally {
        if (!controller.signal.aborted) setPreviewLoading(false);
      }
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [open, params]);

  const previewRows = useMemo<PreviewRow[]>(
    () => preview?.rows.map((cells) => ({ cells })) ?? [],
    [preview]
  );
  const previewColumns = useMemo<ColumnDef<PreviewRow>[]>(
    () => (preview?.headers ?? []).map((header, index) => ({
      header,
      cell: (row) => String(row.cells[index] ?? "—"),
      className: index === 0 ? "w-[160px]" : "min-w-[120px]",
    })),
    [preview]
  );

  const exportCsv = async () => {
    setExporting(true);
    try {
      const downloaded = await apiDownload(`/api/purchase-orders/export?${params.toString()}`);
      const filename = downloaded.filename === "export.csv"
        ? preview?.filename ?? `${TYPE_LABEL[type]}.csv`
        : downloaded.filename;
      const url = URL.createObjectURL(downloaded.blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = filename;
      anchor.click();
      URL.revokeObjectURL(url);
      toast.success("导出完成");
      onOpenChange(false);
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setExporting(false);
    }
  };

  return (
    <WorkbenchDialog
      open={open}
      onOpenChange={onOpenChange}
      disablePointerDismissal
      title="导出采购数据"
      description="选择范围后右侧实时预览，确认无误再导出"
      bodyClassName="overflow-hidden"
      footer={
        <DialogFooter>
          <SkeuButton variant="outline" onClick={() => onOpenChange(false)}>取消</SkeuButton>
          <SkeuButton onClick={exportCsv} disabled={exporting || previewLoading || !preview || preview.rowCount === 0}>
            <Download className="h-4 w-4" />
            {exporting ? "导出中..." : "导出数据"}
          </SkeuButton>
        </DialogFooter>
      }
    >
      <div className="grid h-full min-h-0 grid-cols-[300px_minmax(0,1fr)] overflow-hidden xl:grid-cols-[340px_minmax(0,1fr)]">
        <aside className="min-h-0 space-y-4 overflow-auto border-r border-skeu-border bg-muted/20 p-4">
          <FormSection title="导出内容" cols={1}>
            <TileGroup
              value={type}
              onChange={(value) => setType(value as PurchaseExportType)}
              options={PURCHASE_EXPORT_TYPE_VALUES.map((value) => ({ value, label: TYPE_LABEL[value] }))}
            />
          </FormSection>

          <FormSection title="导出范围" cols={2}>
            <FormField label="时间范围">
              <SelectField ariaLabel="导出时间范围" value={rangeMode} onChange={(value) => setRangeMode(value as typeof rangeMode)} options={[
                { value: "filter", label: "当前筛选" },
                { value: "today", label: "今日" },
                { value: "week", label: "本周" },
                { value: "month", label: "本月" },
                { value: "custom", label: "自定义" },
              ]} />
            </FormField>
            <FormField label="单据状态">
              <SelectField ariaLabel="导出单据状态" value={status} onChange={(value) => setStatus(value as typeof status)} options={[
                { value: "normal", label: "仅正常" },
                { value: "all", label: "包含作废" },
                { value: "void", label: "仅作废" },
              ]} />
            </FormField>
            {rangeMode === "custom" ? (
              <FormField label="自定义时间" className="col-span-2">
                <DateRangePicker value={{ startDate, endDate }} onChange={(value: DateRangeValue) => { setStartDate(value.startDate); setEndDate(value.endDate); }} />
              </FormField>
            ) : null}
            <FormField label="门店">
              <SelectField ariaLabel="导出门店" value={storeId} onChange={setStoreId} options={[{ value: "", label: "全部门店" }, ...stores.map((store) => ({ value: String(store.id), label: store.name }))]} />
            </FormField>
            <FormField label="供应商">
              <SelectField ariaLabel="导出供应商" value={supplierId} onChange={setSupplierId} options={[{ value: "", label: "全部供应商" }, ...suppliers.map((supplier) => ({ value: String(supplier.id), label: supplier.name }))]} />
            </FormField>
          </FormSection>
        </aside>

        <section className="flex min-h-0 min-w-0 flex-col p-4">
          <div className="mb-3 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h3 className="text-base font-bold">导出预览</h3>
              <p className="truncate text-xs text-muted-foreground">{preview?.filename ?? "正在生成预览..."}</p>
            </div>
            {previewLoading ? <Loader2 className="h-4 w-4 shrink-0 animate-spin text-muted-foreground" /> : null}
          </div>

          <div className="mb-3 grid grid-cols-3 gap-2">
            <MetricCard icon={List} label="记录数" value={preview?.rowCount ?? 0} tone="blue" className="min-w-0" />
            <MetricCard icon={WalletCards} label="合计金额" value={formatMoney(preview?.totalAmount ?? 0)} tone="orange" className="min-w-0" />
            <MetricCard icon={Columns3} label="字段数" value={preview?.headers.length ?? 0} tone="green" className="min-w-0" />
          </div>

          <div className="min-h-0 flex-1 overflow-hidden rounded-lg border border-skeu-border bg-card">
            {previewLoading ? <LoadingState type="table" rows={6} /> : preview && preview.rows.length > 0 ? (
              <DataTable<PreviewRow>
                data={previewRows}
                columns={previewColumns}
                fillHeight
                tableClassName="min-w-max"
              />
            ) : (
              <EmptyState title="当前范围暂无数据" description="请调整导出范围后重试" className="h-full" />
            )}
          </div>
        </section>
      </div>
    </WorkbenchDialog>
  );
}
