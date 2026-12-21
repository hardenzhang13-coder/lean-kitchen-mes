"use client";

import { useMemo, useState } from "react";
import { ChevronRight, ShieldAlert } from "lucide-react";
import {
  getPermissionResponsibilityGroups,
  type PermissionResponsibilityGroup,
  type PermissionResponsibilityKey,
} from "@/lib/shared/permission-presentation";
import { cn } from "@/lib/shared/utils";

export type PermissionItem = {
  code: string;
  module: string;
  action: string;
  description: string | null;
};

interface RolePermissionEditorProps {
  permissions: PermissionItem[];
  selectedCodes: string[];
  onChange: (next: string[]) => void;
  readOnly?: boolean;
}

type ResponsibilitySummary =
  | "未授权"
  | "只读"
  | "部分授权"
  | "全部授权";

const SUMMARY_CLASS: Record<ResponsibilitySummary, string> = {
  未授权: "text-muted-foreground",
  只读: "text-foreground",
  部分授权: "font-medium text-foreground",
  全部授权: "font-medium text-primary",
};

function summarizeGroup(
  group: PermissionResponsibilityGroup,
  selectedSet: Set<string>
): ResponsibilitySummary {
  const visibleItems = group.items.filter((item) => !item.hidden);
  const selected = visibleItems.filter((item) => selectedSet.has(item.code));
  if (selected.length === 0) return "未授权";
  if (selected.length === visibleItems.length) return "全部授权";
  if (selected.every((item) => item.code.endsWith(".view"))) return "只读";
  return "部分授权";
}

export function RolePermissionEditor({
  permissions,
  selectedCodes,
  onChange,
  readOnly = false,
}: RolePermissionEditorProps) {
  const groups = useMemo(
    () => getPermissionResponsibilityGroups(permissions),
    [permissions]
  );
  const selectedSet = useMemo(() => new Set(selectedCodes), [selectedCodes]);
  const [openGroup, setOpenGroup] = useState<PermissionResponsibilityKey | null>(
    () =>
      groups.find((group) =>
        group.items.some((item) => !item.hidden && selectedSet.has(item.code))
      )?.key ??
      groups[0]?.key ??
      null
  );

  const regularGroups = groups.filter((group) => !group.sensitive);
  const sensitiveGroup = groups.find((group) => group.sensitive);
  const activeOpenGroup = groups.some((group) => group.key === openGroup)
    ? openGroup
    : regularGroups[0]?.key ?? sensitiveGroup?.key ?? null;

  const toggleCode = (code: string) => {
    if (readOnly) return;
    if (selectedSet.has(code)) {
      onChange(selectedCodes.filter((item) => item !== code));
      return;
    }
    onChange([...selectedCodes, code]);
  };

  const renderGroup = (group: PermissionResponsibilityGroup) => {
    const visibleItems = group.items.filter((item) => !item.hidden);
    if (visibleItems.length === 0) return null;
    const open = activeOpenGroup === group.key;
    const summary = summarizeGroup(group, selectedSet);

    return (
      <section
        key={group.key}
        className={cn(
          "border-b border-border",
          group.sensitive &&
            "mt-6 border-t border-destructive/20 bg-destructive/[0.02]"
        )}
      >
        <button
          type="button"
          aria-expanded={open}
          aria-controls={`permission-group-${group.key}`}
          onClick={() => setOpenGroup(open ? null : group.key)}
          className={cn(
            "grid w-full cursor-pointer grid-cols-[minmax(0,1fr)_auto_18px] items-center gap-4 px-1 py-4 text-left outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--sk-focus)]",
            group.sensitive && "px-3 text-destructive"
          )}
        >
          <span className="flex min-w-0 flex-col gap-0.5">
            <span className="flex items-center gap-2">
              {group.sensitive ? (
                <ShieldAlert
                  aria-hidden
                  className="h-4 w-4 shrink-0 text-destructive"
                />
              ) : null}
              <span
                className={cn(
                  "text-sm font-semibold text-foreground",
                  group.sensitive && "text-destructive"
                )}
              >
                {group.label}
              </span>
            </span>
            <span className="text-xs text-muted-foreground">
              {group.description}
            </span>
          </span>
          <span className="hidden text-right text-xs text-muted-foreground sm:block">
            <span className={SUMMARY_CLASS[summary]}>{summary}</span>
          </span>
          <ChevronRight
            aria-hidden
            className={cn(
              "h-4 w-4 text-muted-foreground transition-transform duration-150",
              open && "rotate-90"
            )}
          />
        </button>

        {open ? (
          <div
            id={`permission-group-${group.key}`}
            role="region"
            aria-label={`${group.label}权限`}
            className="grid gap-0.5 pb-3 pl-1"
          >
            {visibleItems.map((item) => {
              const checked = selectedSet.has(item.code);
              return (
                <label
                  key={item.code}
                  className={cn(
                    "grid cursor-pointer grid-cols-[20px_minmax(0,1fr)] gap-2.5 rounded-lg px-2.5 py-2 transition-colors hover:bg-muted/40",
                    readOnly && "cursor-default hover:bg-transparent"
                  )}
                >
                  <input
                    type="checkbox"
                    aria-label={item.label}
                    aria-describedby={`permission-description-${item.code}`}
                    checked={checked}
                    disabled={readOnly}
                    onChange={() => toggleCode(item.code)}
                    className="mt-0.5 h-4 w-4 accent-primary disabled:cursor-not-allowed disabled:opacity-55"
                  />
                  <span className="flex min-w-0 flex-col gap-0.5">
                    <span className="text-[13px] font-medium text-foreground">
                      {item.label}
                    </span>
                    <span
                      id={`permission-description-${item.code}`}
                      className="text-xs leading-5 text-muted-foreground"
                    >
                      {item.description}
                    </span>
                  </span>
                </label>
              );
            })}
          </div>
        ) : null}
      </section>
    );
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col" aria-label="角色权限配置">
      <div className="border-t border-border">
        {regularGroups.map(renderGroup)}
      </div>
      {sensitiveGroup ? renderGroup(sensitiveGroup) : null}
    </div>
  );
}
