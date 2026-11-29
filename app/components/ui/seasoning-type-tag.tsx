"use client";

import { getSeasoningProductTypeOption } from "@/lib/shared/seasoning-product";
import { SkeuChipTag, type ChipTone } from "@/app/components/ui/skeu-chip";

interface SeasoningTypeTagProps {
  /** 产物/原材料类型：值来自类型字典（单品调料/复合调料/成品酱料/东方香料/西方香料…），动态可扩 */
  type?: string | null;
  className?: string;
}

/** 已知类型各用一种色相，列表扫读时一眼可分；字典新增类型落 slate 兜底 */
const TYPE_TONES: Record<string, ChipTone> = {
  单品调料: "amber",
  复合调料: "violet",
  成品酱料: "red",
  东方香料: "orange",
  西方香料: "green",
};

export function SeasoningTypeTag({ type, className }: SeasoningTypeTagProps) {
  // 类型字典动态化后值不再局限于内置三值：值即标签，未知类型也要渲染
  if (!type) return null;
  const option = getSeasoningProductTypeOption(type);

  return (
    <SkeuChipTag tone={TYPE_TONES[type] ?? "slate"} className={className}>
      {option?.label ?? type}
    </SkeuChipTag>
  );
}
