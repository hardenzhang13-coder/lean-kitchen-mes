import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/shared/utils";

export type MetricCardTone = "orange" | "blue" | "green" | "violet" | "slate";

const TONE_CLASS: Record<MetricCardTone, string> = {
  orange: "bg-[linear-gradient(180deg,#FFAA33_0%,#F07C1F_100%)] shadow-[0_2px_5px_rgba(240,124,31,0.40),0_5px_14px_rgba(15,23,42,0.10)]",
  blue: "bg-[linear-gradient(180deg,#5B9FFF_0%,#2F6FE0_100%)] shadow-[0_2px_5px_rgba(47,111,224,0.40),0_5px_14px_rgba(15,23,42,0.10)]",
  green: "bg-[linear-gradient(180deg,#5BBE6E_0%,#2E9E52_100%)] shadow-[0_2px_5px_rgba(46,158,82,0.40),0_5px_14px_rgba(15,23,42,0.10)]",
  violet: "bg-[linear-gradient(180deg,#9F8CFF_0%,#6E54E8_100%)] shadow-[0_2px_5px_rgba(110,84,232,0.40),0_5px_14px_rgba(15,23,42,0.10)]",
  slate: "bg-[linear-gradient(180deg,#8FA3B8_0%,#5C738C_100%)] shadow-[0_2px_5px_rgba(92,115,140,0.40),0_5px_14px_rgba(15,23,42,0.10)]",
};

interface MetricCardProps {
  icon: LucideIcon;
  label: string;
  value: string | number;
  tone?: MetricCardTone;
  className?: string;
}

/** 设置模块 iOS 视觉语言的只读指标卡：暖白纸面 + 渐变磁贴，不承担点击交互。 */
export function MetricCard({ icon: Icon, label, value, tone = "blue", className }: MetricCardProps) {
  return (
    <div
      className={cn(
        "flex min-h-[92px] items-center gap-3 rounded-[14px] border border-black/[0.06] bg-[linear-gradient(180deg,#ffffff_0%,#fcfbf9_100%)] p-3.5 pr-4",
        "shadow-[0_1px_2px_rgba(15,23,42,0.04),0_3px_12px_rgba(15,23,42,0.06)]",
        className
      )}
    >
      <span
        className={cn(
          "flex h-11 w-11 shrink-0 items-center justify-center rounded-[11px] text-white",
          "shadow-[inset_0_1px_0_rgba(255,255,255,0.40)]",
          TONE_CLASS[tone]
        )}
      >
        <Icon className="h-[22px] w-[22px] [text-shadow:0_1px_1px_rgba(0,0,0,0.18)]" aria-hidden />
      </span>
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="text-2xl font-bold tracking-tight tabular-nums text-foreground">{value}</span>
        <span className="text-xs text-muted-foreground">{label}</span>
      </span>
    </div>
  );
}
