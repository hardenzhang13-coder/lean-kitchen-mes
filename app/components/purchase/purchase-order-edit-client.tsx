"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { PurchaseOrderForm } from "./purchase-order-form";
import { apiGet } from "@/lib/client/api";
import { getErrorMessage } from "@/lib/shared/error-utils";
import { toast } from "sonner";
import type { PurchaseOrder } from "./purchase-types";
import { LoadingState } from "@/app/components/ui/loading-state";
import { PageShell } from "@/app/components/ui/page-shell";
import { PageHeader } from "@/app/components/ui/page-header";
import { SkeuButton } from "@/app/components/ui/skeu-button";
import { useRouter } from "next/navigation";
import { PURCHASE_ORDER_STATUS } from "@/lib/shared/purchase";

export function PurchaseOrderEditClient() {
  const params = useParams<{ id: string }>();
  const [order, setOrder] = useState<PurchaseOrder | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();

  useEffect(() => {
    apiGet<PurchaseOrder>(`/api/purchase-orders/${params.id}`)
      .then((data) => setOrder(data))
      .catch((error: unknown) => toast.error(getErrorMessage(error)))
      .finally(() => setLoading(false));
  }, [params.id]);

  if (loading) return <PageShell variant="panel"><LoadingState type="page" /></PageShell>;
  if (!order) return <PageShell variant="panel"><div className="p-6 text-sm text-muted-foreground">采购单不存在</div></PageShell>;
  if (order.status !== PURCHASE_ORDER_STATUS.NORMAL) {
    return (
      <PageShell
        variant="panel"
        header={<PageHeader variant="topbar" showBack backHref="/purchases" title={`采购单 ${order.code}`} description="已作废采购单不可编辑" />}
      >
        <div className="flex min-h-0 flex-1 items-center justify-center p-6">
          <SkeuButton variant="outline" onClick={() => router.push("/purchases")}>返回采购台账</SkeuButton>
        </div>
      </PageShell>
    );
  }
  return <PurchaseOrderForm order={order} />;
}
