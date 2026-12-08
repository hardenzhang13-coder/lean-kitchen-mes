"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Pencil } from "lucide-react";
import { ListToolbar } from "@/app/components/ui/list-toolbar";
import { DataTable } from "@/app/components/ui/data-table";
import { SelectField } from "@/app/components/ui/select-field";
import { DateRangePicker, type DateRangeValue } from "@/app/components/ui/date-range-picker";
import { PurchaseOrderStatusTag } from "@/app/components/ui/purchase-order-status-tag";
import { SkeuActionButton } from "@/app/components/ui/skeu-row-action";
import { toDateInputValue } from "@/lib/shared/date-format";
import { formatMoney } from "@/lib/shared/display-format";
import { toast } from "sonner";
import type { PurchaseExportFilters, PurchaseOrder } from "./purchase-types";
import { PURCHASE_DATE_RANGE_PRESETS } from "./purchase-date-range";

export function PurchaseOrdersTab({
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
  const router = useRouter();
  const today = toDateInputValue(new Date());
  const [search, setSearch] = useState("");
  const [dateRange, setDateRange] = useState<DateRangeValue>({ startDate: "", endDate: "" });
  const [storeId, setStoreId] = useState("");
  const [supplierId, setSupplierId] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [orders, setOrders] = useState<PurchaseOrder[]>([]);
  const [totalItems, setTotalItems] = useState(0);
  const [loading, setLoading] = useState(true);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
      if (dateRange.startDate) params.set("startDate", dateRange.startDate);
      if (dateRange.endDate) params.set("endDate", dateRange.endDate);
      if (storeId) params.set("storeId", storeId);
      if (supplierId) params.set("supplierId", supplierId);
      if (status) params.set("status", status);
      if (search.trim()) params.set("q", search.trim());
      const res = await fetch(`/api/purchase-orders?${params.toString()}`);
      const json = await res.json();
      setOrders(json.data ?? []);
      setTotalItems(json.pagination?.totalItems ?? 0);
    } catch {
      toast.error("获取采购单失败");
    } finally {
      setLoading(false);
    }
  }, [dateRange.startDate, dateRange.endDate, storeId, supplierId, status, search, page, pageSize]);

  /* eslint-disable react-hooks/set-state-in-effect -- 数据获取 effect：React 官方推荐模式 */
  useEffect(() => { void fetchData(); }, [fetchData]);
  /* eslint-enable react-hooks/set-state-in-effect */

  useEffect(() => {
    onFiltersChange?.({
      startDate: dateRange.startDate || undefined,
      endDate: dateRange.endDate || undefined,
      storeId: storeId ? Number(storeId) : undefined,
      supplierId: supplierId ? Number(supplierId) : undefined,
      q: search.trim() || undefined,
      status: status === "正常" ? "normal" : status === "已作废" ? "void" : "all",
    });
  }, [dateRange.startDate, dateRange.endDate, storeId, supplierId, status, search, onFiltersChange]);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <div className="skeu-panel-toolbar rounded-lg border border-skeu-border bg-white p-3">
        <ListToolbar
          searchValue={search}
          onSearchChange={(value) => { setSearch(value); setPage(1); }}
          searchPlaceholder="搜索单号、供应商、采购人"
          onReset={() => { setSearch(""); setDateRange({ startDate: "", endDate: "" }); setStoreId(""); setSupplierId(""); setStatus(""); setPage(1); }}
          hasFilters={!!dateRange.startDate || !!dateRange.endDate || !!storeId || !!supplierId || !!status || !!search}
        >
          <DateRangePicker value={dateRange} onChange={(value) => { setDateRange(value); setPage(1); }} referenceDate={today} presets={PURCHASE_DATE_RANGE_PRESETS} className="w-[300px] shrink-0" />
          <SelectField value={storeId} onChange={(value) => { setStoreId(value); setPage(1); }} options={[{ value: "", label: "全部门店" }, ...stores.map((store) => ({ value: String(store.id), label: store.name }))]} placeholder="全部门店" className="w-[150px]" />
          <SelectField value={supplierId} onChange={(value) => { setSupplierId(value); setPage(1); }} options={[{ value: "", label: "全部供应商" }, ...suppliers.map((supplier) => ({ value: String(supplier.id), label: supplier.name }))]} placeholder="全部供应商" className="w-[160px]" />
          <SelectField value={status} onChange={(value) => { setStatus(value); setPage(1); }} options={[{ value: "", label: "全部状态" }, { value: "正常", label: "正常" }, { value: "已作废", label: "已作废" }]} placeholder="全部状态" className="w-[130px]" />
        </ListToolbar>
      </div>

      <DataTable<PurchaseOrder>
        variant="skeu"
        loading={loading}
        data={orders}
        onRowClick={(order) => onSelectOrder(order.id)}
        columns={[
          { header: "序号", cell: (_order, index) => (page - 1) * pageSize + index + 1, className: "w-[56px]" },
          { header: "采购日期", cell: (order) => order.purchaseDate.slice(0, 10) },
          { header: "供应商", cell: (order) => <span className="font-semibold">{order.supplierName}</span> },
          { header: "门店", cell: (order) => order.storeName },
          { header: "明细项", cell: (order) => `${order.itemCount} 项` },
          { header: "金额", cell: (order) => <span className="font-semibold tabular-nums">{formatMoney(order.totalAmount)}</span> },
          { header: "采购人", cell: (order) => order.purchaserName || "—" },
          { header: "录入人", cell: (order) => order.createdBy?.name || order.createdBy?.username || "—" },
          { header: "状态", cell: (order) => <PurchaseOrderStatusTag status={order.status} /> },
        ]}
        rowActions={(order) => order.status === "正常" ? (
          <SkeuActionButton
            label="编辑"
            tone="soft"
            icon={<Pencil className="h-4 w-4" />}
            onClick={() => router.push(`/purchases/${order.id}/edit`)}
          />
        ) : null}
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
        emptyState={{ title: "暂无采购单", description: "当前筛选条件下没有采购单" }}
      />
    </div>
  );
}
