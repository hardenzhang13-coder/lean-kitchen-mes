"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Pencil, RotateCcw, Trash2 } from "lucide-react";
import { Dialog, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AppDialogContent } from "@/app/components/ui/app-dialog";
import { WorkbenchDialog } from "@/app/components/ui/workbench-dialog";
import { RecordActions } from "@/app/components/ui/record-sheet";
import { DetailSection, InfoCell } from "@/app/components/ui/detail-section";
import { SectionTabs } from "@/app/components/ui/section-tabs";
import { DataTable, type ColumnDef } from "@/app/components/ui/data-table";
import { EmptyState } from "@/app/components/ui/empty-state";
import { EmptyValue } from "@/app/components/ui/empty-value";
import { LoadingState } from "@/app/components/ui/loading-state";
import { PurchaseCategoryTag } from "@/app/components/ui/purchase-category-tag";
import { PurchaseOrderStatusTag } from "@/app/components/ui/purchase-order-status-tag";
import { SkeuButton } from "@/app/components/ui/skeu-button";
import { SkeuSegmented } from "@/app/components/ui/skeu-segmented";
import { FormField } from "@/app/components/ui/form-field";
import { Textarea } from "@/app/components/ui/form-controls";
import { apiDelete, apiGetPaginated, apiPost } from "@/lib/client/api";
import { PURCHASE_ORDER_STATUS, PURCHASE_REVISION_ACTION_LABELS } from "@/lib/shared/purchase";
import {
  diffPurchaseOrderRevisions,
  type PurchaseRevisionHeaderDiff,
  type PurchaseRevisionItemChangeKind,
  type PurchaseRevisionItemDiff,
} from "@/lib/shared/purchase-revision-diff";
import { formatDateTime, formatMoney } from "@/lib/shared/display-format";
import { getErrorMessage } from "@/lib/shared/error-utils";
import { useCurrentAccess } from "@/lib/client/use-current-access";
import { toast } from "sonner";
import type { PurchaseOrder, PurchaseOrderRevision } from "./purchase-types";

type DetailAction = "void" | "restore" | "delete";

const DIFF_KIND_META: Record<
  PurchaseRevisionItemChangeKind,
  { label: string; className: string }
> = {
  added: {
    label: "新增",
    className: "bg-[var(--status-success-bg)] text-[var(--status-success-text)]",
  },
  removed: {
    label: "删除",
    className: "bg-[var(--status-danger-bg)] text-[var(--status-danger-text)]",
  },
  modified: {
    label: "修改",
    className: "bg-[var(--status-warning-bg)] text-[var(--status-warning-text)]",
  },
  unchanged: {
    label: "未变",
    className: "bg-[var(--status-neutral-bg)] text-[var(--status-neutral-text)]",
  },
};

function formatHeaderDiffValue(field: PurchaseRevisionHeaderDiff, side: "before" | "after"): string {
  const val = field[side];
  if (val == null || val === "") return "空";
  if (field.format === "money") return formatMoney(Number(val));
  if (field.format === "count") return `${val} 项`;
  return String(val);
}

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
  const { hasPermission } = useCurrentAccess();
  const canUpdate = hasPermission("purchase_order.update");
  const canVoid = hasPermission("purchase_order.void");
  const canRestore = hasPermission("purchase_order.restore");
  const canDelete = hasPermission("purchase_order.delete");
  const [tab, setTab] = useState<"items" | "revisions">("items");
  const [action, setAction] = useState<DetailAction | null>(null);
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [revisions, setRevisions] = useState<PurchaseOrderRevision[]>([]);
  const [selectedRevision, setSelectedRevision] = useState<PurchaseOrderRevision | null>(null);
  const [diffMode, setDiffMode] = useState<"changes" | "full">("changes");
  const [revisionLoading, setRevisionLoading] = useState(false);

  const selectedDiff = useMemo(() => {
    if (!selectedRevision) return null;
    const previous = revisions.find((revision) => revision.version < selectedRevision.version);
    return diffPurchaseOrderRevisions(selectedRevision.snapshot, previous?.snapshot ?? null);
  }, [revisions, selectedRevision]);

  const visibleDiffItems = useMemo<PurchaseRevisionItemDiff[]>(() => {
    if (!selectedDiff) return [];
    if (selectedDiff.isInitial || diffMode === "full") return selectedDiff.items;
    return selectedDiff.items.filter((item) => item.kind !== "unchanged");
  }, [selectedDiff, diffMode]);

  const diffColumns = useMemo<ColumnDef<PurchaseRevisionItemDiff>[]>(() => {
    const baseCols: ColumnDef<PurchaseRevisionItemDiff>[] = [
      {
        header: "序号",
        cell: (_item, index) => <span className="text-muted-foreground">{index + 1}</span>,
        className: "w-[52px]",
      },
    ];
    if (selectedDiff && !selectedDiff.isInitial) {
      baseCols.push({
        header: "变更",
        cell: (item) => {
          const meta = DIFF_KIND_META[item.kind];
          return (
            <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold ${meta.className}`}>
              {meta.label}
            </span>
          );
        },
        className: "w-[74px]",
      });
    }
    baseCols.push(
      {
        header: "原料",
        cell: (item) => (
          <div className="min-w-0">
            <span
              className={
                item.kind === "removed"
                  ? "block truncate text-muted-foreground line-through"
                  : "block truncate font-medium text-foreground"
              }
              title={item.ingredientName}
            >
              {item.ingredientName}
            </span>
            {item.kind === "modified" && item.expenseCategory.changed ? (
              <div className="mt-0.5 flex flex-wrap items-center gap-1 text-xs">
                <span className="text-muted-foreground line-through">{item.expenseCategory.before}</span>
                <span className="text-muted-foreground">→</span>
                <span className="font-medium text-primary">{item.expenseCategory.after}</span>
              </div>
            ) : null}
          </div>
        ),
        className: "min-w-[150px]",
      },
      {
        header: "单价",
        cell: (item) => {
          if (item.kind === "removed") {
            return <span className="tabular-nums text-muted-foreground line-through">{formatMoney(item.unitPrice.before)}</span>;
          }
          if (item.kind === "added") {
            return <span className="font-semibold tabular-nums text-[var(--status-success-text)]">{formatMoney(item.unitPrice.after)}</span>;
          }
          if (item.kind === "modified" && item.unitPrice.changed) {
            return (
              <div className="flex flex-col items-end tabular-nums leading-tight">
                <span className="text-xs text-muted-foreground line-through">{formatMoney(item.unitPrice.before)}</span>
                <span className="font-semibold text-primary">{formatMoney(item.unitPrice.after)}</span>
              </div>
            );
          }
          return <span className="tabular-nums">{formatMoney(item.unitPrice.after)}</span>;
        },
        className: "w-[136px] text-right",
      },
      {
        header: "数量",
        cell: (item) => {
          const unit = item.purchaseUnit ? ` ${item.purchaseUnit}` : "";
          if (item.kind === "removed") {
            return <span className="tabular-nums text-muted-foreground line-through">{item.qty.before}{unit}</span>;
          }
          if (item.kind === "added") {
            return <span className="font-semibold tabular-nums text-[var(--status-success-text)]">{item.qty.after}{unit}</span>;
          }
          if (item.kind === "modified" && item.qty.changed) {
            return (
              <div className="flex flex-col items-end tabular-nums leading-tight">
                <span className="text-xs text-muted-foreground line-through">{item.qty.before}{unit}</span>
                <span className="font-semibold text-primary">{item.qty.after}{unit}</span>
              </div>
            );
          }
          return <span className="tabular-nums">{item.qty.after}{unit}</span>;
        },
        className: "w-[130px] text-right",
      },
      {
        header: "金额",
        cell: (item) => {
          if (item.kind === "removed") {
            return <span className="tabular-nums text-muted-foreground line-through">{formatMoney(item.amount.before)}</span>;
          }
          if (item.kind === "added") {
            return <span className="font-semibold tabular-nums text-[var(--status-success-text)]">{formatMoney(item.amount.after)}</span>;
          }
          if (item.kind === "modified" && item.amount.changed) {
            return (
              <div className="flex flex-col items-end tabular-nums leading-tight">
                <span className="text-xs text-muted-foreground line-through">{formatMoney(item.amount.before)}</span>
                <span className="font-semibold text-primary">{formatMoney(item.amount.after)}</span>
              </div>
            );
          }
          return <span className="font-semibold tabular-nums">{formatMoney(item.amount.after)}</span>;
        },
        className: "w-[144px] text-right",
      }
    );
    return baseCols;
  }, [selectedDiff]);

  const loadRevisions = useCallback(async () => {
    if (!order) return;
    setRevisionLoading(true);
    try {
      const result = await apiGetPaginated<PurchaseOrderRevision>(
        `/api/purchase-orders/${order.id}/revisions?page=1&pageSize=100`
      );
      setRevisions(result.items);
    } catch (error) {
      toast.error(getErrorMessage(error));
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
      const payload = { reason: reason.trim(), version: order.version };
      await (action === "delete"
        ? apiDelete<{ message: string }>(endpoint, payload)
        : apiPost<{ message: string }>(endpoint, payload));
      toast.success(action === "restore" ? "采购单已恢复" : action === "delete" ? "采购单已删除" : "采购单已作废");
      setAction(null);
      setReason("");
      onChanged(action === "delete");
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setSubmitting(false);
    }
  };

  const actionCopy = action ? ACTION_COPY[action] : null;
  const isVoided = order?.status === PURCHASE_ORDER_STATUS.VOIDED;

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
              canVoid ? (
                <SkeuButton variant="danger" onClick={() => setAction("void")}>
                  <Trash2 className="h-4 w-4" />
                  作废
                </SkeuButton>
              ) : undefined
            ) : canDelete ? (
              <SkeuButton variant="danger" onClick={() => setAction("delete")}>
                <Trash2 className="h-4 w-4" />
                删除
              </SkeuButton>
            ) : undefined}
            secondary={!isVoided ? (
              canUpdate ? (
                <SkeuButton variant="outline" onClick={() => {
                  onOpenChange(false);
                  router.push(`/purchases/${order.id}/edit`);
                }}>
                  <Pencil className="h-4 w-4" />
                  编辑
                </SkeuButton>
              ) : undefined
            ) : canRestore ? (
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
                  tableClassName="w-full min-w-[640px]"
                  onRowClick={(revision) => {
                    setSelectedRevision(revision);
                    setDiffMode("changes");
                  }}
                  isRowSelected={(revision) => selectedRevision?.id === revision.id}
                  columns={[
                    { header: "序号", cell: (_row, index) => <span className="text-muted-foreground">{index + 1}</span>, className: "w-[52px]" },
                    { header: "版本", cell: (row) => <span className="font-mono text-xs">v{row.version}</span>, className: "w-[68px]" },
                    { header: "动作", cell: (row) => PURCHASE_REVISION_ACTION_LABELS[row.action], className: "w-[88px]" },
                    { header: "操作人", cell: (row) => row.actorName || <EmptyValue />, className: "w-[110px]" },
                    { header: "时间", cell: (row) => formatDateTime(row.createdAt), className: "w-[164px]" },
                    { header: "原因", cell: (row) => <span className="block truncate" title={row.reason ?? undefined}>{row.reason || <EmptyValue />}</span>, className: "min-w-[160px]" },
                  ]}
                  emptyState={{ title: "暂无修订记录", description: "创建、修改、作废、撤销作废和删除会自动留下版本快照" }}
                />
                {selectedRevision && selectedDiff ? (
                  <section className="overflow-hidden rounded-xl border border-skeu-border bg-card skeu-surface shadow-sk-raised">
                    <div className="skeu-surface-muted flex flex-wrap items-center justify-between gap-2 border-b border-skeu-border px-4 py-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-semibold">
                          {selectedDiff.isInitial
                            ? `初始快照 v${selectedDiff.toVersion}`
                            : `版本对比 v${selectedDiff.fromVersion} → v${selectedDiff.toVersion}`}
                        </h3>
                        {selectedDiff.isInitial ? (
                          <span className="inline-flex items-center rounded-full bg-[var(--status-neutral-bg)] px-2.5 py-0.5 text-xs font-medium text-[var(--status-neutral-text)]">
                            初始创建
                          </span>
                        ) : selectedDiff.summary.totalChangeCount === 0 ? (
                          <span className="inline-flex items-center rounded-full bg-[var(--status-neutral-bg)] px-2.5 py-0.5 text-xs font-medium text-[var(--status-neutral-text)]">
                            无字段变更
                          </span>
                        ) : (
                          <>
                            {selectedDiff.summary.headerChangedCount > 0 ? (
                              <span className="inline-flex items-center rounded-full bg-[var(--status-info-bg)] px-2.5 py-0.5 text-xs font-semibold text-[var(--status-info-text)]">
                                单头变更 {selectedDiff.summary.headerChangedCount} 项
                              </span>
                            ) : null}
                            {selectedDiff.summary.modifiedCount > 0 ? (
                              <span className="inline-flex items-center rounded-full bg-[var(--status-warning-bg)] px-2.5 py-0.5 text-xs font-semibold text-[var(--status-warning-text)]">
                                明细修改 {selectedDiff.summary.modifiedCount} 项
                              </span>
                            ) : null}
                            {selectedDiff.summary.addedCount > 0 ? (
                              <span className="inline-flex items-center rounded-full bg-[var(--status-success-bg)] px-2.5 py-0.5 text-xs font-semibold text-[var(--status-success-text)]">
                                新增 {selectedDiff.summary.addedCount} 项
                              </span>
                            ) : null}
                            {selectedDiff.summary.removedCount > 0 ? (
                              <span className="inline-flex items-center rounded-full bg-[var(--status-danger-bg)] px-2.5 py-0.5 text-xs font-semibold text-[var(--status-danger-text)]">
                                删除 {selectedDiff.summary.removedCount} 项
                              </span>
                            ) : null}
                          </>
                        )}
                      </div>
                      {!selectedDiff.isInitial ? (
                        <SkeuSegmented
                          value={diffMode}
                          onChange={(value) => setDiffMode(value as "changes" | "full")}
                          options={[
                            { value: "changes", label: "仅看变更" },
                            { value: "full", label: "完整快照" },
                          ]}
                          ariaLabel="修订对比视图"
                        />
                      ) : null}
                    </div>

                    <div className="space-y-4 p-4">
                      {!selectedDiff.isInitial && selectedDiff.headerChanges.length > 0 ? (
                        <div className="grid grid-cols-1 gap-x-6 gap-y-2.5 sm:grid-cols-2">
                          {selectedDiff.headerChanges.map((field) => (
                            <div key={field.key} className="flex items-baseline gap-2 text-sm">
                              <span className="w-20 shrink-0 text-xs text-muted-foreground">{field.label}</span>
                              <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                                <span className="text-muted-foreground line-through">
                                  {formatHeaderDiffValue(field, "before")}
                                </span>
                                <span className="text-muted-foreground" aria-hidden>→</span>
                                <span className="font-semibold text-primary">
                                  {formatHeaderDiffValue(field, "after")}
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : null}

                      {selectedDiff.isInitial || diffMode === "full" ? (
                        <dl className="grid grid-cols-2 gap-x-6 gap-y-3 lg:grid-cols-4">
                          <InfoCell label="采购单号" value={selectedRevision.snapshot.code} layout="inline" />
                          <InfoCell label="门店" value={selectedRevision.snapshot.storeName} layout="inline" />
                          <InfoCell label="供应商" value={selectedRevision.snapshot.supplierName} layout="inline" />
                          <InfoCell label="总金额" value={formatMoney(selectedRevision.snapshot.totalAmount)} emphasis layout="inline" />
                        </dl>
                      ) : null}

                      {!selectedDiff.isInitial && diffMode === "changes" && visibleDiffItems.length === 0 ? (
                        <div className="rounded-lg border border-skeu-border bg-muted/30 px-4 py-3 text-sm text-muted-foreground">
                          本次版本采购明细未发生变更，可切换「完整快照」查看全部明细。
                        </div>
                      ) : (
                        <DataTable<PurchaseRevisionItemDiff>
                          variant="skeu"
                          data={visibleDiffItems}
                          tableClassName="w-full min-w-[640px]"
                          columns={diffColumns}
                          emptyState={{ title: "暂无明细快照", description: "该版本没有采购明细" }}
                        />
                      )}
                    </div>
                  </section>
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
