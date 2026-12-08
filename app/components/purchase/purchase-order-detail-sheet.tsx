"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Pencil, RotateCcw, Trash2 } from "lucide-react";
import { Dialog, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AppDialogContent } from "@/app/components/ui/app-dialog";
import { WorkbenchDialog } from "@/app/components/ui/workbench-dialog";
import { RecordActions } from "@/app/components/ui/record-sheet";
import { DetailSection, InfoCell } from "@/app/components/ui/detail-section";
import { SectionTabs } from "@/app/components/ui/section-tabs";
import { DataTable } from "@/app/components/ui/data-table";
import { EmptyState } from "@/app/components/ui/empty-state";
import { EmptyValue } from "@/app/components/ui/empty-value";
import { LoadingState } from "@/app/components/ui/loading-state";
import { PurchaseCategoryTag } from "@/app/components/ui/purchase-category-tag";
import { PurchaseOrderStatusTag } from "@/app/components/ui/purchase-order-status-tag";
import { SkeuButton } from "@/app/components/ui/skeu-button";
import { FormField } from "@/app/components/ui/form-field";
import { Textarea } from "@/app/components/ui/form-controls";
import { parsePaginated, parseResponse } from "@/lib/client/api";
import { PURCHASE_REVISION_ACTION_LABELS } from "@/lib/shared/purchase";
import { formatDateTime, formatMoney } from "@/lib/shared/display-format";
import { canAccessApi } from "@/lib/shared/access-control";
import { useCurrentRole } from "@/lib/client/use-current-role";
import { toast } from "sonner";
import type { PurchaseOrder, PurchaseOrderRevision } from "./purchase-types";

type DetailAction = "void" | "restore" | "delete";

const ACTION_COPY: Record<DetailAction, { title: string; description: string; confirmLabel: string; variant: "danger" | "primary" }> = {
  void: {
    title: "作废采购单",
    description: "作废后记录保留，不计入采购台账和汇总；历史修订记录继续保留。",
    confirmLabel: "确认作废",
    variant: "danger",
  },
  restore: {
    title: "撤销作废",
    description: "撤销作废后恢复为正常采购单，重新计入台账和汇总；历史作废记录继续保留。",
    confirmLabel: "确认撤销作废",
    variant: "primary",
  },
  delete: {
    title: "删除采购单",
    description: "仅删除已作废采购单。删除后不再出现在列表和详情中，数据库保留审计数据，界面不提供恢复入口。",
    confirmLabel: "确认删除",
    variant: "danger",
  },
};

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
  onChanged: (deleted?: boolean) => void;
  loading?: boolean;
}) {
  const router = useRouter();
  const role = useCurrentRole();
  const canManageVoided = canAccessApi("/api/purchase-orders/1/restore", "POST", role);
  const [tab, setTab] = useState<"items" | "revisions">("items");
  const [action, setAction] = useState<DetailAction | null>(null);
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [revisions, setRevisions] = useState<PurchaseOrderRevision[]>([]);
  const [selectedRevision, setSelectedRevision] = useState<PurchaseOrderRevision | null>(null);
  const [revisionLoading, setRevisionLoading] = useState(false);

  const loadRevisions = useCallback(async () => {
    if (!order) return;
    setRevisionLoading(true);
    try {
      const result = await parsePaginated<PurchaseOrderRevision>(
        await fetch(`/api/purchase-orders/${order.id}/revisions?page=1&pageSize=100`)
      );
      setRevisions(result.items);
    } catch {
      toast.error("获取修订记录失败");
    } finally {
      setRevisionLoading(false);
    }
  }, [order]);

  /* eslint-disable react-hooks/set-state-in-effect -- 切换单据时重置详情页签与修订选择 */
  useEffect(() => {
    setTab("items");
    setSelectedRevision(null);
    setRevisions([]);
    setAction(null);
    setReason("");
  }, [order?.id]);
  /* eslint-enable react-hooks/set-state-in-effect */

  /* eslint-disable react-hooks/set-state-in-effect -- 异步加载修订记录 */
  useEffect(() => {
    if (open && tab === "revisions") void loadRevisions();
  }, [open, tab, loadRevisions]);
  /* eslint-enable react-hooks/set-state-in-effect */

  const runAction = async () => {
    if (!order || !action) return;
    if (!reason.trim()) {
      toast.error("请填写操作原因");
      return;
    }
    setSubmitting(true);
    try {
      const endpoint = action === "restore"
        ? `/api/purchase-orders/${order.id}/restore`
        : action === "delete"
          ? `/api/purchase-orders/${order.id}`
          : `/api/purchase-orders/${order.id}/void`;
      const result = await parseResponse<{ message: string }>(await fetch(endpoint, {
        method: action === "delete" ? "DELETE" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: reason.trim(), version: order.version }),
      }));
      if (!result.success) {
        toast.error(result.error);
        return;
      }
      toast.success(action === "restore" ? "采购单已恢复" : action === "delete" ? "采购单已删除" : "采购单已作废");
      setAction(null);
      setReason("");
      onChanged(action === "delete");
    } catch {
      toast.error("操作失败，请稍后重试");
    } finally {
      setSubmitting(false);
    }
  };

  const actionCopy = action ? ACTION_COPY[action] : null;
  const isVoided = order?.status === "已作废";

  return (
    <>
      <WorkbenchDialog
        open={open}
        onOpenChange={onOpenChange}
        disablePointerDismissal
        title={order ? `采购单 ${order.code}` : "采购单详情"}
        description={order ? (
          <div className="flex flex-wrap items-center gap-2">
            <PurchaseOrderStatusTag status={order.status} />
            <span>{order.purchaseDate.slice(0, 10)}</span>
            <span aria-hidden>·</span>
            <span>{order.storeName}</span>
            <span aria-hidden>·</span>
            <span>{order.supplierName}</span>
          </div>
        ) : undefined}
        headerAside={order ? (
          <div>
            <div className="text-xs text-muted-foreground">总金额</div>
            <div className="text-2xl font-bold tabular-nums text-foreground">{formatMoney(order.totalAmount)}</div>
            <div className="text-xs text-muted-foreground">共 {order.itemCount} 项</div>
          </div>
        ) : undefined}
        footer={order ? (
          <RecordActions
            destructive={!isVoided ? (
              <SkeuButton variant="danger" onClick={() => setAction("void")}>
                <Trash2 className="h-4 w-4" />
                作废
              </SkeuButton>
            ) : canManageVoided ? (
              <SkeuButton variant="danger" onClick={() => setAction("delete")}>
                <Trash2 className="h-4 w-4" />
                删除
              </SkeuButton>
            ) : undefined}
            secondary={!isVoided ? (
              <SkeuButton variant="outline" onClick={() => {
                onOpenChange(false);
                router.push(`/purchases/${order.id}/edit`);
              }}>
                <Pencil className="h-4 w-4" />
                编辑
              </SkeuButton>
            ) : canManageVoided ? (
              <SkeuButton variant="outline" onClick={() => setAction("restore")}>
                <RotateCcw className="h-4 w-4" />
                撤销作废
              </SkeuButton>
            ) : undefined}
            primary={<SkeuButton onClick={() => onOpenChange(false)}>关闭</SkeuButton>}
          />
        ) : undefined}
        bodyClassName="flex min-h-0 flex-col overflow-hidden"
      >
        {loading ? <LoadingState type="page" /> : order ? (
          <div className="flex min-h-0 flex-1 flex-col gap-4">
            <DetailSection title="单据信息" cols={3} variant="inline">
              <InfoCell label="实际采购人" value={order.purchaserName || <EmptyValue />} layout="inline" pill={!!order.purchaserName} pillTone="orange" />
              <InfoCell label="付款人" value={order.payerName || <EmptyValue />} layout="inline" pill={!!order.payerName} pillTone="blue" />
              <InfoCell label="录入人" value={order.createdBy?.name || order.createdBy?.username || <EmptyValue />} layout="inline" pill={!!(order.createdBy?.name || order.createdBy?.username)} pillTone="violet" />
              <InfoCell label="创建时间" value={formatDateTime(order.createdAt)} layout="inline" />
              {order.remark ? <InfoCell label="备注" value={order.remark} className="col-span-1 sm:col-span-2 xl:col-span-3" layout="inline" /> : null}
            </DetailSection>

            {isVoided ? (
              <DetailSection title="作废信息" cols={3} variant="inline">
                <InfoCell label="作废原因" value={order.voidedReason || <EmptyValue />} className="col-span-1 sm:col-span-2 xl:col-span-3" layout="inline" />
                <InfoCell label="作废时间" value={formatDateTime(order.voidedAt)} layout="inline" />
                <InfoCell label="作废人" value={order.voidedBy?.name || order.voidedBy?.username || <EmptyValue />} layout="inline" pill={!!(order.voidedBy?.name || order.voidedBy?.username)} pillTone="rose" />
              </DetailSection>
            ) : null}

            <SectionTabs
              tabs={[{ value: "items", label: "采购明细", count: order.items.length }, { value: "revisions", label: "修订记录", count: order.revisionCount }]}
              value={tab}
              onChange={setTab}
              ariaLabel="采购单详情分区"
            />

            <div key={tab} className="skeu-scroll min-h-0 flex-1 overflow-auto">
              {tab === "items" ? (
                <DataTable
                  variant="skeu"
                  data={order.items}
                  fillHeight
                  tableClassName="w-full table-fixed"
                  columns={[
                    { header: "序号", cell: (_item, index) => <span className="text-muted-foreground">{index + 1}</span>, className: "w-[6%]" },
                    { header: "原料", cell: (item) => <span className="block truncate font-semibold text-primary" title={item.ingredientName}>{item.ingredientName}</span>, className: "w-[22%]" },
                    { header: "类别", cell: (item) => <PurchaseCategoryTag category={item.expenseCategory} />, className: "w-[14%]" },
                    { header: "采购规格", cell: (item) => <span className="inline-flex max-w-full items-center overflow-hidden text-ellipsis whitespace-nowrap rounded-full border border-skeu-border bg-muted/50 px-2 py-0.5 text-xs font-medium">{item.spec || <EmptyValue />}</span>, className: "w-[16%]" },
                    { header: "单价", cell: (item) => <span className="tabular-nums">{formatMoney(item.unitPrice)}</span>, className: "w-[14%] text-right" },
                    { header: "数量", cell: (item) => <span className="tabular-nums">{item.qty} {item.purchaseUnit}</span>, className: "w-[12%] text-right" },
                    { header: "金额", cell: (item) => <span className="font-semibold tabular-nums">{formatMoney(item.amount)}</span>, className: "w-[16%] text-right" },
                  ]}
                  emptyState={{ title: "暂无采购明细", description: "该采购单没有明细记录" }}
                />
              ) : (
                <div className="space-y-4">
                <DataTable<PurchaseOrderRevision>
                  variant="skeu"
                  loading={revisionLoading}
                  data={revisions}
                  fillHeight={!selectedRevision}
                  tableClassName="w-full table-fixed"
                  onRowClick={(revision) => setSelectedRevision(revision)}
                  isRowSelected={(revision) => selectedRevision?.id === revision.id}
                  columns={[
                    { header: "序号", cell: (_row, index) => <span className="text-muted-foreground">{index + 1}</span>, className: "w-[6%]" },
                    { header: "版本", cell: (row) => <span className="font-mono text-xs">v{row.version}</span>, className: "w-[8%]" },
                    { header: "动作", cell: (row) => PURCHASE_REVISION_ACTION_LABELS[row.action], className: "w-[10%]" },
                    { header: "操作人", cell: (row) => row.actorName || <EmptyValue />, className: "w-[14%]" },
                    { header: "时间", cell: (row) => formatDateTime(row.createdAt), className: "w-[20%]" },
                    { header: "原因", cell: (row) => <span className="block truncate" title={row.reason ?? undefined}>{row.reason || <EmptyValue />}</span>, className: "w-[42%]" },
                  ]}
                  emptyState={{ title: "暂无修订记录", description: "创建、修改、作废、撤销作废和删除会自动留下版本快照" }}
                />
                {selectedRevision ? (
                  <DetailSection title={`版本快照 v${selectedRevision.version}`}>
                    <InfoCell label="采购单号" value={selectedRevision.snapshot.code} />
                    <InfoCell label="门店" value={selectedRevision.snapshot.storeName} />
                    <InfoCell label="供应商" value={selectedRevision.snapshot.supplierName} />
                    <InfoCell label="总金额" value={formatMoney(selectedRevision.snapshot.totalAmount)} emphasis />
                    <div className="col-span-2">
                      <DataTable
                        variant="skeu"
                        data={selectedRevision.snapshot.items}
                        tableClassName="w-full table-fixed"
                        columns={[
                          { header: "序号", cell: (_item, index) => <span className="text-muted-foreground">{index + 1}</span>, className: "w-[8%]" },
                          { header: "原料", cell: (item) => <span className="block truncate" title={item.ingredientName}>{item.ingredientName}</span>, className: "w-[32%]" },
                          { header: "单价", cell: (item) => <span className="tabular-nums">{formatMoney(item.unitPrice)}</span>, className: "w-[18%] text-right" },
                          { header: "数量", cell: (item) => <span className="tabular-nums">{item.qty} {item.purchaseUnit}</span>, className: "w-[18%] text-right" },
                          { header: "金额", cell: (item) => <span className="font-semibold tabular-nums">{formatMoney(item.amount)}</span>, className: "w-[24%] text-right" },
                        ]}
                        emptyState={{ title: "暂无明细快照", description: "该版本没有采购明细" }}
                      />
                    </div>
                  </DetailSection>
                ) : null}
              </div>
            )}
            </div>
          </div>
        ) : (
          <EmptyState
            tone="danger"
            title="采购单不存在或已删除"
            description="请关闭详情后刷新列表，确认单据是否已被删除。"
          />
        )}
      </WorkbenchDialog>

      <Dialog open={action !== null} onOpenChange={(next) => {
        if (!next) {
          setAction(null);
          setReason("");
        }
      }}>
        <AppDialogContent size="compact">
          <DialogHeader>
            <DialogTitle className="text-lg">{actionCopy?.title}</DialogTitle>
            <DialogDescription>{actionCopy?.description}</DialogDescription>
          </DialogHeader>
          <FormField label="操作原因" required>
            <Textarea
              rows={3}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              placeholder="请填写操作原因"
            />
          </FormField>
          <DialogFooter>
            <SkeuButton variant="outline" onClick={() => {
              setAction(null);
              setReason("");
            }}>取消</SkeuButton>
            <SkeuButton variant={actionCopy?.variant} onClick={runAction} disabled={submitting}>
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              {submitting ? "处理中..." : actionCopy?.confirmLabel}
            </SkeuButton>
          </DialogFooter>
        </AppDialogContent>
      </Dialog>
    </>
  );
}
