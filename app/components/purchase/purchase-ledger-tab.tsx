"use client";

import { useEffect, useState } from "react";
import { WalletCards, ReceiptText, List, Truck } from "lucide-react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { MetricCard } from "@/app/components/ui/metric-card";
import { DateRangePicker, type DateRangeValue } from "@/app/components/ui/date-range-picker";
import { ListToolbar } from "@/app/components/ui/list-toolbar";
import { DataTable } from "@/app/components/ui/data-table";
import { EmptyValue } from "@/app/components/ui/empty-value";
import { SelectField } from "@/app/components/ui/select-field";
import { PurchaseCategoryTag } from "@/app/components/ui/purchase-category-tag";
import { PurchaseOrderStatusTag } from "@/app/components/ui/purchase-order-status-tag";
import { toDateInputValue } from "@/lib/shared/date-format";
import { formatMoney } from "@/lib/shared/display-format";
import { DEFAULT_PAGE_SIZE } from "@/lib/client/use-pagination";
import { apiGet, apiGetPaginated } from "@/lib/client/api";
import { toast } from "sonner";
import { getErrorMessage } from "@/lib/shared/error-utils";
import type { PurchaseExportFilters, PurchaseLedgerRow, PurchaseSummary } from "./purchase-types";
import { PURCHASE_DATE_RANGE_PRESETS } from "./purchase-date-range";
import { PURCHASE_ORDER_STATUS } from "@/lib/shared/purchase";

export function PurchaseLedgerTab({
  stores,
  suppliers,
  onSelectRow,
  onFiltersChange,
}: {
  stores: Array<{ id: number; name: string }>;
  suppliers: Array<{ id: number; name: string }>;
  onSelectRow: (row: PurchaseLedgerRow) => void;
  onFiltersChange?: (filters: PurchaseExportFilters) => void;
}) {
  const today = toDateInputValue(new Date());
  const [dateRange, setDateRange] = useState<DateRangeValue>({ startDate: today, endDate: today });
  const [storeId, setStoreId] = useState("");
  const [supplierId, setSupplierId] = useState("");
  const [status, setStatus] = useState<string>(PURCHASE_ORDER_STATUS.NORMAL);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [rows, setRows] = useState<PurchaseLedgerRow[]>([]);
  const [summary, setSummary] = useState<PurchaseSummary | null>(null);
  const [totalItems, setTotalItems] = useState(0);
  const [loading, setLoading] = useState(true);

  const activeRange = dateRange;

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
    }, 250);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
        if (activeRange.startDate) params.set("startDate", activeRange.startDate);
        if (activeRange.endDate) params.set("endDate", activeRange.endDate);
        if (storeId) params.set("storeId", storeId);
        if (supplierId) params.set("supplierId", supplierId);
        if (status) params.set("status", status);
        if (debouncedSearch) params.set("q", debouncedSearch);

        const [ledger, metrics] = await Promise.all([
          apiGetPaginated<PurchaseLedgerRow>(`/api/purchase-orders/ledger?${params.toString()}`, {
            signal: controller.signal,
          }),
          apiGet<PurchaseSummary>(`/api/purchase-orders/summary?${params.toString()}`, {
            signal: controller.signal,
          }),
        ]);
        if (!active) return;
        setRows(ledger.items);
        setTotalItems(ledger.totalItems);
        setSummary(metrics);
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
        toast.error(getErrorMessage(error));
      } finally {
        if (active && !controller.signal.aborted) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
      controller.abort();
    };
  }, [activeRange.startDate, activeRange.endDate, storeId, supplierId, status, debouncedSearch, page, pageSize]);

  useEffect(() => {
    onFiltersChange?.({
      startDate: activeRange.startDate || undefined,
      endDate: activeRange.endDate || undefined,
      storeId: storeId ? Number(storeId) : undefined,
      supplierId: supplierId ? Number(supplierId) : undefined,
      q: debouncedSearch || undefined,
      status: status === PURCHASE_ORDER_STATUS.NORMAL ? "normal" : status === PURCHASE_ORDER_STATUS.VOIDED ? "void" : "all",
    });
  }, [activeRange.startDate, activeRange.endDate, storeId, supplierId, status, debouncedSearch, onFiltersChange]);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <MetricCard icon={WalletCards} label="采购金额" value={formatMoney(summary?.totalAmount ?? 0)} tone="orange" />
        <MetricCard icon={ReceiptText} label="采购单" value={summary?.orderCount ?? 0} tone="blue" />
        <MetricCard icon={List} label="原料明细" value={summary?.itemCount ?? 0} tone="green" />
        <MetricCard icon={Truck} label="供应商" value={summary?.supplierCount ?? 0} tone="violet" />
      </div>

      <Card className="skeu-panel flex min-h-0 flex-1 flex-col gap-0 overflow-hidden py-0 ring-0">
        <CardHeader className="skeu-panel-toolbar shrink-0 px-5 py-4">
          <ListToolbar
            searchValue={search}
            onSearchChange={(value) => { setSearch(value); setPage(1); }}
            searchPlaceholder="搜索原料、供应商、采购人"
            onReset={() => {
              setDateRange({ startDate: today, endDate: today });
              setStoreId("");
              setSupplierId("");
              setStatus(PURCHASE_ORDER_STATUS.NORMAL);
              setSearch("");
              setDebouncedSearch("");
              setPage(1);
            }}
            hasFilters={dateRange.startDate !== today || dateRange.endDate !== today || !!storeId || !!supplierId || status !== PURCHASE_ORDER_STATUS.NORMAL || !!search}
          >
            <DateRangePicker value={dateRange} onChange={(value) => { setDateRange(value); setPage(1); }} referenceDate={today} presets={PURCHASE_DATE_RANGE_PRESETS} className="w-[260px] shrink-0" />
            <SelectField ariaLabel="筛选门店" value={storeId} onChange={(value) => { setStoreId(value); setPage(1); }} options={[{ value: "", label: "全部门店" }, ...stores.map((store) => ({ value: String(store.id), label: store.name }))]} placeholder="全部门店" className="w-[136px] shrink-0" />
            <SelectField ariaLabel="筛选供应商" value={supplierId} onChange={(value) => { setSupplierId(value); setPage(1); }} options={[{ value: "", label: "全部供应商" }, ...suppliers.map((supplier) => ({ value: String(supplier.id), label: supplier.name }))]} placeholder="全部供应商" className="w-[144px] shrink-0" />
            <SelectField ariaLabel="筛选状态" value={status} onChange={(value) => { setStatus(value); setPage(1); }} options={[{ value: PURCHASE_ORDER_STATUS.NORMAL, label: "正常" }, { value: PURCHASE_ORDER_STATUS.VOIDED, label: "已作废" }, { value: "", label: "全部状态" }]} placeholder="全部状态" className="w-[116px] shrink-0" />
          </ListToolbar>
        </CardHeader>
        <CardContent className="skeu-panel-body flex min-h-0 flex-1 flex-col px-0 pb-0">
          <DataTable<PurchaseLedgerRow>
            variant="skeu"
            loading={loading}
            data={rows}
            fillHeight
            tableClassName="min-w-max"
            onRowClick={onSelectRow}
            columns={[
              { header: "序号", cell: (_row, index) => <span className="text-muted-foreground">{(page - 1) * pageSize + index + 1}</span>, className: "w-[52px]" },
              { header: "日期", cell: (row) => row.purchaseDate, className: "w-[108px]" },
              { header: "门店", cell: (row) => row.storeName, className: "w-[116px]" },
              { header: "供应商", cell: (row) => <span className="font-semibold">{row.supplierName}</span>, className: "w-[152px]" },
              { header: "原料", cell: (row) => <span className="font-semibold text-primary">{row.ingredientName}</span>, className: "w-[152px]" },
              { header: "类别", cell: (row) => <PurchaseCategoryTag category={row.expenseCategory} />, className: "w-[116px]" },
              { header: "采购数量", cell: (row) => <span className="tabular-nums">{row.qty} {row.purchaseUnit}</span>, className: "w-[96px] text-right" },
              { header: "单价", cell: (row) => <span className="tabular-nums">{formatMoney(row.unitPrice)}</span>, className: "w-[104px] text-right" },
              { header: "金额", cell: (row) => <span className="font-semibold tabular-nums text-primary">{formatMoney(row.amount)}</span>, className: "w-[116px] text-right" },
              { header: "采购人", cell: (row) => row.purchaserName || <EmptyValue />, className: "w-[100px]" },
              { header: "状态", cell: (row) => <PurchaseOrderStatusTag status={row.status} />, className: "w-[88px]" },
            ]}
            pagination={{
              currentPage: page,
              totalPages: Math.max(1, Math.ceil(totalItems / pageSize)),
              totalItems,
              pageSize,
              onPageChange: setPage,
              onPageSizeChange: (size) => { setPageSize(size); setPage(1); },
            }}
            emptyState={{ title: "暂无采购流水", description: "当前筛选条件下没有采购记录" }}
          />
        </CardContent>
      </Card>
    </div>
  );
}
