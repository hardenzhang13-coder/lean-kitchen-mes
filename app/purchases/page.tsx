import { Suspense } from "react";
import { PurchasePageClient } from "@/app/components/purchase/purchase-page-client";

export default function PurchasesPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-muted-foreground">加载中...</div>}>
      <PurchasePageClient />
    </Suspense>
  );
}
