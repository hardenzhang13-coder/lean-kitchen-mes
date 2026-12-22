"use client";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/shared/utils";

interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

interface SelectFieldProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  ariaLabel?: string;
  "aria-invalid"?: boolean;
  "aria-describedby"?: string;
}

const EMPTY_OPTION_SENTINEL = "__select_field_empty__";

export function SelectField({
  id,
  value,
  onChange,
  options,
  placeholder = "请选择",
  disabled = false,
  className = "",
  ariaLabel,
  "aria-invalid": ariaInvalid,
  "aria-describedby": ariaDescribedBy,
}: SelectFieldProps) {
  const hasEmptyOption = options.some((opt) => opt.value === "");
  const toInternalValue = (val: string) =>
    hasEmptyOption && val === "" ? EMPTY_OPTION_SENTINEL : val;
  const fromInternalValue = (val: string) =>
    hasEmptyOption && val === EMPTY_OPTION_SENTINEL ? "" : val;

  // Base UI SelectValue 在下拉未打开过时不认识选项 label，会回退渲染原始 value。
  // 显式传入匹配到的 label，保证有值（含空串“全部”）时始终显示中文文案。
  const selectedLabel = options.find((o) => o.value === value)?.label;
  return (
    <Select
      value={toInternalValue(value)}
      onValueChange={(nextValue) => {
        if (nextValue !== null) onChange(fromInternalValue(nextValue));
      }}
      disabled={disabled}
    >
      <SelectTrigger
        id={id}
        className={cn("skeu-trigger w-full", className)}
        aria-label={ariaLabel}
        aria-invalid={ariaInvalid}
        aria-describedby={ariaDescribedBy}
      >
        <SelectValue placeholder={placeholder}>{selectedLabel}</SelectValue>
      </SelectTrigger>
      <SelectContent className="skeu-popover">
        {options.map((opt) => (
          <SelectItem
            key={opt.value === "" ? EMPTY_OPTION_SENTINEL : opt.value}
            value={toInternalValue(opt.value)}
            disabled={opt.disabled}
          >
            {opt.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
