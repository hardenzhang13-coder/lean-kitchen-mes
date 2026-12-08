import { PurchaseOrderEditClient } from "@/app/components/purchase/purchase-order-edit-client";

export default async function EditPurchaseOrderPage({ params }: { params: Promise<{ id: string }> }) {
  await params;
  return <PurchaseOrderEditClient />;
}
