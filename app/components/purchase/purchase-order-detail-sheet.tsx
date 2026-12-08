"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarDays, Store, Trash2, Truck, WalletCards } from "lucide-react";
import { FormDialog } from "@/app/components/ui/form-dialog";
import { AppDialogContent } from "@/app/components/ui/app-dialog";
import { Dialog, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { RecordActions } from "@/app/components/ui/record-sheet";
import { DetailSection, InfoCell } from "@/app/components/ui/detail-section";
import { InfoTile } from "@/app/components/ui/info-tile";
import { SectionTabs } from "@/app/components/ui/section-tabs";
import { DataTable } from "@/app/components/ui/data-table";
import { EmptyValue } from "@/app/components/ui/empty-value";
import { LoadingState } from "@/app/components/ui/loading-state";
import { PurchaseCategoryTag } from "@/app/components/ui/purchase-category-tag";
import { PurchaseOrderStatusTag } from "@/app/components/ui/purchase-order-status-tag";
import { SkeuButton } from "@/app/components/ui/skeu-button";
import { Input } from "@/app/components/ui/form-controls";
import { FormField } from "@/app/components/ui/form-field";
import { parsePaginated, parseResponse } from "@/lib/client/api";
import { PURCHASE_REVISION_ACTION_LABELS } from "@/lib/shared/purchase";
import { formatMoney } from "@/lib/shared/display-format";
import { toast } from "sonner";
import type { PurchaseOrder, PurchaseOrderRevision } from "./purchase-types";

export function PurchaseOrderDetailSheet({
  order,
  open,
  onOpenChange,
  onChanged,
  loading = false,
}: {
  order: PurchaseOrder | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onChanged: () => void;
  loading?: boolean;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<"items" | "revisions">("items");
  const [voidOpen, setVoidOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [revisions, setRevisions] = useState<PurchaseOrderRevision[]>([]);
  const [selectedRevision, setSelectedRevision] = useState<PurchaseOrderRevision | null>(null);
  const [revisionLoading, setRevisionLoading] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(10);
  const [totalItems, setTotalItems] = useState(0);

  const loadRevisions = useCallback(async () => {
    if (!order) return;
    setRevisionLoading(true);
    try {
      const result = await parsePaginated<PurchaseOrderRevision>(
        await fetch(`/api/purchase-orders/${order.id}/revisions?page=${page}&pageSize=${pageSize}`)
      );
      setRevisions(result.items);
      setTotalItems(result.totalItems);
    } catch {
      toast.error("获取修订记录失败");
    } finally {
      setRevisionLoading(false);
    }
  }, [order, page, pageSize]);

  /* eslint-disable react-hooks/set-state-in-effect -- 切换单据时重置详情页签与修订选择 */
  useEffect(() => {
    setTab("items");
    setPage(1);
    setSelectedRevision(null);
    setRevisions([]);
  }, [order?.id]);
  /* eslint-enable react-hooks/set-state-in-effect */

  /* eslint-disable react-hooks/set-state-in-effect -- 异步加载修订记录 */
  useEffect(() => {
    if (open && tab === "revisions") void loadRevisions();
  }, [open, tab, loadRevisions]);
  /* eslint-enable react-hooks/set-state-in-effect */

  const voidOrder = async () => {
    if (!order) return;
    if (!reason.trim()) { toast.error("请填写作废原因"); return; }
    setSubmitting(true);
    try {
      const result = await parseResponse<{ message: string }>(await fetch(`/api/purchase-orders/${order.id}/void`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason, version: order.version }),
      }));
      if (!result.success) { toast.error(result.error); return; }
      toast.success("采购单已作废");
      setVoidOpen(false);
      setReason("");
      onOpenChange(false);
      onChanged();
    } catch {
      toast.error("作废采购单失败");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <FormDialog open={open} onOpenChange={onOpenChange}>
        <AppDialogContent size="workbench" className="flex h-[min(820px,calc(100dvh-24px))] flex-col overflow-hidden p-0">
          <DialogHeader className="shrink-0 border-b border-skeu-border px-6 py-4">
            <DialogTitle>{order ? `采购单 ${order.code}` : "采购单详情"}</DialogTitle>
            <DialogDescription className="flex flex-wrap items-center gap-2 pt-1">
              {order ? <><PurchaseOrderStatusTag status={order.status} /><span>{order.purchaseDate.slice(0, 10)}</span><span>{order.storeName}</span><span>v{order.version}</span></> : null}
            </DialogDescription>
          </DialogHeader>

          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-5">
            {loading ? <LoadingState type="list" rows={4} /> : order ? (
              <>
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                  <InfoTile icon={CalendarDays} label="采购日期" value={order.purchaseDate.slice(0, 10)} />
                  <InfoTile icon={Store} label="门店" value={order.storeName} />
                  <InfoTile icon={Truck} label="供应商" value={order.supplierName} />
                  <InfoTile icon={WalletCards} label="总金额" value={formatMoney(order.totalAmount)} />
                </div>

                <DetailSection title="单据信息">
                  <InfoCell label="单据编号" value={order.documentNo || "—"} />
                  <InfoCell label="实际采购人" value={order.purchaserName || "—"} />
                  <InfoCell label="付款人" value={order.payerName || "—"} />
                  <InfoCell label="录入人" value={order.createdBy?.name || order.createdBy?.username || "—"} />
                  <InfoCell label="最近更新" value={order.updatedBy?.name || order.updatedBy?.username || "—"} />
                  <InfoCell label="修订次数" value={order.revisionCount ?? 0} />
                  {order.remark ? <InfoCell label="备注" value={order.remark} className="sm:col-span-2" /> : null}
                  {order.status === "已作废" ? <InfoCell label="作废原因" value={order.voidedReason || "—"} className="sm:col-span-2" /> : null}
                </DetailSection>

                <SectionTabs
                  tabs={[{ value: "items", label: "采购明细", count: order.items.length }, { value: "revisions", label: "修订记录", count: order.revisionCount }]}
                  value={tab}
                  onChange={setTab}
                  ariaLabel="采购单详情分区"
                />

                {tab === "items" ? (
                  <DetailSection title="采购明细">
                    <div className="sm:col-span-2">
                      <DataTable
                        variant="skeu"
                        data={order.items}
                        tableClassName="min-w-max"
                        columns={[
                          { header: "序号", cell: (_item, index) => <span className="text-muted-foreground">{index + 1}</span>, className: "w-[56px]" },
                          { header: "原料", cell: (item) => <span className="font-semibold text-primary">{item.ingredientName}</span>, className: "w-[160px]" },
                          { header: "类别", cell: (item) => <PurchaseCategoryTag category={item.expenseCategory} />, className: "w-[120px]" },
                          { header: "采购规格", cell: (item) => <span className="inline-flex max-w-full items-center rounded-full border border-skeu-border bg-muted/50 px-2 py-0.5 text-xs font-medium">{item.spec || <EmptyValue />}</span>, className: "w-[130px]" },
                          { header: "单价", cell: (item) => <span className="tabular-nums">{formatMoney(item.unitPrice)}</span>, className: "w-[110px] text-right" },
                          { header: "数量", cell: (item) => <span className="tabular-nums">{item.qty} {item.purchaseUnit}</span>, className: "w-[100px] text-right" },
                          { header: "金额", cell: (item) => <span className="font-semibold tabular-nums">{formatMoney(item.amount)}</span>, className: "w-[120px] text-right" },
                        ]}
                        emptyState={{ title: "暂无采购明细", description: "该采购单没有明细记录" }}
                      />
                    </div>
                  </DetailSection>
                ) : (
                  <div className="space-y-4">
                    <DataTable<PurchaseOrderRevision>
                      variant="skeu"
                      loading={revisionLoading}
                      data={revisions}
                      onRowClick={(revision) => setSelectedRevision(revision)}
                      isRowSelected={(revision) => selectedRevision?.id === revision.id}
                      columns={[
                        { header: "版本", cell: (row) => `v${row.version}` },
                        { header: "动作", cell: (row) => PURCHASE_REVISION_ACTION_LABELS[row.action] },
                        { header: "操作人", cell: (row) => row.actorName || "—" },
                        { header: "时间", cell: (row) => new Date(row.createdAt).toLocaleString("zh-CN") },
                        { header: "原因", cell: (row) => row.reason || "—" },
                      ]}
                      pagination={{ currentPage: page, totalPages: Math.max(1, Math.ceil(totalItems / pageSize)), totalItems, pageSize, onPageChange: setPage, totalLabel: `共 ${totalItems} 条` }}
                      emptyState={{ title: "暂无修订记录", description: "创建、修改和作废会自动留下版本快照" }}
                    />
                    {selectedRevision ? (
                      <DetailSection title={`版本快照 v${selectedRevision.version}`}>
                        <InfoCell label="采购单号" value={selectedRevision.snapshot.code} />
                        <InfoCell label="门店" value={selectedRevision.snapshot.storeName} />
                        <InfoCell label="供应商" value={selectedRevision.snapshot.supplierName} />
                        <InfoCell label="总金额" value={formatMoney(selectedRevision.snapshot.totalAmount)} emphasis />
                        <div className="sm:col-span-2">
                          <DataTable
                            variant="skeu"
                            data={selectedRevision.snapshot.items}
                            columns={[
                              { header: "原料", cell: (item) => item.ingredientName },
                              { header: "单价", cell: (item) => formatMoney(item.unitPrice) },
                              { header: "数量", cell: (item) => `${item.qty} ${item.purchaseUnit}` },
                              { header: "金额", cell: (item) => formatMoney(item.amount) },
                            ]}
                            emptyState={{ title: "暂无明细快照", description: "该版本没有采购明细" }}
                          />
                        </div>
                      </DetailSection>
                    ) : null}
                  </div>
                )}
              </>
            ) : <div className="py-10 text-center text-sm text-muted-foreground">采购单不存在或已删除</div>}
          </div>

          {order ? (
            <div className="shrink-0 border-t border-skeu-border px-6 py-4">
              <RecordActions
                destructive={order.status === "正常" ? <SkeuButton variant="danger" onClick={() => setVoidOpen(true)}><Trash2 className="h-4 w-4" />作废</SkeuButton> : undefined}
                secondary={order.status === "正常" ? <SkeuButton variant="outline" onClick={() => { onOpenChange(false); router.push(`/purchases/${order.id}/edit`); }}>编辑</SkeuButton> : undefined}
                primary={<SkeuButton onClick={() => onOpenChange(false)}>关闭</SkeuButton>}
              />
            </div>
          ) : null}
        </AppDialogContent>
      </FormDialog>

      <Dialog open={voidOpen} onOpenChange={(next) => { setVoidOpen(next); if (!next) setReason(""); }}>
        <AppDialogContent size="compact">
          <DialogHeader><DialogTitle>作废采购单</DialogTitle></DialogHeader>
          <p className="text-sm text-muted-foreground">作废后记录保留，不可恢复，也不影响库存和价格档案。</p>
          <FormField label="作废原因" required><Input value={reason} onChange={(event) => setReason(event.target.value)} placeholder="请填写作废原因" /></FormField>
          <DialogFooter>
            <SkeuButton variant="outline" onClick={() => setVoidOpen(false)}>取消</SkeuButton>
            <SkeuButton variant="danger" onClick={voidOrder} disabled={submitting}>确认作废</SkeuButton>
          </DialogFooter>
        </AppDialogContent>
      </Dialog>
    </>
  );
}
