"use client";

import { useCallback, useEffect, useState } from "react";
import { WalletCards, ReceiptText, List, Truck } from "lucide-react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { MetricCard } from "@/app/components/ui/metric-card";
import { DateRangePicker, type DateRangeValue } from "@/app/components/ui/date-range-picker";
import { SelectField } from "@/app/components/ui/select-field";
import { DataTable } from "@/app/components/ui/data-table";
import { EmptyValue } from "@/app/components/ui/empty-value";
import { PurchaseCategoryTag } from "@/app/components/ui/purchase-category-tag";
import { apiGet } from "@/lib/client/api";
import { formatMoney } from "@/lib/shared/display-format";
import { toDateInputValue } from "@/lib/shared/date-format";
import { toast } from "sonner";
import { getErrorMessage } from "@/lib/shared/error-utils";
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
      const result = await apiGet<PurchaseSummary>(`/api/purchase-orders/summary?${params.toString()}`);
      setData(result);
    } catch (error) {
      toast.error(getErrorMessage(error));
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
      <Card className="skeu-panel shrink-0 gap-0 overflow-hidden py-0 ring-0">
        <CardHeader className="skeu-panel-toolbar px-5 py-4">
          <div className="flex flex-wrap items-center gap-2">
            <DateRangePicker value={{ startDate, endDate }} onChange={(value: DateRangeValue) => { setStartDate(value.startDate); setEndDate(value.endDate); }} presets={PURCHASE_DATE_RANGE_PRESETS} className="w-[260px] shrink-0" />
            <SelectField ariaLabel="筛选门店" value={storeId} onChange={setStoreId} options={[{ value: "", label: "全部门店" }, ...stores.map((store) => ({ value: String(store.id), label: store.name }))]} placeholder="全部门店" className="w-[144px] shrink-0" />
          </div>
        </CardHeader>
      </Card>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <MetricCard icon={WalletCards} label="采购总额" value={formatMoney(data?.totalAmount ?? 0)} tone="orange" />
        <MetricCard icon={ReceiptText} label="采购单" value={data?.orderCount ?? 0} tone="blue" />
        <MetricCard icon={List} label="原料明细" value={data?.itemCount ?? 0} tone="green" />
        <MetricCard icon={Truck} label="供应商" value={data?.supplierCount ?? 0} tone="violet" />
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 xl:grid-cols-2">
        <Card className="skeu-panel flex min-h-0 min-w-0 flex-col gap-0 overflow-hidden py-0 ring-0">
          <CardHeader className="skeu-panel-toolbar shrink-0 px-5 py-4">
            <h3 className="text-sm font-semibold">按类别汇总</h3>
          </CardHeader>
          <CardContent className="skeu-panel-body flex min-h-0 flex-1 flex-col px-0 pb-0">
            <DataTable
              variant="skeu"
              loading={loading}
              data={data?.categories ?? []}
              fillHeight
              tableClassName="w-full min-w-[440px]"
              columns={[
                { header: "序号", cell: (_row, index) => <span className="text-muted-foreground">{index + 1}</span>, className: "w-[48px]" },
                { header: "类别", cell: (row) => <PurchaseCategoryTag category={row.category} />, className: "min-w-[120px]" },
                { header: "明细数", cell: (row) => <span className="tabular-nums">{row.itemCount}</span>, className: "w-[76px] text-right" },
                { header: "金额", cell: (row) => <span className="font-semibold tabular-nums">{formatMoney(row.amount)}</span>, className: "w-[112px] text-right" },
                { header: "占比", cell: (row) => <span className="tabular-nums">{(row.ratio * 100).toFixed(1)}%</span>, className: "w-[76px] text-right" },
              ]}
              emptyState={{ title: "暂无类别汇总", description: "当前时间范围内没有采购数据" }}
            />
          </CardContent>
        </Card>
        <Card className="skeu-panel flex min-h-0 min-w-0 flex-col gap-0 overflow-hidden py-0 ring-0">
          <CardHeader className="skeu-panel-toolbar shrink-0 px-5 py-4">
            <h3 className="text-sm font-semibold">按供应商汇总</h3>
          </CardHeader>
          <CardContent className="skeu-panel-body flex min-h-0 flex-1 flex-col px-0 pb-0">
            <DataTable
              variant="skeu"
              loading={loading}
              data={data?.suppliers ?? []}
              fillHeight
              tableClassName="w-full min-w-[460px]"
              columns={[
                { header: "序号", cell: (_row, index) => <span className="text-muted-foreground">{index + 1}</span>, className: "w-[48px]" },
                { header: "供应商", cell: (row) => <span className="block truncate font-semibold" title={row.supplierName}>{row.supplierName}</span>, className: "min-w-[136px]" },
                { header: "采购单", cell: (row) => <span className="tabular-nums">{row.orderCount}</span>, className: "w-[76px] text-right" },
                { header: "金额", cell: (row) => <span className="font-semibold tabular-nums">{formatMoney(row.amount)}</span>, className: "w-[112px] text-right" },
                { header: "最近采购", cell: (row) => row.lastDate || <EmptyValue />, className: "w-[104px]" },
              ]}
              emptyState={{ title: "暂无供应商汇总", description: "当前时间范围内没有采购数据" }}
            />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
