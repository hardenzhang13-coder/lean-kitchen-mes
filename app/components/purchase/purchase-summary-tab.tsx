"use client";

import { useCallback, useEffect, useState } from "react";
import { WalletCards, ReceiptText, List, Truck } from "lucide-react";
import { MetricCard } from "@/app/components/ui/metric-card";
import { DateRangePicker, type DateRangeValue } from "@/app/components/ui/date-range-picker";
import { SelectField } from "@/app/components/ui/select-field";
import { DataTable } from "@/app/components/ui/data-table";
import { PurchaseCategoryTag } from "@/app/components/ui/purchase-category-tag";
import { parseObject } from "@/lib/client/api";
import { formatMoney } from "@/lib/shared/display-format";
import { toDateInputValue } from "@/lib/shared/date-format";
import { toast } from "sonner";
import type { PurchaseExportFilters, PurchaseSummary } from "./purchase-types";
import { PURCHASE_DATE_RANGE_PRESETS } from "./purchase-date-range";

export function PurchaseSummaryTab({ stores, onFiltersChange }: { stores: Array<{ id: number; name: string }>; onFiltersChange?: (filters: PurchaseExportFilters) => void }) {
  const today = toDateInputValue(new Date());
  const [startDate, setStartDate] = useState(`${today.slice(0, 7)}-01`);
  const [endDate, setEndDate] = useState(today);
  const [storeId, setStoreId] = useState("");
  const [data, setData] = useState<PurchaseSummary | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ startDate, endDate });
      if (storeId) params.set("storeId", storeId);
      const res = await fetch(`/api/purchase-orders/summary?${params.toString()}`);
      const json = await parseObject<PurchaseSummary>(res);
      setData(json);
    } catch {
      toast.error("获取采购汇总失败");
    } finally {
      setLoading(false);
    }
  }, [startDate, endDate, storeId]);

  /* eslint-disable react-hooks/set-state-in-effect -- 数据获取 effect：React 官方推荐模式 */
  useEffect(() => { void fetchData(); }, [fetchData]);
  /* eslint-enable react-hooks/set-state-in-effect */

  useEffect(() => {
    onFiltersChange?.({
      startDate,
      endDate,
      storeId: storeId ? Number(storeId) : undefined,
      status: "normal",
    });
  }, [startDate, endDate, storeId, onFiltersChange]);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <div className="skeu-panel-toolbar flex flex-wrap items-end gap-2 rounded-lg border border-skeu-border bg-white p-3">
        <DateRangePicker value={{ startDate, endDate }} onChange={(value: DateRangeValue) => { setStartDate(value.startDate); setEndDate(value.endDate); }} presets={PURCHASE_DATE_RANGE_PRESETS} className="w-[300px] shrink-0" />
        <SelectField value={storeId} onChange={setStoreId} options={[{ value: "", label: "全部门店" }, ...stores.map((store) => ({ value: String(store.id), label: store.name }))]} placeholder="全部门店" className="w-[160px] shrink-0" />
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard icon={WalletCards} label="采购总额" value={formatMoney(data?.totalAmount ?? 0)} tone="orange" />
        <MetricCard icon={ReceiptText} label="采购单" value={data?.orderCount ?? 0} tone="blue" />
        <MetricCard icon={List} label="原料明细" value={data?.itemCount ?? 0} tone="green" />
        <MetricCard icon={Truck} label="供应商" value={data?.supplierCount ?? 0} tone="violet" />
      </div>

      <div className="grid min-h-0 flex-1 gap-4 xl:grid-cols-2">
        <DataTable
          variant="skeu"
          loading={loading}
          data={data?.categories ?? []}
          columns={[
            { header: "类别", cell: (row) => <PurchaseCategoryTag category={row.category} /> },
            { header: "明细数", cell: (row) => row.itemCount },
            { header: "金额", cell: (row) => <span className="font-semibold tabular-nums">{formatMoney(row.amount)}</span> },
            { header: "占比", cell: (row) => `${(row.ratio * 100).toFixed(1)}%` },
          ]}
          emptyState={{ title: "暂无类别汇总", description: "当前时间范围内没有采购数据" }}
        />
        <DataTable
          variant="skeu"
          loading={loading}
          data={data?.suppliers ?? []}
          columns={[
            { header: "供应商", cell: (row) => <span className="font-semibold">{row.supplierName}</span> },
            { header: "采购单", cell: (row) => row.orderCount },
            { header: "金额", cell: (row) => <span className="font-semibold tabular-nums">{formatMoney(row.amount)}</span> },
            { header: "最近采购", cell: (row) => row.lastDate },
          ]}
          emptyState={{ title: "暂无供应商汇总", description: "当前时间范围内没有采购数据" }}
        />
      </div>
    </div>
  );
}
