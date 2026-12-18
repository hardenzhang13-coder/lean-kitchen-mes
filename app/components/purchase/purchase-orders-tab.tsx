"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Pencil } from "lucide-react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { ListToolbar } from "@/app/components/ui/list-toolbar";
import { DataTable } from "@/app/components/ui/data-table";
import { EmptyValue } from "@/app/components/ui/empty-value";
import { SelectField } from "@/app/components/ui/select-field";
import { DateRangePicker, type DateRangeValue } from "@/app/components/ui/date-range-picker";
import { PurchaseOrderStatusTag } from "@/app/components/ui/purchase-order-status-tag";
import { SkeuActionButton } from "@/app/components/ui/skeu-row-action";
import { toDateInputValue } from "@/lib/shared/date-format";
import { formatMoney } from "@/lib/shared/display-format";
import { DEFAULT_PAGE_SIZE } from "@/lib/client/use-pagination";
import { apiGetPaginated } from "@/lib/client/api";
import { toast } from "sonner";
import { getErrorMessage } from "@/lib/shared/error-utils";
import type { PurchaseExportFilters, PurchaseOrder } from "./purchase-types";
import { PURCHASE_DATE_RANGE_PRESETS } from "./purchase-date-range";
import { PURCHASE_ORDER_STATUS } from "@/lib/shared/purchase";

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
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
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
      const result = await apiGetPaginated<PurchaseOrder>(`/api/purchase-orders?${params.toString()}`);
      setOrders(result.items);
      setTotalItems(result.totalItems);
    } catch (error) {
      toast.error(getErrorMessage(error));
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
      status: status === PURCHASE_ORDER_STATUS.NORMAL ? "normal" : status === PURCHASE_ORDER_STATUS.VOIDED ? "void" : "all",
    });
  }, [dateRange.startDate, dateRange.endDate, storeId, supplierId, status, search, onFiltersChange]);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <Card className="skeu-panel flex min-h-0 flex-1 flex-col gap-0 overflow-hidden py-0 ring-0">
        <CardHeader className="skeu-panel-toolbar shrink-0 px-5 py-4">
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
            <SelectField value={status} onChange={(value) => { setStatus(value); setPage(1); }} options={[{ value: "", label: "全部状态" }, { value: PURCHASE_ORDER_STATUS.NORMAL, label: "正常" }, { value: PURCHASE_ORDER_STATUS.VOIDED, label: "已作废" }]} placeholder="全部状态" className="w-[130px]" />
          </ListToolbar>
        </CardHeader>
        <CardContent className="skeu-panel-body flex min-h-0 flex-1 flex-col px-0 pb-0">
          <DataTable<PurchaseOrder>
            variant="skeu"
            loading={loading}
            data={orders}
            fillHeight
            tableClassName="min-w-max"
            onRowClick={(order) => onSelectOrder(order.id)}
            columns={[
              { header: "序号", cell: (_order, index) => <span className="text-muted-foreground">{(page - 1) * pageSize + index + 1}</span>, className: "w-[56px]" },
              { header: "采购日期", cell: (order) => order.purchaseDate.slice(0, 10), className: "w-[110px]" },
              { header: "供应商", cell: (order) => <span className="font-semibold">{order.supplierName}</span>, className: "w-[160px]" },
              { header: "门店", cell: (order) => <span className="font-semibold">{order.storeName}</span>, className: "w-[120px]" },
              { header: "明细项", cell: (order) => <span className="tabular-nums">{order.itemCount} 项</span>, className: "w-[80px]" },
              { header: "金额", cell: (order) => <span className="font-semibold tabular-nums">{formatMoney(order.totalAmount)}</span>, className: "w-[120px] text-right" },
              { header: "采购人", cell: (order) => order.purchaserName || <EmptyValue />, className: "w-[110px]" },
              { header: "录入人", cell: (order) => order.createdBy?.name || order.createdBy?.username || <EmptyValue />, className: "w-[110px]" },
              { header: "状态", cell: (order) => <PurchaseOrderStatusTag status={order.status} />, className: "w-[90px]" },
            ]}
            rowActions={(order) => order.status === PURCHASE_ORDER_STATUS.NORMAL ? (
              <SkeuActionButton
                label="编辑"
                tone="soft"
                icon={<Pencil className="h-4 w-4" />}
                onClick={(event) => {
                  event.stopPropagation();
                  router.push(`/purchases/${order.id}/edit`);
                }}
              />
            ) : <EmptyValue />}
            actionsWidth="w-[88px]"
            pagination={{
              currentPage: page,
              totalPages: Math.max(1, Math.ceil(totalItems / pageSize)),
              totalItems,
              pageSize,
              onPageChange: setPage,
              onPageSizeChange: (size) => { setPageSize(size); setPage(1); },
            }}
            emptyState={{ title: "暂无采购单", description: "当前筛选条件下没有采购单" }}
          />
        </CardContent>
      </Card>
    </div>
  );
}
