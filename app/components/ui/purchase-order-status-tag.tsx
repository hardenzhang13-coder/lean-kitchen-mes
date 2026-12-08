import { StatusBadge } from "@/app/components/ui/status-badge";
import { getPurchaseOrderStatusOption } from "@/lib/shared/purchase";

export function PurchaseOrderStatusTag({ status }: { status?: string | null }) {
  const option = getPurchaseOrderStatusOption(status);
  return <StatusBadge status={option?.label ?? status} variant={option?.variant ?? "neutral"} />;
}
