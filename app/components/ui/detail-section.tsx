import type { ReactNode } from "react";

import { cn } from "@/lib/shared/utils";

export type InfoPillTone = "slate" | "orange" | "blue" | "violet" | "rose" | "emerald" | "amber";

const INFO_PILL_TONE_CLASS: Record<InfoPillTone, string> = {
  slate: "border-slate-200 bg-slate-50 text-slate-700",
  orange: "border-orange-200 bg-orange-50 text-orange-700",
  blue: "border-blue-200 bg-blue-50 text-blue-700",
  violet: "border-violet-200 bg-violet-50 text-violet-700",
  rose: "border-rose-200 bg-rose-50 text-rose-700",
  emerald: "border-emerald-200 bg-emerald-50 text-emerald-700",
  amber: "border-amber-200 bg-amber-50 text-amber-700",
};

/**
 * 详情内容分组：分组标题 + 组内信息单元。
 * 详情抽屉与详情页共用，避免各模块各写一套「基础信息 / 采购与计量」式分组。
 */

export function DetailSection({
  title,
  cols = 2,
  children,
  variant = "card",
}: {
  title: string;
  cols?: 1 | 2 | 3 | 4;
  children: ReactNode;
  variant?: "card" | "inline";
}) {
  const colClass = {
    1: "grid-cols-1",
    2: "grid-cols-2",
    3: "grid-cols-1 sm:grid-cols-2 xl:grid-cols-3",
    4: "grid-cols-2 lg:grid-cols-4",
  }[cols];

  return (
    <section className={cn(
      "min-w-0",
      variant === "card" && "overflow-hidden rounded-xl border border-skeu-border bg-card skeu-surface shadow-sk-raised"
    )}>
      <h3 className={cn(
        "font-semibold",
        variant === "card"
          ? "skeu-surface-muted border-b border-skeu-border px-4 py-3 text-sm"
          : "mb-3 text-xs tracking-wide text-muted-foreground"
      )}>
        {title}
      </h3>
      <dl className={cn(
        "grid",
        variant === "card" ? "gap-x-8 gap-y-5 p-4" : "gap-x-6 gap-y-2.5",
        colClass
      )}>
        {children}
      </dl>
    </section>
  );
}

export function InfoCell({
  label,
  value,
  emphasis = false,
  className,
  layout = "stacked",
  pill = false,
  pillTone = "slate",
}: {
  label: string;
  value: ReactNode;
  /** 强调显示：用于价格、数量等核心字段 */
  emphasis?: boolean;
  className?: string;
  layout?: "stacked" | "inline";
  /** 短文本值使用浅色胶囊；长文本、时间和金额不要开启 */
  pill?: boolean;
  pillTone?: InfoPillTone;
}) {
  return (
    <div className={cn("min-w-0", layout === "inline" && "flex items-baseline gap-2", className)}>
      <dt className={cn("text-xs text-muted-foreground", layout === "inline" && "w-20 shrink-0")}>{label}</dt>
      <dd
        className={cn(
          "break-words text-sm leading-6",
          layout === "inline" ? "min-w-0 flex-1" : "mt-1",
          emphasis ? "font-semibold text-primary" : "font-medium text-foreground"
        )}
      >
        {pill ? (
          <span className={cn(
            "inline-flex max-w-full items-center overflow-hidden text-ellipsis whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-medium leading-5",
            INFO_PILL_TONE_CLASS[pillTone]
          )}>
            {value}
          </span>
        ) : value}
      </dd>
    </div>
  );
}
