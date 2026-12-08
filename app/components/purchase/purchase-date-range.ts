import { endOfMonth, endOfWeek, parseISO, startOfMonth, startOfWeek } from "date-fns";
import type { DateRangePresetOption } from "@/app/components/ui/date-range-picker";
import { toDateInputValue } from "@/lib/shared/date-format";

export const PURCHASE_DATE_RANGE_PRESETS: readonly DateRangePresetOption[] = [
  {
    value: "day",
    label: "当日",
    resolve: (referenceDate) => ({ startDate: referenceDate, endDate: referenceDate }),
  },
  {
    value: "week",
    label: "本周",
    resolve: (referenceDate) => {
      const date = parseISO(referenceDate);
      return {
        startDate: toDateInputValue(startOfWeek(date, { weekStartsOn: 1 })),
        endDate: toDateInputValue(endOfWeek(date, { weekStartsOn: 1 })),
      };
    },
  },
  {
    value: "month",
    label: "本月",
    resolve: (referenceDate) => {
      const date = parseISO(referenceDate);
      return {
        startDate: toDateInputValue(startOfMonth(date)),
        endDate: toDateInputValue(endOfMonth(date)),
      };
    },
  },
];
