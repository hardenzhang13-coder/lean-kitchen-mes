"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { PurchaseOrderForm } from "./purchase-order-form";
import { parseObject } from "@/lib/client/api";
import { toast } from "sonner";
import type { PurchaseOrder } from "./purchase-types";
import { LoadingState } from "@/app/components/ui/loading-state";
import { PageShell } from "@/app/components/ui/page-shell";
import { PageHeader } from "@/app/components/ui/page-header";
import { SkeuButton } from "@/app/components/ui/skeu-button";
import { useRouter } from "next/navigation";

export function PurchaseOrderEditClient() {
  const params = useParams<{ id: string }>();
  const [order, setOrder] = useState<PurchaseOrder | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();

  useEffect(() => {
    fetch(`/api/purchase-orders/${params.id}`)
      .then((res) => parseObject<PurchaseOrder>(res))
      .then((data) => {
        if (!data) { toast.error("采购单不存在"); return; }
        setOrder(data);
      })
      .finally(() => setLoading(false));
  }, [params.id]);

  if (loading) return <PageShell variant="panel"><LoadingState type="page" /></PageShell>;
  if (!order) return <PageShell variant="panel"><div className="p-6 text-sm text-muted-foreground">采购单不存在</div></PageShell>;
  if (order.status !== "正常") {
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
