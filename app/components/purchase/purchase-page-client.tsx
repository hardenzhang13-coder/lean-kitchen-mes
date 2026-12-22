"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Download, Plus } from "lucide-react";
import { PageHeader } from "@/app/components/ui/page-header";
import { PageShell } from "@/app/components/ui/page-shell";
import { PageTabs } from "@/app/components/ui/page-tabs";
import { SkeuButton } from "@/app/components/ui/skeu-button";
import { PurchaseLedgerTab } from "./purchase-ledger-tab";
import { PurchaseOrdersTab } from "./purchase-orders-tab";
import { PurchaseSummaryTab } from "./purchase-summary-tab";
import { PurchaseOrderDetailSheet } from "./purchase-order-detail-sheet";
import { PurchaseLedgerDetailDialog } from "./purchase-ledger-detail-dialog";
import { PurchaseExportDialog } from "./purchase-export-dialog";
import { apiGet } from "@/lib/client/api";
import { useCurrentAccess } from "@/lib/client/use-current-access";
import { toast } from "sonner";
import { getErrorMessage } from "@/lib/shared/error-utils";
import type { PurchaseExportFilters, PurchaseLedgerRow, PurchaseOrder } from "./purchase-types";

type TabKey = "ledger" | "orders" | "summary";

const TABS = [
  { value: "orders", label: "采购单" },
  { value: "ledger", label: "采购台账" },
  { value: "summary", label: "采购汇总" },
] as const;

export function PurchasePageClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { hasPermission } = useCurrentAccess();
  const canCreate = hasPermission("purchase_order.create");
  const canExport = hasPermission("purchase_order.export");
  const requestedTab = searchParams.get("tab");
  const tab: TabKey = requestedTab === "ledger" || requestedTab === "summary" ? requestedTab : "orders";
  const [stores, setStores] = useState<Array<{ id: number; name: string }>>([]);
  const [suppliers, setSuppliers] = useState<Array<{ id: number; name: string }>>([]);
  const [selectedOrderId, setSelectedOrderId] = useState<number | null>(null);
  const [selectedOrder, setSelectedOrder] = useState<PurchaseOrder | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [selectedLedgerRow, setSelectedLedgerRow] = useState<PurchaseLedgerRow | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const [exportFilters, setExportFilters] = useState<PurchaseExportFilters>({ status: "normal" });
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    Promise.all([
      apiGet<Array<{ id: number; name: string }>>("/api/stores?page=1&pageSize=100&activeOnly=1"),
      apiGet<Array<{ id: number; name: string }>>("/api/suppliers?page=1&pageSize=100"),
    ]).then(([storeList, supplierList]) => {
      setStores(storeList);
      setSuppliers(supplierList);
    }).catch((error: unknown) => toast.error(getErrorMessage(error)));
  }, []);

  const loadOrder = useCallback(async (id: number) => {
    setDetailLoading(true);
    try {
      const detail = await apiGet<PurchaseOrder>(`/api/purchase-orders/${id}`);
      setSelectedOrder(detail);
    } catch (error) {
      setSelectedOrder(null);
      toast.error(getErrorMessage(error));
    } finally {
      setDetailLoading(false);
    }
  }, []);

  const selectOrder = (id: number) => {
    setSelectedOrderId(id);
    setSelectedOrder(null);
    void loadOrder(id);
  };

  const handleFiltersChange = useCallback((filters: PurchaseExportFilters) => {
    setExportFilters(filters);
  }, []);

  const handleOrderChanged = useCallback((deleted = false) => {
    setRefreshKey((value) => value + 1);
    if (deleted) {
      setSelectedOrderId(null);
      setSelectedOrder(null);
      setDetailLoading(false);
      return;
    }
    if (selectedOrderId != null) void loadOrder(selectedOrderId);
  }, [loadOrder, selectedOrderId]);

  return (
    <PageShell
      variant="panel"
      header={
        <PageHeader
          variant="topbar"
          title="采购管理"
          description="记录实际采购流水，补全原料与供应商数据"
          actions={
            canExport || canCreate ? (
              <div className="flex items-center gap-2">
                {canExport ? (
                  <SkeuButton variant="outline" onClick={() => setExportOpen(true)}>
                    <Download className="h-4 w-4" />
                    导出数据
                  </SkeuButton>
                ) : null}
                {canCreate ? (
                  <SkeuButton onClick={() => router.push("/purchases/new")}>
                    <Plus className="h-4 w-4" />
                    新增采购单
                  </SkeuButton>
                ) : null}
              </div>
            ) : undefined
          }
        />
      }
    >
      <PageTabs tabs={[...TABS]} value={tab} onChange={(value) => router.replace(`/purchases?tab=${value}`)} ariaLabel="采购视图" />
      <div className="flex min-h-0 flex-1 flex-col">
        {tab === "ledger" && <PurchaseLedgerTab key={`ledger-${refreshKey}`} stores={stores} suppliers={suppliers} onSelectRow={setSelectedLedgerRow} onFiltersChange={handleFiltersChange} />}
        {tab === "orders" && <PurchaseOrdersTab key={`orders-${refreshKey}`} stores={stores} suppliers={suppliers} onSelectOrder={selectOrder} onFiltersChange={handleFiltersChange} />}
        {tab === "summary" && <PurchaseSummaryTab key={`summary-${refreshKey}`} stores={stores} onFiltersChange={handleFiltersChange} />}
      </div>

      <PurchaseOrderDetailSheet
        order={selectedOrder}
        loading={detailLoading}
        open={selectedOrderId != null}
        onOpenChange={(open) => { if (!open) { setSelectedOrderId(null); setSelectedOrder(null); setDetailLoading(false); } }}
        onChanged={handleOrderChanged}
      />
      <PurchaseLedgerDetailDialog
        row={selectedLedgerRow}
        onClose={() => setSelectedLedgerRow(null)}
        onViewOrder={(orderId) => {
          setSelectedLedgerRow(null);
          selectOrder(orderId);
        }}
      />
      {exportOpen && <PurchaseExportDialog open={exportOpen} onOpenChange={setExportOpen} filters={exportFilters} stores={stores} suppliers={suppliers} />}
    </PageShell>
  );
}
