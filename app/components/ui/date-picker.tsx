"use client";

import { useState } from "react";
import { format, parseISO } from "date-fns";
import { zhCN } from "date-fns/locale";
import { CalendarIcon } from "lucide-react";
import { Calendar } from "@/components/ui/calendar";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/lib/shared/utils";
import { getWeekDay } from "@/lib/shared/date-format";

interface DatePickerProps {
  value?: string;
  onChange?: (dateString: string) => void;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
  id?: string;
  clearable?: boolean;
  /** 在日期后追加星期，便于一眼确认是周几 */
  showWeekday?: boolean;
}

export function DatePicker({
  value,
  onChange,
  placeholder = "请选择日期",
  className,
  disabled = false,
  id,
  clearable = false,
  showWeekday = false,
}: DatePickerProps) {
  const [open, setOpen] = useState(false);

  const selectedDate = value ? parseISO(value) : undefined;

  const handleSelect = (date?: Date) => {
    if (date) {
      const year = date.getFullYear();
      const month = String(date.getMonth() + 1).padStart(2, "0");
      const day = String(date.getDate()).padStart(2, "0");
      const dateString = `${year}-${month}-${day}`;
      onChange?.(dateString);
    } else {
      onChange?.("");
    }
    setOpen(false);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        id={id}
        disabled={disabled}
        className={cn(
          "flex w-full items-center justify-start overflow-hidden whitespace-nowrap text-left skeu-trigger",
          disabled && "cursor-not-allowed opacity-50",
          className
        )}
      >
        <CalendarIcon className="mr-2 h-4 w-4 shrink-0 text-muted-foreground" />
        {selectedDate ? (
          <>
            {format(selectedDate, "yyyy年MM月dd日", { locale: zhCN })}
            {showWeekday && value && (
              <span className="ml-2 text-sm text-muted-foreground">
                {getWeekDay(value)}
              </span>
            )}
          </>
        ) : (
          <span className="text-muted-foreground">{placeholder}</span>
        )}
      </PopoverTrigger>
      <PopoverContent className="skeu-popover w-auto p-0" align="start">
        <Calendar
          mode="single"
          selected={selectedDate}
          onSelect={handleSelect}
          locale={zhCN}
        />
        {clearable && value && (
          <div className="border-t border-skeu-border p-2">
            <Button
              type="button"
              variant="ghost"
              className="h-8 w-full text-xs"
              onClick={() => {
                onChange?.("");
                setOpen(false);
              }}
            >
              清除日期
            </Button>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
