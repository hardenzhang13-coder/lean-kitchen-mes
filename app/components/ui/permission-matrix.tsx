"use client";

import { useMemo, useState } from "react";
import { Check, Lock, Minus, ShieldCheck } from "lucide-react";
import { cn } from "@/lib/shared/utils";
import { SectionTabs } from "@/app/components/ui/section-tabs";
import { EmptyState } from "@/app/components/ui/empty-state";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export type PermissionItem = {
  code: string;
  module: string;
  action: string;
  description: string | null;
};

export type PermissionDomainKey = "all" | "operations" | "master" | "dictionary" | "governance";

/** 权限域分组：页签顺序 = 展示顺序；modules 内顺序 = 域内行顺序 */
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

/** 锁定角色摘要卡用：各权限域的权限条目数 */
export function countPermissionsByDomain(
  permissions: PermissionItem[]
): Array<{ key: Exclude<PermissionDomainKey, "all">; label: string; count: number }> {
  const rows = buildRows(permissions);
  return DOMAIN_META.map((domain) => ({
    key: domain.key,
    label: domain.label,
    count: rows
      .filter((row) => row.domain === domain.key)
      .reduce((sum, row) => sum + row.allCodes.length, 0),
  })).filter((entry) => entry.count > 0);
}

function MatrixCheck({
  checked,
  disabled,
  label,
  ariaLabel,
  title,
  highlight,
  onToggle,
}: {
  checked: boolean;
  disabled?: boolean;
  /** 渲染在控件内的文字（专项操作等）；方格勾选不传 */
  label?: string;
  /** 无障碍名称，如「菜品排程·查看」；缺省回落 label / title */
  ariaLabel?: string;
  title?: string;
  highlight?: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={ariaLabel ?? label ?? title ?? "权限项"}
      title={title}
      disabled={disabled}
      onClick={onToggle}
      className={cn(
        "inline-flex items-center justify-center gap-1.5 rounded-[8px] border text-xs font-medium transition-all duration-150 select-none",
        label ? "h-8 px-2.5 whitespace-nowrap" : "h-7 w-7",
        checked
          ? disabled
            ? "border-primary/30 bg-[var(--sk-primary-soft-solid)] text-[var(--sk-primary-ink)]"
            : "border-transparent text-white"
          : disabled
            ? "border-border/70 bg-muted/40 text-muted-foreground/50"
            : highlight
              ? "border-primary/40 bg-[var(--sk-primary-soft-solid)] text-[var(--sk-primary-ink)] hover:border-primary/70"
              : "border-skeu-border skeu-surface text-muted-foreground shadow-sk-inset hover:border-primary/50 hover:text-foreground",
        disabled ? "cursor-not-allowed" : "cursor-pointer active:translate-y-px"
      )}
      style={checked && !disabled ? { backgroundImage: "var(--sk-primary-surface)", boxShadow: "var(--sk-brand-shadow)" } : undefined}
    >
      <span
        className={cn(
          "flex size-4 shrink-0 items-center justify-center rounded-[4px]",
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

/**
 * 权限矩阵唯一入口：模块 × 动作勾选矩阵。
 *
 * - 域页签走 `SectionTabs`；批量操作收敛到组级（全选 / 清空本组）与行级（N/M 切换），不设页级批量按钮。
 * - 一致性联动：勾选写权限自动带上该模块「查看」；取消「查看」同步移除该模块写权限。
 *   与服务端 `findPermissionConsistencyIssues` 同规则（目录缺失查看项的模块不联动）。
 */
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
  const rowsByCode = useMemo(() => {
    const map = new Map<string, ModuleMatrixRow>();
    allRows.forEach((row) => row.allCodes.forEach((code) => map.set(code, row)));
    return map;
  }, [allRows]);

  const tabItems = useMemo(() => {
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

  /** 单格勾选：含查看一致性联动（目录中存在该模块查看项时生效） */
  const toggleCode = (code: string) => {
    if (readOnly) return;
    const row = rowsByCode.get(code);
    if (!row) return;
    const next = new Set(selectedCodes);
    if (next.has(code)) {
      next.delete(code);
      if (row.view && code === row.view.code) {
        row.allCodes.forEach((item) => next.delete(item));
      }
    } else {
      next.add(code);
      if (row.view && code !== row.view.code && !next.has(row.view.code)) {
        next.add(row.view.code);
      }
    }
    onChange([...next]);
  };

  const applyBatch = (codes: string[], mode: "add" | "remove") => {
    if (readOnly || codes.length === 0) return;
    const next = new Set(selectedCodes);
    if (mode === "remove") {
      codes.forEach((code) => next.delete(code));
    } else {
      codes.forEach((code) => next.add(code));
    }
    onChange([...next]);
  };

  return (
    <div className={cn("flex min-h-0 flex-1 flex-col", className)}>
      {/* 域页签 + 工具行 */}
      <SectionTabs
        className="px-2"
        ariaLabel="权限域筛选"
        tabs={tabItems}
        value={domainTab}
        onChange={(value) => setDomainTab(value)}
      />
      <div className="flex flex-wrap items-center justify-between gap-2 px-2 py-2.5">
        {highlightLabel ? (
          <span className="inline-flex h-8 items-center gap-1.5 rounded-[8px] border border-primary/35 bg-[var(--sk-primary-soft-solid)] px-2.5 text-xs font-medium text-[var(--sk-primary-ink)]">
            <span className="h-3 w-3 rounded-[3px] border border-primary/60 bg-white" aria-hidden />
            {highlightLabel}
          </span>
        ) : readOnly ? null : (
          <p className="text-xs text-muted-foreground">
            勾选写权限会自动带上「查看」；取消「查看」会同步移除该模块的写权限。
          </p>
        )}
        <button
          type="button"
          aria-pressed={onlySelected}
          onClick={() => setOnlySelected((prev) => !prev)}
          className={cn(
            "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-[8px] border px-2.5 text-xs font-medium transition-colors whitespace-nowrap",
            onlySelected
              ? "border-primary/50 bg-[var(--sk-primary-soft-solid)] text-[var(--sk-primary-ink)]"
              : "border-skeu-border skeu-surface text-muted-foreground hover:text-foreground"
          )}
        >
          <ShieldCheck className="h-3.5 w-3.5" />
          仅看已授权
        </button>
      </div>

      {/* 模块 × 动作矩阵表 */}
      <div
        className={cn(
          "min-h-0 flex-1 overflow-auto skeu-scroll [&_[data-slot=table-container]]:overflow-visible",
          compact ? "max-h-[420px]" : ""
        )}
      >
        {visibleGroups.length === 0 ? (
          <EmptyState
            className="py-12"
            title={onlySelected ? "当前筛选下暂无已授权权限" : "暂无可配置的权限项"}
          />
        ) : (
          <Table className="w-full min-w-[680px]">
            <TableHeader className="sticky top-0 z-20 bg-background">
              <TableRow>
                <TableHead className="w-[170px] px-4 py-2.5 text-left">业务模块</TableHead>
                <TableHead className="w-[68px] px-2 py-2.5 text-center">查看</TableHead>
                <TableHead className="w-[68px] px-2 py-2.5 text-center">新增</TableHead>
                <TableHead className="w-[68px] px-2 py-2.5 text-center">编辑</TableHead>
                <TableHead className="w-[68px] px-2 py-2.5 text-center">删除</TableHead>
                <TableHead className="px-3 py-2.5 text-left">专项操作</TableHead>
                <TableHead className="w-[72px] px-3 py-2.5 text-center">本行</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {visibleGroups.map(({ domain, rows }) => {
                const groupCodes = rows.flatMap((r) => r.allCodes);
                const groupSelected = groupCodes.filter((c) => selectedSet.has(c)).length;
                const allChecked = groupSelected === groupCodes.length && groupCodes.length > 0;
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
                    onToggleGroup={(codes) => applyBatch(codes, allChecked ? "remove" : "add")}
                  />
                );
              })}
            </TableBody>
          </Table>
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
  onToggleGroup: (codes: string[]) => void;
}) {
  const groupCodes = rows.flatMap((r) => r.allCodes);
  const allChecked = groupSelected === groupTotal && groupTotal > 0;
  return (
    <>
      <TableRow className="bg-muted/40 hover:bg-muted/40">
        <TableCell colSpan={7} className="px-4 py-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold tracking-wide text-foreground">{domainLabel}</span>
              <span className="rounded-full bg-white px-2 py-0.5 text-xs tabular-nums text-muted-foreground">
                {groupSelected} / {groupTotal}
              </span>
            </div>
            {!readOnly && (
              <button
                type="button"
                onClick={() => onToggleGroup(groupCodes)}
                className="text-xs font-medium text-primary hover:underline"
              >
                {allChecked ? "清空本组" : "全选本组"}
              </button>
            )}
          </div>
        </TableCell>
      </TableRow>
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
              ariaLabel={`${item.module}·${item.action}`}
              highlight={highlightCodes?.has(item.code)}
              onToggle={() => onToggleCode(item.code)}
            />
          );
        };
        return (
          <TableRow key={row.module} className="transition-colors hover:bg-muted/20">
            <TableCell className="px-4 py-2.5 font-medium whitespace-nowrap text-foreground">
              {row.module}
            </TableCell>
            <TableCell className="px-2 py-2.5 text-center">{renderCell(row.view)}</TableCell>
            <TableCell className="px-2 py-2.5 text-center">{renderCell(row.create)}</TableCell>
            <TableCell className="px-2 py-2.5 text-center">{renderCell(row.update)}</TableCell>
            <TableCell className="px-2 py-2.5 text-center">{renderCell(row.delete)}</TableCell>
            <TableCell className="px-3 py-2.5">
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
                      ariaLabel={`${extra.module}·${extra.action}`}
                      title={extra.description || extra.action}
                      highlight={highlightCodes?.has(extra.code)}
                      onToggle={() => onToggleCode(extra.code)}
                    />
                  ))}
                </div>
              )}
            </TableCell>
            <TableCell className="px-3 py-2.5 text-center">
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
                      ? "border-primary/40 bg-[var(--sk-primary-soft-solid)] text-[var(--sk-primary-ink)] hover:bg-[var(--sk-primary-soft)]"
                      : rowPartial
                        ? "border-skeu-border skeu-surface text-foreground hover:border-primary/40"
                        : "border-transparent text-muted-foreground hover:border-skeu-border hover:bg-muted/50"
                  )}
                >
                  {rowPartial ? <Minus className="h-3 w-3" /> : null}
                  {rowSelected}/{row.allCodes.length}
                </button>
              )}
            </TableCell>
          </TableRow>
        );
      })}
    </>
  );
}
