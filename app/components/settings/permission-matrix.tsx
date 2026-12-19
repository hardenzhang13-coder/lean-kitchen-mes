"use client";

import { useMemo, useState } from "react";
import { Check, Lock, Minus, Shield } from "lucide-react";
import { cn } from "@/lib/shared/utils";
import { SkeuButton } from "@/app/components/ui/skeu-button";

export type PermissionItem = {
  code: string;
  module: string;
  action: string;
  description: string | null;
};

export type PermissionDomainKey = "all" | "operations" | "master" | "dictionary" | "governance";

const DOMAIN_META: Array<{
  key: Exclude<PermissionDomainKey, "all">;
  label: string;
  tabLabel: string;
  modules: string[];
}> = [
  {
    key: "operations",
    label: "业务作业",
    tabLabel: "业务作业",
    modules: ["工作台", "菜品排程", "生产计划", "净菜库存", "出库单", "销售回录", "实际采购"],
  },
  {
    key: "master",
    label: "菜品与原料",
    tabLabel: "菜品与原料",
    modules: ["原料档案", "净料档案", "调料产物", "菜品档案"],
  },
  {
    key: "dictionary",
    label: "基础字典与组织",
    tabLabel: "基础字典",
    modules: ["食材分类", "调料类型", "菜品类别", "份量档案", "净菜包装", "单位", "门店", "供应商"],
  },
  {
    key: "governance",
    label: "治理与系统",
    tabLabel: "治理与系统",
    modules: ["设置", "个人资料", "用户管理", "角色权限", "Agent 凭证", "系统"],
  },
];

const MODULE_ORDER = new Map<string, { domain: Exclude<PermissionDomainKey, "all">; order: number }>();
DOMAIN_META.forEach((domain) => {
  domain.modules.forEach((mod, idx) => {
    MODULE_ORDER.set(mod, { domain: domain.key, order: idx });
  });
});

type ActionSlot = "view" | "create" | "update" | "delete" | "extra";

function classifyAction(code: string): ActionSlot {
  const action = code.split(".")[1] ?? "";
  if (action === "view") return "view";
  if (action === "create") return "create";
  if (action === "update") return "update";
  if (action === "delete" || action === "revoke") return "delete";
  return "extra";
}

interface ModuleMatrixRow {
  module: string;
  domain: Exclude<PermissionDomainKey, "all">;
  view: PermissionItem | null;
  create: PermissionItem | null;
  update: PermissionItem | null;
  delete: PermissionItem | null;
  extras: PermissionItem[];
  allCodes: string[];
}

function buildRows(items: PermissionItem[]): ModuleMatrixRow[] {
  const map = new Map<string, ModuleMatrixRow>();
  for (const item of items) {
    const meta = MODULE_ORDER.get(item.module) ?? { domain: "governance", order: 999 };
    const existing = map.get(item.module) ?? {
      module: item.module,
      domain: meta.domain,
      view: null,
      create: null,
      update: null,
      delete: null,
      extras: [],
      allCodes: [],
    };
    const slot = classifyAction(item.code);
    if (slot === "view") existing.view = item;
    else if (slot === "create") existing.create = item;
    else if (slot === "update") existing.update = item;
    else if (slot === "delete") existing.delete = item;
    else existing.extras.push(item);
    existing.allCodes.push(item.code);
    map.set(item.module, existing);
  }

  return Array.from(map.values()).sort((a, b) => {
    const da = DOMAIN_META.findIndex((d) => d.key === a.domain);
    const db = DOMAIN_META.findIndex((d) => d.key === b.domain);
    if (da !== db) return da - db;
    return (MODULE_ORDER.get(a.module)?.order ?? 999) - (MODULE_ORDER.get(b.module)?.order ?? 999);
  });
}

function MatrixCheck({
  checked,
  disabled,
  label,
  title,
  highlight,
  onToggle,
}: {
  checked: boolean;
  disabled?: boolean;
  label?: string;
  title?: string;
  highlight?: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      title={title}
      disabled={disabled}
      onClick={onToggle}
      className={cn(
        "inline-flex items-center justify-center gap-1.5 rounded-[8px] border text-xs font-medium transition-all duration-150 select-none",
        label ? "h-8 px-2.5 whitespace-nowrap" : "h-7 w-7",
        checked
          ? disabled
            ? "border-primary/30 bg-primary/15 text-primary/80"
            : "border-primary/80 bg-[linear-gradient(180deg,#ff8b4a_0%,#ea580c_100%)] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.45),0_1px_3px_rgba(234,88,12,0.32)] hover:brightness-105"
          : disabled
            ? "border-border/70 bg-muted/40 text-muted-foreground/50"
            : highlight
              ? "border-primary/40 bg-primary/5 text-primary hover:border-primary/70 hover:bg-primary/10"
              : "border-border bg-white text-muted-foreground shadow-[inset_0_1px_2px_rgba(15,23,42,0.06)] hover:border-primary/50 hover:text-foreground",
        disabled ? "cursor-not-allowed" : "cursor-pointer active:translate-y-px"
      )}
    >
      <span
        className={cn(
          "flex h-4 w-4 shrink-0 items-center justify-center rounded-[4px]",
          !label && "h-full w-full",
          checked && label && "bg-white/25",
          !checked && label && "border border-current/25"
        )}
      >
        {checked ? (
          disabled ? <Lock className="h-3 w-3" /> : <Check className="h-3.5 w-3.5 stroke-[2.8]" />
        ) : null}
      </span>
      {label ? <span>{label}</span> : null}
    </button>
  );
}

interface PermissionMatrixProps {
  permissions: PermissionItem[];
  selectedCodes: string[];
  onChange: (next: string[]) => void;
  readOnly?: boolean;
  /** 可选：仅高亮标注特定权限（如 Agent 接入页标出当前已接入 MCP 工具的权限） */
  highlightCodes?: Set<string>;
  highlightLabel?: string;
  compact?: boolean;
  className?: string;
}

export function PermissionMatrix({
  permissions,
  selectedCodes,
  onChange,
  readOnly = false,
  highlightCodes,
  highlightLabel,
  compact = false,
  className,
}: PermissionMatrixProps) {
  const [domainTab, setDomainTab] = useState<PermissionDomainKey>("all");
  const [onlySelected, setOnlySelected] = useState(false);

  const selectedSet = useMemo(() => new Set(selectedCodes), [selectedCodes]);
  const allRows = useMemo(() => buildRows(permissions), [permissions]);

  const tabItems: Array<{ value: PermissionDomainKey; label: string; count: number }> = useMemo(() => {
    const items: Array<{ value: PermissionDomainKey; label: string; count: number }> = [
      { value: "all", label: "全部", count: permissions.filter((p) => selectedSet.has(p.code)).length },
    ];
    for (const domain of DOMAIN_META) {
      const domainCodes = allRows
        .filter((row) => row.domain === domain.key)
        .flatMap((row) => row.allCodes);
      if (domainCodes.length === 0) continue;
      items.push({
        value: domain.key,
        label: domain.tabLabel,
        count: domainCodes.filter((code) => selectedSet.has(code)).length,
      });
    }
    return items;
  }, [allRows, permissions, selectedSet]);

  const visibleGroups = useMemo(() => {
    const targetDomains = domainTab === "all"
      ? DOMAIN_META
      : DOMAIN_META.filter((d) => d.key === domainTab);
    return targetDomains
      .map((domain) => {
        const rows = allRows.filter((row) => {
          if (row.domain !== domain.key) return false;
          if (!onlySelected) return true;
          return row.allCodes.some((code) => selectedSet.has(code));
        });
        return { domain, rows };
      })
      .filter((group) => group.rows.length > 0);
  }, [allRows, domainTab, onlySelected, selectedSet]);

  const toggleCode = (code: string) => {
    if (readOnly) return;
    if (selectedSet.has(code)) {
      onChange(selectedCodes.filter((item) => item !== code));
    } else {
      onChange([...selectedCodes, code]);
    }
  };

  const applyBatch = (codes: string[], mode: "add" | "remove" | "replace_add") => {
    if (readOnly || codes.length === 0) return;
    const next = new Set(selectedCodes);
    if (mode === "remove") {
      codes.forEach((code) => next.delete(code));
    } else if (mode === "replace_add") {
      codes.forEach((code) => next.add(code));
    } else {
      const allOn = codes.every((code) => next.has(code));
      codes.forEach((code) => {
        if (allOn) next.delete(code);
        else next.add(code);
      });
    }
    onChange(Array.from(next));
  };

  const activeScopeCodes = useMemo(
    () => visibleGroups.flatMap((group) => group.rows.flatMap((row) => row.allCodes)),
    [visibleGroups]
  );

  const activeScopeViewCodes = useMemo(
    () => visibleGroups.flatMap((group) => group.rows.map((row) => row.view?.code).filter((c): c is string => Boolean(c))),
    [visibleGroups]
  );

  return (
    <div className={cn("flex min-h-0 flex-1 flex-col gap-3", className)}>
      {/* 顶部域页签与快捷操作栏 */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div role="tablist" aria-label="权限域筛选" className="flex flex-wrap items-center gap-1">
          {tabItems.map((tab) => {
            const active = tab.value === domainTab;
            return (
              <button
                key={tab.value}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setDomainTab(tab.value)}
                className={cn(
                  "inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-[10px] border px-2.5 text-xs font-semibold transition-all duration-150 whitespace-nowrap",
                  active
                    ? "border-[#f5b48d] bg-primary/10 text-primary shadow-[inset_0_1px_0_rgba(255,255,255,0.8),0_2px_6px_rgba(234,88,12,0.14)]"
                    : "border-transparent text-muted-foreground hover:bg-muted hover:text-foreground"
                )}
              >
                <span>{tab.label}</span>
                <span
                  className={cn(
                    "inline-grid h-5 min-w-[20px] place-items-center rounded-full px-1.5 text-xs font-medium tabular-nums",
                    active ? "bg-white/80 text-primary" : "bg-muted text-muted-foreground"
                  )}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-1.5">
          {highlightLabel ? (
            <span className="inline-flex h-8 items-center gap-1.5 rounded-[8px] border border-primary/35 bg-primary/5 px-2.5 text-xs font-medium text-primary">
              <span className="h-3 w-3 rounded-[3px] border border-primary/60 bg-white" aria-hidden />
              {highlightLabel}
            </span>
          ) : null}
          <button
            type="button"
            aria-pressed={onlySelected}
            onClick={() => setOnlySelected((prev) => !prev)}
            className={cn(
              "inline-flex h-8 items-center gap-1.5 rounded-[8px] border px-2.5 text-xs font-medium transition-colors whitespace-nowrap",
              onlySelected
                ? "border-primary/50 bg-primary/10 text-primary"
                : "border-border bg-white text-muted-foreground hover:text-foreground"
            )}
          >
            <Shield className="h-3.5 w-3.5" />
            仅看已授权
          </button>
          {!readOnly && activeScopeCodes.length > 0 && (
            <>
              <SkeuButton
                type="button"
                variant="outline"
                size="sm"
                onClick={() => applyBatch(activeScopeViewCodes, "replace_add")}
              >
                一键只读
              </SkeuButton>
              <SkeuButton
                type="button"
                variant="outline"
                size="sm"
                onClick={() => applyBatch(activeScopeCodes, "replace_add")}
              >
                全选
              </SkeuButton>
              <SkeuButton
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => applyBatch(activeScopeCodes, "remove")}
              >
                清空
              </SkeuButton>
            </>
          )}
        </div>
      </div>

      {/* 模块 × 动作矩阵表 */}
      <div
        className={cn(
          "min-h-0 flex-1 overflow-auto rounded-[12px] border border-skeu-border bg-white skeu-scroll",
          compact ? "max-h-[420px]" : ""
        )}
      >
        {visibleGroups.length === 0 ? (
          <div className="flex h-40 items-center justify-center text-sm text-muted-foreground">
            {onlySelected ? "当前筛选下暂无已授权权限" : "暂无可配置的权限项"}
          </div>
        ) : (
          <table className="w-full min-w-[680px] border-collapse text-sm">
            <thead className="sticky top-0 z-10 border-b border-skeu-border bg-[#f6f3ee] text-xs font-semibold text-muted-foreground">
              <tr>
                <th className="w-[170px] px-4 py-2.5 text-left">业务模块</th>
                <th className="w-[68px] px-2 py-2.5 text-center">查看</th>
                <th className="w-[68px] px-2 py-2.5 text-center">新增</th>
                <th className="w-[68px] px-2 py-2.5 text-center">编辑</th>
                <th className="w-[68px] px-2 py-2.5 text-center">删除</th>
                <th className="px-3 py-2.5 text-left">专项操作</th>
                <th className="w-[72px] px-3 py-2.5 text-center">本行</th>
              </tr>
            </thead>
            <tbody>
              {visibleGroups.map(({ domain, rows }) => {
                const groupCodes = rows.flatMap((r) => r.allCodes);
                const groupSelected = groupCodes.filter((c) => selectedSet.has(c)).length;
                return (
                  <DomainGroupRows
                    key={domain.key}
                    domainLabel={domain.label}
                    rows={rows}
                    selectedSet={selectedSet}
                    groupSelected={groupSelected}
                    groupTotal={groupCodes.length}
                    readOnly={readOnly}
                    highlightCodes={highlightCodes}
                    onToggleCode={toggleCode}
                    onToggleRow={(codes) => applyBatch(codes, "add")}
                    onToggleGroup={(codes, mode) => applyBatch(codes, mode)}
                  />
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

function DomainGroupRows({
  domainLabel,
  rows,
  selectedSet,
  groupSelected,
  groupTotal,
  readOnly,
  highlightCodes,
  onToggleCode,
  onToggleRow,
  onToggleGroup,
}: {
  domainLabel: string;
  rows: ModuleMatrixRow[];
  selectedSet: Set<string>;
  groupSelected: number;
  groupTotal: number;
  readOnly: boolean;
  highlightCodes?: Set<string>;
  onToggleCode: (code: string) => void;
  onToggleRow: (codes: string[]) => void;
  onToggleGroup: (codes: string[], mode: "replace_add" | "remove") => void;
}) {
  const groupCodes = rows.flatMap((r) => r.allCodes);
  const allChecked = groupSelected === groupTotal && groupTotal > 0;
  return (
    <>
      <tr className="border-y border-border/70 bg-[#faf7f2]">
        <td colSpan={7} className="px-4 py-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold tracking-wide text-foreground">{domainLabel}</span>
              <span className="rounded-full bg-muted px-2 py-0.5 text-xs tabular-nums text-muted-foreground">
                {groupSelected} / {groupTotal}
              </span>
            </div>
            {!readOnly && (
              <button
                type="button"
                onClick={() => onToggleGroup(groupCodes, allChecked ? "remove" : "replace_add")}
                className="text-xs font-medium text-primary hover:underline"
              >
                {allChecked ? "清空本组" : "全选本组"}
              </button>
            )}
          </div>
        </td>
      </tr>
      {rows.map((row) => {
        const rowSelected = row.allCodes.filter((c) => selectedSet.has(c)).length;
        const rowAll = rowSelected === row.allCodes.length;
        const rowPartial = rowSelected > 0 && !rowAll;
        const renderCell = (item: PermissionItem | null) => {
          if (!item) return <span className="text-muted-foreground/35">—</span>;
          return (
            <MatrixCheck
              checked={selectedSet.has(item.code)}
              disabled={readOnly}
              title={item.description || item.action}
              highlight={highlightCodes?.has(item.code)}
              onToggle={() => onToggleCode(item.code)}
            />
          );
        };
        return (
          <tr
            key={row.module}
            className="border-b border-border/60 transition-colors hover:bg-[#fcfaf6]"
          >
            <td className="px-4 py-2.5 font-medium text-foreground whitespace-nowrap">
              {row.module}
            </td>
            <td className="px-2 py-2.5 text-center">{renderCell(row.view)}</td>
            <td className="px-2 py-2.5 text-center">{renderCell(row.create)}</td>
            <td className="px-2 py-2.5 text-center">{renderCell(row.update)}</td>
            <td className="px-2 py-2.5 text-center">{renderCell(row.delete)}</td>
            <td className="px-3 py-2.5">
              {row.extras.length === 0 ? (
                <span className="text-xs text-muted-foreground/40">—</span>
              ) : (
                <div className="flex flex-wrap items-center gap-1.5">
                  {row.extras.map((extra) => (
                    <MatrixCheck
                      key={extra.code}
                      checked={selectedSet.has(extra.code)}
                      disabled={readOnly}
                      label={extra.action}
                      title={extra.description || extra.action}
                      highlight={highlightCodes?.has(extra.code)}
                      onToggle={() => onToggleCode(extra.code)}
                    />
                  ))}
                </div>
              )}
            </td>
            <td className="px-3 py-2.5 text-center">
              {readOnly ? (
                <span className="text-xs tabular-nums text-muted-foreground">
                  {rowSelected}/{row.allCodes.length}
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => onToggleRow(row.allCodes)}
                  title={rowAll ? "取消本行全部权限" : "勾选本行全部权限"}
                  className={cn(
                    "inline-flex h-7 items-center gap-1 rounded-[6px] border px-2 text-xs font-medium tabular-nums transition-colors",
                    rowAll
                      ? "border-primary/40 bg-primary/10 text-primary hover:bg-primary/15"
                      : rowPartial
                        ? "border-border bg-[#faf7f2] text-foreground hover:border-primary/40"
                        : "border-transparent text-muted-foreground hover:border-border hover:bg-muted/50"
                  )}
                >
                  {rowPartial ? <Minus className="h-3 w-3" /> : null}
                  {rowSelected}/{row.allCodes.length}
                </button>
              )}
            </td>
          </tr>
        );
      })}
    </>
  );
}
