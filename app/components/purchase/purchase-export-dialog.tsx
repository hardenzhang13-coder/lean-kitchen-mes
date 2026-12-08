"use client";

import { useEffect, useMemo, useState } from "react";
import { Download, Loader2 } from "lucide-react";
import { FormDialog } from "@/app/components/ui/form-dialog";
import { AppDialogContent } from "@/app/components/ui/app-dialog";
import { DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { SkeuButton } from "@/app/components/ui/skeu-button";
import { SelectField } from "@/app/components/ui/select-field";
import { DateRangePicker, type DateRangeValue } from "@/app/components/ui/date-range-picker";
import {
  PURCHASE_EXPORT_TYPE_VALUES,
  type PurchaseExportType,
} from "@/lib/shared/purchase";
import { parseObject } from "@/lib/client/api";
import { toast } from "sonner";
import { toDateInputValue } from "@/lib/shared/date-format";
import { formatMoney } from "@/lib/shared/display-format";
import type { PurchaseExportFilters } from "./purchase-types";

type PreviewData = {
  headers: string[];
  rows: unknown[][];
  rowCount: number;
  totalAmount: number;
  filename: string;
};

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
        const res = await fetch(`/api/purchase-orders/export?${search.toString()}`, { signal: controller.signal });
        const data = await parseObject<PreviewData>(res);
        if (!data) {
          toast.error("生成导出预览失败");
          return;
        }
        setPreview(data);
      } catch (error) {
        if (!(error instanceof DOMException && error.name === "AbortError")) {
          setPreview(null);
          toast.error("生成导出预览失败");
        }
      } finally {
        setPreviewLoading(false);
      }
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [open, params]);

  const exportCsv = async () => {
    setExporting(true);
    try {
      const res = await fetch(`/api/purchase-orders/export?${params.toString()}`);
      if (!res.ok) { toast.error("导出失败"); return; }
      const disposition = res.headers.get("Content-Disposition") ?? "";
      const match = disposition.match(/filename\*=UTF-8''([^;]+)/);
      const filename = match ? decodeURIComponent(match[1]) : preview?.filename ?? `${TYPE_LABEL[type]}.csv`;
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = filename;
      anchor.click();
      URL.revokeObjectURL(url);
      toast.success("导出完成");
      onOpenChange(false);
    } catch {
      toast.error("导出失败");
    } finally {
      setExporting(false);
    }
  };

  return (
    <FormDialog open={open} onOpenChange={onOpenChange}>
      <AppDialogContent size="workbench" className="flex h-[min(760px,calc(100dvh-24px))] flex-col overflow-hidden">
        <DialogHeader>
          <DialogTitle>导出采购数据</DialogTitle>
          <p className="text-xs text-muted-foreground">选择范围后右侧实时预览，确认无误再导出</p>
        </DialogHeader>

        <div className="grid min-h-0 flex-1 grid-cols-[360px_minmax(0,1fr)] overflow-hidden">
          <aside className="min-h-0 space-y-4 overflow-auto border-r border-skeu-border bg-[#fdfbf9] p-4">
            <section>
              <div className="mb-2 text-xs font-bold text-muted-foreground">导出内容</div>
              <div className="grid grid-cols-2 gap-2">
                {PURCHASE_EXPORT_TYPE_VALUES.map((value) => (
                  <label key={value} className={`cursor-pointer rounded-lg border p-2.5 ${type === value ? "border-orange-300 bg-orange-50" : "border-skeu-border bg-white"}`}>
                    <input type="radio" name="purchase-export-type" value={value} checked={type === value} onChange={() => setType(value)} className="mr-2 accent-orange-600" />
                    <span className="text-sm font-semibold">{TYPE_LABEL[value]}</span>
                  </label>
                ))}
              </div>
            </section>

            <section className="grid grid-cols-2 gap-2">
              <label className="space-y-1 text-xs font-semibold text-muted-foreground">时间范围
                <SelectField value={rangeMode} onChange={(value) => setRangeMode(value as typeof rangeMode)} options={[
                  { value: "filter", label: "当前筛选" },
                  { value: "today", label: "今日" },
                  { value: "week", label: "本周" },
                  { value: "month", label: "本月" },
                  { value: "custom", label: "自定义" },
                ]} />
              </label>
              <label className="space-y-1 text-xs font-semibold text-muted-foreground">单据状态
                <SelectField value={status} onChange={(value) => setStatus(value as typeof status)} options={[
                  { value: "normal", label: "仅正常" },
                  { value: "all", label: "包含作废" },
                  { value: "void", label: "仅作废" },
                ]} />
              </label>
              {rangeMode === "custom" && (
                <label className="col-span-2 space-y-1 text-xs font-semibold text-muted-foreground">自定义时间
                  <DateRangePicker value={{ startDate, endDate }} onChange={(value: DateRangeValue) => { setStartDate(value.startDate); setEndDate(value.endDate); }} />
                </label>
              )}
              <label className="space-y-1 text-xs font-semibold text-muted-foreground">门店
                <SelectField value={storeId} onChange={setStoreId} options={[{ value: "", label: "全部门店" }, ...stores.map((store) => ({ value: String(store.id), label: store.name }))]} />
              </label>
              <label className="space-y-1 text-xs font-semibold text-muted-foreground">供应商
                <SelectField value={supplierId} onChange={setSupplierId} options={[{ value: "", label: "全部供应商" }, ...suppliers.map((supplier) => ({ value: String(supplier.id), label: supplier.name }))]} />
              </label>
            </section>

          </aside>

          <section className="flex min-h-0 flex-col p-4">
            <div className="mb-3 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold">导出预览</h3>
                <p className="text-xs text-muted-foreground">{preview?.filename ?? "正在生成预览..."}</p>
              </div>
              {previewLoading && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
            </div>

            <div className="mb-3 grid grid-cols-3 gap-2">
              <div className="rounded-lg border bg-white px-3 py-2"><div className="text-xs text-muted-foreground">记录数</div><div className="font-bold">{preview?.rowCount ?? 0}</div></div>
              <div className="rounded-lg border bg-white px-3 py-2"><div className="text-xs text-muted-foreground">合计金额</div><div className="font-bold text-primary">{formatMoney(preview?.totalAmount ?? 0)}</div></div>
              <div className="rounded-lg border bg-white px-3 py-2"><div className="text-xs text-muted-foreground">字段数</div><div className="font-bold">{preview?.headers.length ?? 0}</div></div>
            </div>

            <div className="min-h-0 flex-1 overflow-auto rounded-lg border bg-white">
              {preview && preview.rows.length > 0 ? (
                <table className="w-full text-sm">
                  <thead className="sticky top-0 bg-[#f6f3ef]">
                    <tr>{preview.headers.map((header) => <th key={header} className="whitespace-nowrap border-b px-3 py-2 text-left text-xs font-semibold text-muted-foreground">{header}</th>)}</tr>
                  </thead>
                  <tbody>
                    {preview.rows.map((row, rowIndex) => (
                      <tr key={rowIndex} className="border-b last:border-0">
                        {row.map((cell, cellIndex) => <td key={cellIndex} className="whitespace-nowrap px-3 py-2">{String(cell ?? "—")}</td>)}
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <div className="flex h-full items-center justify-center text-sm text-muted-foreground">当前范围暂无数据</div>
              )}
            </div>
          </section>
        </div>

        <DialogFooter>
          <SkeuButton variant="outline" onClick={() => onOpenChange(false)}>取消</SkeuButton>
          <SkeuButton onClick={exportCsv} disabled={exporting || previewLoading || !preview || preview.rowCount === 0}>
            <Download className="h-4 w-4" />
            {exporting ? "导出中..." : "导出数据"}
          </SkeuButton>
        </DialogFooter>
      </AppDialogContent>
    </FormDialog>
  );
}
