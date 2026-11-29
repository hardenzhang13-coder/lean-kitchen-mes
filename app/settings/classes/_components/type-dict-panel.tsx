"use client";

import { useEffect, useMemo, useState } from "react";
import { Pencil, Plus, Power, PowerOff, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { Input } from "@/app/components/ui/form-controls";
import { FormField } from "@/app/components/ui/form-field";
import { SkeuButton } from "@/app/components/ui/skeu-button";
import { SkeuActionButton } from "@/app/components/ui/skeu-row-action";
import { SkeuDotSelect, type SkeuDotOption } from "@/app/components/ui/skeu-dot-select";
import { ListToolbar } from "@/app/components/ui/list-toolbar";
import { DataTable } from "@/app/components/ui/data-table";
import { StatusBadge } from "@/app/components/ui/status-badge";
import { SeasoningTypeTag } from "@/app/components/ui/seasoning-type-tag";
import { DeleteConfirmDialog, type DeleteErrorInfo } from "@/app/components/ui/delete-confirm-dialog";
import {
  RecordDialog,
  RecordView,
  SimpleForm,
  isRecordDirty,
} from "@/app/components/ui/record-dialog";
import {
  getIngredientTypeDomainOption,
  type IngredientTypeDomain,
} from "@/lib/shared/ingredient-type";

type TypeRow = {
  id: number;
  domain: string;
  name: string;
  description: string | null;
  isActive: boolean;
  sortOrder: number;
};

const statusFilters: SkeuDotOption[] = [
  { value: "all", label: "全部", tone: "all" },
  { value: "active", label: "启用中", tone: "success" },
  { value: "inactive", label: "已停用", tone: "warning" },
];

const emptyForm = { name: "", description: "" };

/** 原材料类型字典面板（调味品分类 / 香料分类共用，「类型就是分类」） */
export function TypeDictPanel({ domain }: { domain: IngredientTypeDomain }) {
  const domainOption = getIngredientTypeDomainOption(domain);
  const fieldLabel = domainOption?.fieldLabel ?? "类型";

  const [rows, setRows] = useState<TypeRow[]>([]);
  const [reloadKey, setReloadKey] = useState(0);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  const [recordOpen, setRecordOpen] = useState(false);
  const [recordMode, setRecordMode] = useState<"view" | "create" | "edit">("view");
  const [selected, setSelected] = useState<TypeRow | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [baselineForm, setBaselineForm] = useState(emptyForm);
  const [submitting, setSubmitting] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<TypeRow | null>(null);
  const [deleteError, setDeleteError] = useState<DeleteErrorInfo | null>(null);

  const refresh = () => setReloadKey((k) => k + 1);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      setLoading(true);
      try {
        const res = await fetch(
          `/api/ingredient-types?domain=${domain}&includeInactive=1&page=1&pageSize=100`
        );
        const json = await res.json();
        if (alive) setRows(json.data ?? []);
      } catch {
        if (alive) toast.error("获取数据失败");
      } finally {
        if (alive) setLoading(false);
      }
    };
    load();
    return () => {
      alive = false;
    };
  }, [domain, reloadKey]);

  const filtered = useMemo(() => {
    const s = search.trim().toLowerCase();
    return rows.filter((row) => {
      if (statusFilter === "active" && !row.isActive) return false;
      if (statusFilter === "inactive" && row.isActive) return false;
      if (!s) return true;
      return (
        row.name.toLowerCase().includes(s) ||
        (row.description ?? "").toLowerCase().includes(s)
      );
    });
  }, [rows, search, statusFilter]);

  const closeRecord = () => {
    setRecordOpen(false);
    setRecordMode("view");
    setSelected(null);
    setForm(emptyForm);
    setBaselineForm(emptyForm);
  };

  const openCreate = () => {
    setSelected(null);
    setRecordMode("create");
    setForm(emptyForm);
    setBaselineForm(emptyForm);
    setRecordOpen(true);
  };

  const openEdit = (row: TypeRow) => {
    const nextForm = { name: row.name, description: row.description || "" };
    setSelected(row);
    setRecordMode("edit");
    setForm(nextForm);
    setBaselineForm(nextForm);
    setRecordOpen(true);
  };

  const handleSubmit = async () => {
    if (!form.name.trim()) {
      toast.error("类型名称不能为空");
      return;
    }
    setSubmitting(true);
    try {
      const payload = { name: form.name.trim(), description: form.description || null };
      const res = selected
        ? await fetch(`/api/ingredient-types/${selected.id}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          })
        : await fetch("/api/ingredient-types", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ ...payload, domain }),
          });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "操作失败");
        return;
      }
      toast.success(selected ? "更新成功" : "创建成功");
      closeRecord();
      refresh();
    } catch {
      toast.error("操作失败");
    } finally {
      setSubmitting(false);
    }
  };

  const toggleActive = async (row: TypeRow) => {
    try {
      const res = await fetch(`/api/ingredient-types/${row.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !row.isActive }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "操作失败");
        return;
      }
      if (row.isActive) {
        toast.warning(`已停用「${row.name}」`);
      } else {
        toast.success(`已启用「${row.name}」`);
      }
      refresh();
    } catch {
      toast.error("操作失败");
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      const res = await fetch(`/api/ingredient-types/${deleteTarget.id}`, { method: "DELETE" });
      const json = await res.json();
      if (!res.ok) {
        setDeleteError({ message: json.error || "删除失败" });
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
          onSearchChange={setSearch}
          searchPlaceholder={`搜索${fieldLabel}...`}
          onReset={() => {
            setSearch("");
            setStatusFilter("all");
          }}
          hasFilters={statusFilter !== "all"}
          trailing={
            <SkeuButton onClick={openCreate}>
              <Plus className="h-4 w-4" strokeWidth={2.4} />
              新增类型
            </SkeuButton>
          }
        >
          <SkeuDotSelect
            value={statusFilter}
            onChange={setStatusFilter}
            options={statusFilters}
          />
        </ListToolbar>
      </div>
      <div className="flex min-h-0 flex-1 flex-col">
        <DataTable<TypeRow>
          data={filtered}
          loading={loading}
          fillHeight
          variant="skeu"
          columns={[
            {
              header: "名称",
              className: "w-[200px]",
              cell: (row) => <SeasoningTypeTag type={row.name} />,
            },
            {
              header: "说明",
              cell: (row) => (
                <span
                  className={`block max-w-[360px] truncate whitespace-nowrap ${
                    row.description
                      ? "text-muted-foreground"
                      : "select-none text-muted-foreground/40"
                  }`}
                  title={row.description || ""}
                >
                  {row.description || "–"}
                </span>
              ),
            },
            {
              header: "状态",
              className: "w-[110px]",
              cell: (row) => (
                <StatusBadge
                  status={row.isActive ? "启用中" : "已停用"}
                  variant={row.isActive ? "success" : "neutral"}
                />
              ),
            },
          ]}
          emptyState={{ title: `暂无${fieldLabel}` }}
          rowActions={(row) => (
            <>
              <SkeuActionButton
                label="删除"
                tone="danger"
                icon={<Trash2 className="h-3.5 w-3.5" />}
                onClick={(event) => {
                  event.stopPropagation();
                  setDeleteTarget(row);
                  setDeleteError(null);
                }}
              />
              <SkeuActionButton
                label={row.isActive ? "停用" : "启用"}
                tone={row.isActive ? "warn" : "ok"}
                icon={
                  row.isActive ? (
                    <PowerOff className="h-3.5 w-3.5" />
                  ) : (
                    <Power className="h-3.5 w-3.5" />
                  )
                }
                onClick={(event) => {
                  event.stopPropagation();
                  toggleActive(row);
                }}
              />
              <SkeuActionButton
                label="编辑"
                icon={<Pencil className="h-3.5 w-3.5" />}
                onClick={(event) => {
                  event.stopPropagation();
                  openEdit(row);
                }}
              />
            </>
          )}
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
            ? `新增${fieldLabel}`
            : recordMode === "edit"
              ? `编辑${fieldLabel}`
              : selected?.name ?? fieldLabel
        }
        meta={
          recordMode === "view" && selected ? (
            <StatusBadge
              status={selected.isActive ? "启用中" : "已停用"}
              variant={selected.isActive ? "success" : "neutral"}
            />
          ) : undefined
        }
        onEdit={recordMode === "view" && selected ? () => openEdit(selected) : undefined}
        onCancel={closeRecord}
        onSubmit={handleSubmit}
        dirty={recordMode !== "view" && isRecordDirty(form, baselineForm)}
        submitting={submitting}
        entityLabel={fieldLabel}
      >
        {recordMode === "view" && selected ? (
          <RecordView
            items={[
              { label: "名称", value: selected.name, emphasis: true },
              { label: "说明", value: selected.description || "–" },
            ]}
          />
        ) : (
          <SimpleForm>
            <FormField
              id="name"
              label="名称"
              required
              hint={
                selected
                  ? "改名会同步更新引用该类型的原材料与产物"
                  : "全表唯一；业务单据存的就是这个名称"
              }
            >
              <Input
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder={`如 ${domain === "spice" ? "东方香料" : "单品调料"}`}
                className="h-11 text-base px-4"
              />
            </FormField>
            <FormField id="description" label="说明">
              <Input
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                className="h-11 text-base px-4"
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
            确定要删除{fieldLabel}「{deleteTarget?.name}」吗？此操作不可撤销。
          </>
        }
        error={deleteError}
        onConfirm={handleDelete}
      />
    </div>
  );
}
