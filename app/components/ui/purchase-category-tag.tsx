import { cn } from "@/lib/shared/utils";
import {
  getPurchaseCategoryOption,
  type PurchaseCategoryTone,
} from "@/lib/shared/purchase";

const TONE_CLASS: Record<PurchaseCategoryTone, string> = {
  green: "border-emerald-200 bg-emerald-50 text-emerald-700",
  blue: "border-blue-200 bg-blue-50 text-blue-700",
  orange: "border-orange-200 bg-orange-50 text-orange-700",
  amber: "border-amber-200 bg-amber-50 text-amber-700",
  pink: "border-pink-200 bg-pink-50 text-pink-700",
  violet: "border-violet-200 bg-violet-50 text-violet-700",
  teal: "border-teal-200 bg-teal-50 text-teal-700",
  red: "border-red-200 bg-red-50 text-red-700",
  slate: "border-slate-200 bg-slate-50 text-slate-700",
};

export function PurchaseCategoryTag({
  category,
  className,
}: {
  category?: string | null;
  className?: string;
}) {
  const option = getPurchaseCategoryOption(category);
  return (
    <span
      className={cn(
        "skeu-badge inline-flex h-[26px] items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 text-xs font-semibold",
        TONE_CLASS[option?.tone ?? "slate"],
        className
      )}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden />
      {option?.label ?? category ?? "—"}
    </span>
  );
}
