"use client";

import { FormDialog } from "@/app/components/ui/form-dialog";
import { AppDialogContent } from "@/app/components/ui/app-dialog";
import { DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DetailSection, InfoCell } from "@/app/components/ui/detail-section";
import { EmptyValue } from "@/app/components/ui/empty-value";
import { PurchaseCategoryTag } from "@/app/components/ui/purchase-category-tag";
import { PurchaseOrderStatusTag } from "@/app/components/ui/purchase-order-status-tag";
import { SkeuButton } from "@/app/components/ui/skeu-button";
import { formatMoney } from "@/lib/shared/display-format";
import type { PurchaseLedgerRow } from "./purchase-types";

export function PurchaseLedgerDetailDialog({
  row,
  onClose,
  onViewOrder,
}: {
  row: PurchaseLedgerRow | null;
  onClose: () => void;
  onViewOrder: (orderId: number) => void;
}) {
  return (
    <FormDialog open={row != null} onOpenChange={(open) => { if (!open) onClose(); }}>
      <AppDialogContent size="form">
        <DialogHeader>
          <DialogTitle className="text-lg">采购流水详情</DialogTitle>
        </DialogHeader>
        {row ? (
          <DetailSection title="流水信息" cols={2} variant="inline">
            <InfoCell label="采购日期" value={row.purchaseDate} layout="inline" />
            <InfoCell label="状态" value={<PurchaseOrderStatusTag status={row.status} />} layout="inline" />
            <InfoCell label="门店" value={row.storeName} layout="inline" />
            <InfoCell label="供应商" value={row.supplierName} layout="inline" />
            <InfoCell label="原料" value={row.ingredientName} className="col-span-2" layout="inline" />
            <InfoCell label="类别" value={<PurchaseCategoryTag category={row.expenseCategory} />} layout="inline" />
            <InfoCell label="采购人" value={row.purchaserName || <EmptyValue />} layout="inline" pill={!!row.purchaserName} pillTone="emerald" />
            <InfoCell label="数量" value={`${row.qty} ${row.purchaseUnit}`} layout="inline" />
            <InfoCell label="单价" value={formatMoney(row.unitPrice)} layout="inline" />
            <InfoCell label="金额" value={formatMoney(row.amount)} emphasis layout="inline" />
            <InfoCell label="采购单号" value={row.orderCode} className="col-span-2" layout="inline" pill pillTone="amber" />
          </DetailSection>
        ) : null}
        <DialogFooter>
          <SkeuButton variant="outline" onClick={onClose}>关闭</SkeuButton>
          <SkeuButton disabled={!row} onClick={() => { if (row) onViewOrder(row.orderId); }}>查看采购单</SkeuButton>
        </DialogFooter>
      </AppDialogContent>
    </FormDialog>
  );
}
