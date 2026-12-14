/**
 * 排程 / 生产计划状态枚举（前后端共用，唯一真源）。
 *
 * 状态值由排程与生产计划共用；两者的「已完成」触发动作不同。
 * 落库为中文短值，`label` 只用于展示；渲染入口见
 * `app/components/ui/schedule-status-tag.tsx`。
 */

export const SCHEDULE_STATUS = {
  PENDING: "待生效",
  ACTIVE: "进行中",
  COMPLETED: "已完成",
} as const;

export const SCHEDULE_STATUS_VALUES = [
  SCHEDULE_STATUS.PENDING,
  SCHEDULE_STATUS.ACTIVE,
  SCHEDULE_STATUS.COMPLETED,
] as const;

export type ScheduleStatus = (typeof SCHEDULE_STATUS_VALUES)[number];

export type ScheduleStatusVariant = "warning" | "info" | "success" | "neutral";

export interface ScheduleStatusOption {
  value: ScheduleStatus;
  label: string;
  description: string;
  variant: ScheduleStatusVariant;
}

export const SCHEDULE_STATUS_OPTIONS: readonly ScheduleStatusOption[] = [
  {
    value: SCHEDULE_STATUS.PENDING,
    label: "待生效",
    description: "可修改、可删除、可确认生产",
    variant: "warning",
  },
  {
    value: SCHEDULE_STATUS.ACTIVE,
    label: "进行中",
    description: "已确认；纳入切配计划并等待生产入库",
    variant: "info",
  },
  {
    value: SCHEDULE_STATUS.COMPLETED,
    label: "已完成",
    description: "排程与生产计划均由完成生产入库驱动；出库不回写状态",
    variant: "success",
  },
] as const;

export function getScheduleStatusOption(
  status?: string | null
): ScheduleStatusOption | null {
  if (!status) return null;
  return SCHEDULE_STATUS_OPTIONS.find((option) => option.value === status) ?? null;
}

export function isValidScheduleStatus(
  status: unknown
): status is ScheduleStatus {
  return (
    typeof status === "string" &&
    (SCHEDULE_STATUS_VALUES as readonly string[]).includes(status)
  );
}

export function scheduleStatusToVariant(
  status?: string | null
): ScheduleStatusVariant {
  return getScheduleStatusOption(status)?.variant ?? "neutral";
}
