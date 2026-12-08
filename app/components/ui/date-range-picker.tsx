"use client";

import { useState } from "react";
import { CalendarDays } from "lucide-react";
import { format, parseISO } from "date-fns";
import { zhCN } from "date-fns/locale";
import type { DateRange } from "react-day-picker";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { cn } from "@/lib/shared/utils";

export type DateRangeValue = {
  startDate: string;
  endDate: string;
};

export type DateRangePresetOption = {
  value: string;
  label: string;
  resolve: (referenceDate: string) => DateRangeValue;
};

const toDateValue = (value: Date) => `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`;

const toCalendarRange = (value: DateRangeValue): DateRange | undefined => {
  if (!value.startDate || !value.endDate) return undefined;
  return { from: parseISO(value.startDate), to: parseISO(value.endDate) };
};

const inferPreset = (value: DateRangeValue, presets: readonly DateRangePresetOption[], referenceDate: string) => {
  if (!value.startDate || !value.endDate) return "custom";
  const matched = presets.find((preset) => {
    const range = preset.resolve(referenceDate);
    return range.startDate === value.startDate && range.endDate === value.endDate;
  });
  return matched?.value ?? "custom";
};

export function DateRangePicker({
  value,
  onChange,
  placeholder = "选择日期范围",
  className,
  disabled = false,
  referenceDate,
  presets = [],
}: {
  value: DateRangeValue;
  onChange: (value: DateRangeValue) => void;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
  /** 快捷选择使用的基准日期；默认今天，演示或固定业务日期可由调用方传入 */
  referenceDate?: string;
  presets?: readonly DateRangePresetOption[];
}) {
  const [open, setOpen] = useState(false);
  const [calendarRange, setCalendarRange] = useState<DateRange | undefined>(() => toCalendarRange(value));
  const activeReferenceDate = referenceDate || toDateValue(new Date());
  const [preset, setPreset] = useState(() => inferPreset(value, presets, activeReferenceDate));
  const label = value.startDate && value.endDate
    ? value.startDate === value.endDate
      ? format(parseISO(value.startDate), "yyyy年MM月dd日", { locale: zhCN })
      : `${format(parseISO(value.startDate), "yyyy年MM月dd日", { locale: zhCN })} — ${format(parseISO(value.endDate), "yyyy年MM月dd日", { locale: zhCN })}`
    : placeholder;

  const handleOpenChange = (next: boolean) => {
    setCalendarRange(toCalendarRange(value));
    setPreset(inferPreset(value, presets, activeReferenceDate));
    setOpen(next);
  };

  const applyValue = (next: DateRangeValue) => {
    onChange(next);
    setOpen(false);
  };

  const selectPreset = (next: string) => {
    setPreset(next);
    if (next === "custom") {
      setCalendarRange(undefined);
      return;
    }
    const option = presets.find((presetOption) => presetOption.value === next);
    if (option) applyValue(option.resolve(activeReferenceDate));
  };

  const handleCalendarSelect = (range: DateRange | undefined) => {
    const isCompletingRange = preset === "custom" && !!calendarRange?.from && !calendarRange.to;
    setPreset("custom");
    if (isCompletingRange && range?.from && range.to) {
      setCalendarRange(range);
      applyValue({ startDate: toDateValue(range.from), endDate: toDateValue(range.to) });
      return;
    }
    setCalendarRange(range?.from ? { from: range.from, to: undefined } : undefined);
  };

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger
        disabled={disabled}
        data-focus="field"
        className={cn(
          "skeu-trigger flex h-11 w-full cursor-pointer items-center justify-start gap-2 whitespace-nowrap text-left",
          disabled && "cursor-not-allowed opacity-50",
          className
        )}
      >
        <CalendarDays className="h-4 w-4 shrink-0 text-muted-foreground" />
        <span className={cn(!value.startDate && "text-muted-foreground")}>{label}</span>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-auto space-y-3 p-3">
        {presets.length > 0 && (
          <div role="group" aria-label="日期范围快捷选择" className="flex items-center gap-4 border-b border-skeu-border pb-2">
            {[...presets, { value: "custom", label: "自定义", resolve: () => ({ startDate: "", endDate: "" }) }].map((option) => (
              <button
                key={option.value}
                type="button"
                aria-pressed={preset === option.value}
                onClick={() => selectPreset(option.value)}
                className={cn(
                  "text-xs font-semibold transition-colors hover:text-foreground",
                  preset === option.value ? "text-primary" : "text-muted-foreground"
                )}
              >
                {option.label}
              </button>
            ))}
          </div>
        )}
        <Calendar
          mode="range"
          selected={calendarRange}
          onSelect={handleCalendarSelect}
          locale={zhCN}
          numberOfMonths={1}
          className="p-0"
        />
      </PopoverContent>
    </Popover>
  );
}
