"use client";

import { useCallback, useEffect, useState } from "react";
import { WalletCards, ReceiptText, List, Truck } from "lucide-react";
import { MetricCard } from "@/app/components/ui/metric-card";
import { DateRangePicker, type DateRangeValue } from "@/app/components/ui/date-range-picker";
import { ListToolbar } from "@/app/components/ui/list-toolbar";
import { DataTable } from "@/app/components/ui/data-table";
import { SelectField } from "@/app/components/ui/select-field";
import { PurchaseCategoryTag } from "@/app/components/ui/purchase-category-tag";
import { PurchaseOrderStatusTag } from "@/app/components/ui/purchase-order-status-tag";
import { toDateInputValue } from "@/lib/shared/date-format";
import { formatMoney } from "@/lib/shared/display-format";
import { parseObject, parsePaginated } from "@/lib/client/api";
import { toast } from "sonner";
import type { PurchaseExportFilters, PurchaseLedgerRow, PurchaseSummary } from "./purchase-types";
import { PURCHASE_DATE_RANGE_PRESETS } from "./purchase-date-range";

export function PurchaseLedgerTab({
  stores,
  suppliers,
  onSelectOrder,
  onFiltersChange,
}: {
  stores: Array<{ id: number; name: string }>;
  suppliers: Array<{ id: number; name: string }>;
  onSelectOrder: (orderId: number) => void;
  onFiltersChange?: (filters: PurchaseExportFilters) => void;
}) {
  const today = toDateInputValue(new Date());
  const [dateRange, setDateRange] = useState<DateRangeValue>({ startDate: today, endDate: today });
  const [storeId, setStoreId] = useState("");
  const [supplierId, setSupplierId] = useState("");
  const [status, setStatus] = useState("正常");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [rows, setRows] = useState<PurchaseLedgerRow[]>([]);
  const [summary, setSummary] = useState<PurchaseSummary | null>(null);
  const [totalItems, setTotalItems] = useState(0);
  const [loading, setLoading] = useState(true);

  const activeRange = dateRange;

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
      if (activeRange.startDate) params.set("startDate", activeRange.startDate);
      if (activeRange.endDate) params.set("endDate", activeRange.endDate);
      if (storeId) params.set("storeId", storeId);
      if (supplierId) params.set("supplierId", supplierId);
      if (status) params.set("status", status);
      if (search.trim()) params.set("q", search.trim());

      const [ledgerResponse, summaryResponse] = await Promise.all([
        fetch(`/api/purchase-orders/ledger?${params.toString()}`),
        fetch(`/api/purchase-orders/summary?${params.toString()}`),
      ]);
      const [ledger, metrics] = await Promise.all([
        parsePaginated<PurchaseLedgerRow>(ledgerResponse),
        parseObject<PurchaseSummary>(summaryResponse),
      ]);
      setRows(ledger.items);
      setTotalItems(ledger.totalItems);
      setSummary(metrics);
    } catch {
      toast.error("获取采购流水失败");
    } finally {
      setLoading(false);
    }
  }, [activeRange.startDate, activeRange.endDate, storeId, supplierId, status, search, page, pageSize]);

  /* eslint-disable react-hooks/set-state-in-effect -- 数据获取 effect：React 官方推荐模式 */
  useEffect(() => { void fetchData(); }, [fetchData]);
  /* eslint-enable react-hooks/set-state-in-effect */

  useEffect(() => {
    onFiltersChange?.({
      startDate: activeRange.startDate || undefined,
      endDate: activeRange.endDate || undefined,
      storeId: storeId ? Number(storeId) : undefined,
      supplierId: supplierId ? Number(supplierId) : undefined,
      q: search.trim() || undefined,
      status: status === "正常" ? "normal" : status === "已作废" ? "void" : "all",
    });
  }, [activeRange.startDate, activeRange.endDate, storeId, supplierId, status, search, onFiltersChange]);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <div className="skeu-panel-toolbar rounded-lg border border-skeu-border bg-white p-3">
        <ListToolbar
          searchValue={search}
          onSearchChange={(value) => { setSearch(value); setPage(1); }}
          searchPlaceholder="搜索原料、供应商、采购人"
          onReset={() => { setDateRange({ startDate: today, endDate: today }); setStoreId(""); setSupplierId(""); setStatus("正常"); setSearch(""); setPage(1); }}
          hasFilters={dateRange.startDate !== today || dateRange.endDate !== today || !!storeId || !!supplierId || status !== "正常" || !!search}
        >
          <DateRangePicker value={dateRange} onChange={(value) => { setDateRange(value); setPage(1); }} referenceDate={today} presets={PURCHASE_DATE_RANGE_PRESETS} className="w-[300px] shrink-0" />
          <SelectField value={storeId} onChange={(value) => { setStoreId(value); setPage(1); }} options={[{ value: "", label: "全部门店" }, ...stores.map((store) => ({ value: String(store.id), label: store.name }))]} placeholder="全部门店" className="w-[150px] shrink-0" />
          <SelectField value={supplierId} onChange={(value) => { setSupplierId(value); setPage(1); }} options={[{ value: "", label: "全部供应商" }, ...suppliers.map((supplier) => ({ value: String(supplier.id), label: supplier.name }))]} placeholder="全部供应商" className="w-[160px] shrink-0" />
          <SelectField value={status} onChange={(value) => { setStatus(value); setPage(1); }} options={[{ value: "正常", label: "正常" }, { value: "已作废", label: "已作废" }, { value: "", label: "全部状态" }]} placeholder="全部状态" className="w-[130px] shrink-0" />
        </ListToolbar>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard icon={WalletCards} label="采购金额" value={formatMoney(summary?.totalAmount ?? 0)} tone="orange" />
        <MetricCard icon={ReceiptText} label="采购单" value={summary?.orderCount ?? 0} tone="blue" />
        <MetricCard icon={List} label="原料明细" value={summary?.itemCount ?? 0} tone="green" />
        <MetricCard icon={Truck} label="供应商" value={summary?.supplierCount ?? 0} tone="violet" />
      </div>

      <DataTable<PurchaseLedgerRow>
        variant="skeu"
        loading={loading}
        data={rows}
        onRowClick={(row) => onSelectOrder(row.orderId)}
        columns={[
          { header: "日期", cell: (row) => row.purchaseDate },
          { header: "门店", cell: (row) => row.storeName },
          { header: "供应商", cell: (row) => <span className="font-semibold">{row.supplierName}</span> },
          { header: "原料", cell: (row) => <span className="font-semibold text-primary">{row.ingredientName}</span> },
          { header: "类别", cell: (row) => <PurchaseCategoryTag category={row.expenseCategory} /> },
          { header: "采购数量", cell: (row) => `${row.qty} ${row.purchaseUnit}` },
          { header: "单价", cell: (row) => formatMoney(row.unitPrice) },
          { header: "金额", cell: (row) => <span className="font-semibold tabular-nums text-primary">{formatMoney(row.amount)}</span> },
          { header: "采购人", cell: (row) => row.purchaserName || "—" },
          { header: "状态", cell: (row) => <PurchaseOrderStatusTag status={row.status} /> },
        ]}
        pagination={{
          currentPage: page,
          totalPages: Math.max(1, Math.ceil(totalItems / pageSize)),
          totalItems,
          pageSize,
          onPageChange: setPage,
          onPageSizeChange: (size) => { setPageSize(size); setPage(1); },
          totalLabel: `共 ${totalItems} 条`,
          showPageSize: true,
        }}
        emptyState={{ title: "暂无采购流水", description: "当前筛选条件下没有采购记录" }}
      />
    </div>
  );
}
