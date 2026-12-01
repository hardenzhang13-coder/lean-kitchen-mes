"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  ChevronUp,
  CirclePlus,
  LockKeyhole,
  Pencil,
  Plus,
  Power,
  PowerOff,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";

import { Input } from "@/app/components/ui/form-controls";
import { FormField } from "@/app/components/ui/form-field";
import { SkeuButton } from "@/app/components/ui/skeu-button";
import {
  SkeuActionButton,
  SkeuIconAction,
} from "@/app/components/ui/skeu-row-action";
import { SkeuDotSelect, type SkeuDotOption } from "@/app/components/ui/skeu-dot-select";
import { SelectField } from "@/app/components/ui/select-field";
import { ListToolbar } from "@/app/components/ui/list-toolbar";
import { DataTable } from "@/app/components/ui/data-table";
import { CodeText } from "@/app/components/ui/code-text";
import { StatusBadge } from "@/app/components/ui/status-badge";
import { SeasoningTypeTag } from "@/app/components/ui/seasoning-type-tag";
import {
  DeleteConfirmDialog,
  type DeleteErrorInfo,
} from "@/app/components/ui/delete-confirm-dialog";
import {
  RecordDialog,
  RecordView,
  SimpleForm,
  isRecordDirty,
} from "@/app/components/ui/record-dialog";
import { DEFAULT_PAGE_SIZE, formatPageSummary, usePagination } from "@/lib/client/use-pagination";
import {
  getIngredientTypeDomainOption,
  type IngredientTypeDomain,
  type IngredientTypeL1Like,
  type IngredientTypeL2Like,
} from "@/lib/shared/ingredient-type";

type RecordLevel = "l1" | "l2";
type DisplayRow =
  | { kind: "l1"; l1: IngredientTypeL1Like; l1Idx: number }
  | {
      kind: "l2";
      l1: IngredientTypeL1Like;
      l1Idx: number;
      l2: IngredientTypeL2Like;
      l2Idx: number;
    };

const statusFilters: SkeuDotOption[] = [
  { value: "all", label: "全部", tone: "all" },
  { value: "active", label: "启用中", tone: "success" },
  { value: "inactive", label: "已停用", tone: "warning" },
];

const emptyForm = { name: "", description: "", parentId: "" };

/** 调味品/香料两级分类树；类型即业务分类，所有页签与表单共同使用本字典。 */
export function TypeDictPanel({ domain }: { domain: IngredientTypeDomain }) {
  const domainOption = getIngredientTypeDomainOption(domain);
  const fieldLabel = domainOption?.label ?? "分类";
  const [rows, setRows] = useState<IngredientTypeL1Like[]>([]);
  const [reloadKey, setReloadKey] = useState(0);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [expandedL1Id, setExpandedL1Id] = useState<number | null>(null);
  const [sorting, setSorting] = useState(false);

  const [recordOpen, setRecordOpen] = useState(false);
  const [recordMode, setRecordMode] = useState<"view" | "create" | "edit">("view");
  const [recordLevel, setRecordLevel] = useState<RecordLevel>("l1");
  const [selected, setSelected] = useState<
    | { level: "l1"; row: IngredientTypeL1Like }
    | { level: "l2"; row: IngredientTypeL2Like; parent: IngredientTypeL1Like }
    | null
  >(null);
  const [form, setForm] = useState(emptyForm);
  const [baselineForm, setBaselineForm] = useState(emptyForm);
  const [submitting, setSubmitting] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<
    { level: RecordLevel; id: number; name: string } | null
  >(null);
  const [deleteError, setDeleteError] = useState<DeleteErrorInfo | null>(null);

  const refresh = () => setReloadKey((value) => value + 1);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      setLoading(true);
      try {
        const res = await fetch(
          `/api/ingredient-types?domain=${domain}&includeInactive=1&page=1&pageSize=100`,
          { cache: "no-store" }
        );
        const json: unknown = await res.json();
        if (!res.ok) throw new Error("load failed");
        const data =
          typeof json === "object" &&
          json !== null &&
          "data" in json &&
          Array.isArray((json as { data?: unknown }).data)
            ? (json as { data: IngredientTypeL1Like[] }).data
            : [];
        if (alive) setRows(data);
      } catch {
        if (alive) toast.error("获取分类失败");
      } finally {
        if (alive) setLoading(false);
      }
    };
    void load();
    return () => {
      alive = false;
    };
  }, [domain, reloadKey]);

  const filtered = useMemo(() => {
    const keyword = search.trim().toLowerCase();
    const statusOk = (active: boolean) =>
      statusFilter === "all" || (statusFilter === "active" ? active : !active);
    const textOk = (value: string) =>
      !keyword || value.toLowerCase().includes(keyword);

    return rows
      .map((l1) => {
        const children = (l1.children ?? []).filter(
          (l2) =>
            statusOk(l2.isActive) &&
            (textOk(l1.name) ||
              textOk(l1.code) ||
              textOk(l2.name) ||
              textOk(l2.code) ||
              textOk(l2.description ?? ""))
        );
        const parentMatches =
          statusOk(l1.isActive) &&
          (textOk(l1.name) ||
            textOk(l1.code) ||
            textOk(l1.description ?? ""));
        if (!parentMatches && children.length === 0) return null;
        return { ...l1, children };
      })
      .filter((row): row is IngredientTypeL1Like => row !== null);
  }, [rows, search, statusFilter]);

  const {
    currentPage,
    setCurrentPage,
    pageItems,
    totalPages,
    totalItems,
    pageSize,
    setPageSize,
  } = usePagination(filtered, DEFAULT_PAGE_SIZE);

  const displayRows = useMemo(() => {
    const result: DisplayRow[] = [];
    pageItems.forEach((l1, l1Idx) => {
      result.push({ kind: "l1", l1, l1Idx });
      if (expandedL1Id === l1.id) {
        l1.children.forEach((l2, l2Idx) => {
          result.push({ kind: "l2", l1, l1Idx, l2, l2Idx });
        });
      }
    });
    return result;
  }, [pageItems, expandedL1Id]);

  const l1Options = useMemo(
    () => rows.map((row) => ({ value: String(row.id), label: row.name })),
    [rows]
  );

  const closeRecord = () => {
    setRecordOpen(false);
    setRecordMode("view");
    setSelected(null);
    setForm(emptyForm);
    setBaselineForm(emptyForm);
  };

  const openCreateL1 = () => {
    setRecordLevel("l1");
    setRecordMode("create");
    setSelected(null);
    setForm(emptyForm);
    setBaselineForm(emptyForm);
    setRecordOpen(true);
  };

  const openCreateL2 = (parent: IngredientTypeL1Like) => {
    const next = { ...emptyForm, parentId: String(parent.id) };
    setRecordLevel("l2");
    setRecordMode("create");
    setSelected(null);
    setForm(next);
    setBaselineForm(next);
    setRecordOpen(true);
  };

  const openEditL1 = (row: IngredientTypeL1Like) => {
    const next = {
      name: row.name,
      description: row.description ?? "",
      parentId: "",
    };
    setRecordLevel("l1");
    setRecordMode("edit");
    setSelected({ level: "l1", row });
    setForm(next);
    setBaselineForm(next);
    setRecordOpen(true);
  };

  const openEditL2 = (
    parent: IngredientTypeL1Like,
    row: IngredientTypeL2Like
  ) => {
    const next = {
      name: row.name,
      description: row.description ?? "",
      parentId: String(row.parentId),
    };
    setRecordLevel("l2");
    setRecordMode("edit");
    setSelected({ level: "l2", row, parent });
    setForm(next);
    setBaselineForm(next);
    setRecordOpen(true);
  };

  const handleSubmit = async () => {
    if (!form.name.trim()) {
      toast.error("分类名称不能为空");
      return;
    }
    if (recordLevel === "l2" && !form.parentId) {
      toast.error("请选择所属一级分类");
      return;
    }
    setSubmitting(true);
    try {
      const payload = {
        name: form.name.trim(),
        description: form.description || null,
        ...(recordLevel === "l2" ? { parentId: Number(form.parentId) } : {}),
      };
      const res =
        recordMode === "edit" && selected
          ? await fetch(`/api/ingredient-types/${selected.row.id}`, {
              method: "PUT",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(payload),
            })
          : await fetch("/api/ingredient-types", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                ...payload,
                ...(recordLevel === "l1" ? { domain } : {}),
              }),
            });
      const json: unknown = await res.json();
      if (!res.ok) {
        const message =
          typeof json === "object" && json !== null && "error" in json
            ? String((json as { error?: unknown }).error ?? "操作失败")
            : "操作失败";
        toast.error(message);
        return;
      }
      toast.success(recordMode === "edit" ? "更新成功" : "创建成功");
      closeRecord();
      refresh();
    } catch {
      toast.error("操作失败");
    } finally {
      setSubmitting(false);
    }
  };

  const toggleActive = async (id: number, active: boolean) => {
    try {
      const res = await fetch(`/api/ingredient-types/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !active }),
      });
      const json: unknown = await res.json();
      if (!res.ok) {
        const message =
          typeof json === "object" && json !== null && "error" in json
            ? String((json as { error?: unknown }).error ?? "操作失败")
            : "操作失败";
        toast.error(message);
        return;
      }
      toast.success(active ? "已停用" : "已启用");
      refresh();
    } catch {
      toast.error("操作失败");
    }
  };

  const reorder = async (
    parentId: number | null,
    ids: number[]
  ) => {
    setSorting(true);
    try {
      const res = await fetch("/api/ingredient-types/reorder", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ domain, parentId, ids }),
      });
      const json: unknown = await res.json();
      if (!res.ok) {
        const message =
          typeof json === "object" && json !== null && "error" in json
            ? String((json as { error?: unknown }).error ?? "调整顺序失败")
            : "调整顺序失败";
        toast.error(message);
        return;
      }
      toast.success("顺序已调整");
      refresh();
    } catch {
      toast.error("调整顺序失败");
    } finally {
      setSorting(false);
    }
  };

  const move = (
    rowsToMove: Array<{ id: number }>,
    index: number,
    direction: -1 | 1,
    parentId: number | null
  ) => {
    const target = index + direction;
    if (index < 0 || target < 0 || target >= rowsToMove.length) return;
    const ids = rowsToMove.map((row) => row.id);
    [ids[index], ids[target]] = [ids[target], ids[index]];
    void reorder(parentId, ids);
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      const res = await fetch(`/api/ingredient-types/${deleteTarget.id}`, {
        method: "DELETE",
      });
      const json: unknown = await res.json();
      if (!res.ok) {
        const message =
          typeof json === "object" && json !== null && "error" in json
            ? String((json as { error?: unknown }).error ?? "删除失败")
            : "删除失败";
        setDeleteError({ message });
        return;
      }
      toast.success("删除成功");
      setDeleteTarget(null);
      refresh();
    } catch {
      setDeleteError({ message: "删除失败，请稍后重试" });
    }
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="skeu-panel-toolbar shrink-0 px-5 py-4">
        <ListToolbar
          searchValue={search}
          onSearchChange={(value) => {
            setSearch(value);
            setCurrentPage(1);
          }}
          searchPlaceholder={`搜索${fieldLabel}...`}
          onReset={() => {
            setSearch("");
            setStatusFilter("all");
            setCurrentPage(1);
          }}
          hasFilters={statusFilter !== "all"}
          trailing={
            <SkeuButton onClick={openCreateL1}>
              <Plus className="h-4 w-4" strokeWidth={2.4} />
              新增一级分类
            </SkeuButton>
          }
        >
          <SkeuDotSelect
            value={statusFilter}
            onChange={(value) => {
              setStatusFilter(value);
              setCurrentPage(1);
            }}
            options={statusFilters}
          />
        </ListToolbar>
      </div>

      <div className="flex min-h-0 flex-1 flex-col">
        <DataTable<DisplayRow>
          data={displayRows}
          loading={loading}
          fillHeight
          variant="skeu"
          actionsWidth="w-[390px]"
          tableClassName="min-w-max"
          getRowLevel={(row) => row.kind}
          onRowClick={(row) => {
            if (row.kind === "l1") {
              setExpandedL1Id((current) =>
                current === row.l1.id ? null : row.l1.id
              );
            }
          }}
          columns={[
            {
              header: "序号",
              className: "w-[72px]",
              cell: (row) => {
                const rootNo = (currentPage - 1) * pageSize + row.l1Idx + 1;
                return (
                  <span className="text-muted-foreground">
                    {row.kind === "l1"
                      ? rootNo
                      : `${rootNo}.${row.l2Idx + 1}`}
                  </span>
                );
              },
            },
            {
              header: "编号",
              className: "w-[170px]",
              cell: (row) => {
                if (row.kind === "l1") {
                  return (
                    <span className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        aria-label={
                          expandedL1Id === row.l1.id
                            ? `收起 ${row.l1.name}`
                            : `展开 ${row.l1.name}`
                        }
                        onClick={(event) => {
                          event.stopPropagation();
                          setExpandedL1Id((current) =>
                            current === row.l1.id ? null : row.l1.id
                          );
                        }}
                        className="grid size-[26px] shrink-0 place-items-center rounded-[7px] text-muted-foreground transition-colors hover:bg-muted"
                      >
                        {expandedL1Id === row.l1.id ? (
                          <ChevronDown className="h-4 w-4" />
                        ) : (
                          <ChevronRight className="h-4 w-4" />
                        )}
                      </button>
                      <CodeText>{row.l1.code}</CodeText>
                    </span>
                  );
                }
                return (
                  <span className="inline-flex items-center gap-1">
                    <span className="inline-block w-[26px] shrink-0" />
                    <CodeText>{row.l2.code}</CodeText>
                  </span>
                );
              },
            },
            {
              header: "名称",
              className: "w-[220px]",
              cell: (row) => {
                if (row.kind === "l1") {
                  return (
                    <span className="font-semibold text-primary">
                      {row.l1.name}
                    </span>
                  );
                }
                return (
                  <span className="inline-flex items-center gap-2 pl-7">
                    <SeasoningTypeTag type={row.l2.name} />
                    {row.l2.isSystem ? (
                      <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                        <LockKeyhole className="h-3.5 w-3.5" />
                        系统保留
                      </span>
                    ) : null}
                  </span>
                );
              },
            },
            {
              header: "说明",
              cell: (row) => {
                const description =
                  row.kind === "l1" ? row.l1.description : row.l2.description;
                return (
                  <span
                    className={`block max-w-[420px] truncate whitespace-nowrap ${
                      description
                        ? "text-muted-foreground"
                        : "select-none text-muted-foreground/40"
                    }`}
                    title={description || ""}
                  >
                    {description || "–"}
                  </span>
                );
              },
            },
            {
              header: "状态",
              className: "w-[110px]",
              cell: (row) => {
                const active =
                  row.kind === "l1" ? row.l1.isActive : row.l2.isActive;
                return (
                  <StatusBadge
                    status={active ? "启用中" : "已停用"}
                    variant={active ? "success" : "neutral"}
                  />
                );
              },
            },
          ]}
          pagination={{
            currentPage,
            totalPages,
            totalItems,
            pageSize,
            onPageChange: setCurrentPage,
            totalLabel: formatPageSummary(totalItems),
            showPageSize: true,
            onPageSizeChange: (size) => {
              setPageSize(size);
              setCurrentPage(1);
            },
          }}
          emptyState={{ title: `暂无${fieldLabel}` }}
          rowActions={(row) => {
            if (row.kind === "l1") {
              const index = rows.findIndex((item) => item.id === row.l1.id);
              return (
                <>
                  <SkeuIconAction
                    label={`上移 ${row.l1.name}`}
                    tip="上移"
                    disabled={sorting || index <= 0}
                    icon={<ChevronUp className="h-4 w-4" />}
                    onClick={(event) => {
                      event.stopPropagation();
                      move(rows, index, -1, null);
                    }}
                  />
                  <SkeuIconAction
                    label={`下移 ${row.l1.name}`}
                    tip="下移"
                    disabled={sorting || index < 0 || index >= rows.length - 1}
                    icon={<ChevronDown className="h-4 w-4" />}
                    onClick={(event) => {
                      event.stopPropagation();
                      move(rows, index, 1, null);
                    }}
                  />
                  <SkeuActionButton
                    label="删除"
                    tone="danger"
                    icon={<Trash2 className="h-3.5 w-3.5" />}
                    onClick={(event) => {
                      event.stopPropagation();
                      setDeleteTarget({
                        level: "l1",
                        id: row.l1.id,
                        name: row.l1.name,
                      });
                      setDeleteError(null);
                    }}
                  />
                  <SkeuActionButton
                    label={row.l1.isActive ? "停用" : "启用"}
                    tone={row.l1.isActive ? "warn" : "ok"}
                    icon={
                      row.l1.isActive ? (
                        <PowerOff className="h-3.5 w-3.5" />
                      ) : (
                        <Power className="h-3.5 w-3.5" />
                      )
                    }
                    onClick={(event) => {
                      event.stopPropagation();
                      void toggleActive(row.l1.id, row.l1.isActive);
                    }}
                  />
                  <SkeuActionButton
                    label="编辑"
                    icon={<Pencil className="h-3.5 w-3.5" />}
                    onClick={(event) => {
                      event.stopPropagation();
                      openEditL1(row.l1);
                    }}
                  />
                  <SkeuActionButton
                    label="添加二级"
                    tone="fill"
                    icon={<CirclePlus className="h-3.5 w-3.5" />}
                    onClick={(event) => {
                      event.stopPropagation();
                      openCreateL2(row.l1);
                    }}
                  />
                </>
              );
            }

            if (row.l2.isSystem) {
              return (
                <span className="text-xs text-muted-foreground">
                  随一级分类保留
                </span>
              );
            }
            const siblings = (row.l1.children ?? []).filter((item) => !item.isSystem);
            const index = siblings.findIndex((item) => item.id === row.l2.id);
            return (
              <>
                <SkeuIconAction
                  label={`上移 ${row.l2.name}`}
                  tip="上移"
                  disabled={sorting || index <= 0}
                  icon={<ChevronUp className="h-4 w-4" />}
                  onClick={(event) => {
                    event.stopPropagation();
                    move(siblings, index, -1, row.l1.id);
                  }}
                />
                <SkeuIconAction
                  label={`下移 ${row.l2.name}`}
                  tip="下移"
                  disabled={sorting || index < 0 || index >= siblings.length - 1}
                  icon={<ChevronDown className="h-4 w-4" />}
                  onClick={(event) => {
                    event.stopPropagation();
                    move(siblings, index, 1, row.l1.id);
                  }}
                />
                <SkeuActionButton
                  label="删除"
                  tone="danger"
                  icon={<Trash2 className="h-3.5 w-3.5" />}
                  onClick={(event) => {
                    event.stopPropagation();
                    setDeleteTarget({
                      level: "l2",
                      id: row.l2.id,
                      name: row.l2.name,
                    });
                    setDeleteError(null);
                  }}
                />
                <SkeuActionButton
                  label={row.l2.isActive ? "停用" : "启用"}
                  tone={row.l2.isActive ? "warn" : "ok"}
                  icon={
                    row.l2.isActive ? (
                      <PowerOff className="h-3.5 w-3.5" />
                    ) : (
                      <Power className="h-3.5 w-3.5" />
                    )
                  }
                  onClick={(event) => {
                    event.stopPropagation();
                    void toggleActive(row.l2.id, row.l2.isActive);
                  }}
                />
                <SkeuActionButton
                  label="编辑"
                  icon={<Pencil className="h-3.5 w-3.5" />}
                  onClick={(event) => {
                    event.stopPropagation();
                    openEditL2(row.l1, row.l2);
                  }}
                />
              </>
            );
          }}
        />
      </div>

      <RecordDialog
        open={recordOpen}
        onOpenChange={(open) => {
          if (!open) closeRecord();
        }}
        mode={recordMode}
        title={
          recordMode === "create"
            ? `新增${recordLevel === "l1" ? "一级" : "二级"}分类`
            : recordMode === "edit"
              ? `编辑${recordLevel === "l1" ? "一级" : "二级"}分类`
              : selected?.row.name ?? fieldLabel
        }
        meta={
          recordMode === "view" && selected ? (
            <StatusBadge
              status={selected.row.isActive ? "启用中" : "已停用"}
              variant={selected.row.isActive ? "success" : "neutral"}
            />
          ) : undefined
        }
        onEdit={
          recordMode === "view" && selected
            ? () => {
                if (selected.level === "l1") openEditL1(selected.row);
                else openEditL2(selected.parent, selected.row);
              }
            : undefined
        }
        onCancel={closeRecord}
        onSubmit={handleSubmit}
        dirty={recordMode !== "view" && isRecordDirty(form, baselineForm)}
        submitting={submitting}
        entityLabel={`${recordLevel === "l1" ? "一级" : "二级"}分类`}
      >
        {recordMode === "view" && selected ? (
          <RecordView
            items={[
              { label: "编号", value: selected.row.code },
              { label: "名称", value: selected.row.name, emphasis: true },
              { label: "说明", value: selected.row.description || "–" },
              ...(selected.level === "l2"
                ? [
                    {
                      label: "所属一级",
                      value: selected.parent.name,
                    },
                  ]
                : []),
            ]}
          />
        ) : (
          <SimpleForm>
            <FormField
              id="code"
              label="编号"
              hint="由系统按分类域和层级自动生成，无需手工填写"
            >
              <Input
                value={
                  recordMode === "edit" && selected
                    ? selected.row.code
                    : "保存后自动生成"
                }
                readOnly
                disabled
                className="h-11 px-4 text-base"
              />
            </FormField>
            {recordLevel === "l2" ? (
              <FormField label="所属一级分类" required>
                <SelectField
                  value={form.parentId}
                  onChange={(value) => setForm({ ...form, parentId: value })}
                  options={l1Options}
                  placeholder="选择一级分类"
                />
              </FormField>
            ) : null}
            <FormField
              id="name"
              label="名称"
              required
              hint={
                recordLevel === "l1"
                  ? "原材料档案归属一级；二级分类在转化产物时选择"
                  : "同一级分类下名称不能重复"
              }
            >
              <Input
                value={form.name}
                onChange={(event) => setForm({ ...form, name: event.target.value })}
                placeholder={
                  domain === "spice"
                    ? recordLevel === "l1"
                      ? "如 东方香料"
                      : "如 芳香类"
                    : recordLevel === "l1"
                      ? "如 单品调料"
                      : "如 盐类"
                }
                className="h-11 px-4 text-base"
              />
            </FormField>
            <FormField id="description" label="说明">
              <Input
                value={form.description}
                onChange={(event) =>
                  setForm({ ...form, description: event.target.value })
                }
                className="h-11 px-4 text-base"
              />
            </FormField>
          </SimpleForm>
        )}
      </RecordDialog>

      <DeleteConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        message={
          <>
            确定要删除
            {deleteTarget?.level === "l1" ? "一级" : "二级"}分类「
            {deleteTarget?.name}」吗？
            {deleteTarget?.level === "l1"
              ? " 其下全部二级分类将一并删除，仅在整棵分类树无业务引用时允许。"
              : " 此操作不可撤销。"}
          </>
        }
        error={deleteError}
        onConfirm={handleDelete}
      />
    </div>
  );
}
