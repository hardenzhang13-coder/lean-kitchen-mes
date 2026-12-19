"use client";

import { useEffect, useMemo, useState } from "react";
import { Pencil, Power, PowerOff, Trash2 } from "lucide-react";
import { Input } from "@/app/components/ui/form-controls";
import { FormField } from "@/app/components/ui/form-field";
import { SkeuActionButton } from "@/app/components/ui/skeu-row-action";
import { SkeuButton } from "@/app/components/ui/skeu-button";
import { SimpleListPage } from "@/app/components/ui/simple-list-page";
import { RecordDialog, SimpleForm } from "@/app/components/ui/record-dialog";
import { StatusBadge } from "@/app/components/ui/status-badge";
import { DeleteConfirmDialog } from "@/app/components/ui/delete-confirm-dialog";
import { AppDialogContent } from "@/app/components/ui/app-dialog";
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { apiFetch } from "@/lib/client/api";
import { toast } from "sonner";

type Permission = { code: string; module: string; action: string; description: string | null };
type RoleRow = {
  id: number;
  code: string;
  name: string;
  description: string | null;
  isSystem: boolean;
  isActive: boolean;
  permissions: Array<{ permission: { code: string } }>;
  _count: { users: number };
};

const emptyForm = { code: "", name: "", description: "", permissionCodes: [] as string[] };

export default function RolesPage() {
  const [permissions, setPermissions] = useState<Permission[]>([]);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<RoleRow | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [submitting, setSubmitting] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<RoleRow | null>(null);
  const [toggleTarget, setToggleTarget] = useState<RoleRow | null>(null);
  const [toggling, setToggling] = useState(false);

  useEffect(() => {
    let alive = true;
    apiFetch("/api/permissions?all=1")
      .then(async (res) => {
        if (!res.ok) throw new Error("failed");
        const json = await res.json();
        if (alive && Array.isArray(json.data)) setPermissions(json.data);
      })
      .catch(() => {
        if (alive) toast.error("获取权限目录失败");
      });
    return () => { alive = false; };
  }, []);

  const grouped = useMemo(() => {
    const map = new Map<string, Permission[]>();
    for (const permission of permissions) {
      map.set(permission.module, [...(map.get(permission.module) ?? []), permission]);
    }
    return Array.from(map.entries());
  }, [permissions]);

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm);
    setOpen(true);
  };

  const openEdit = (row: RoleRow) => {
    setEditing(row);
    setForm({
      code: row.code,
      name: row.name,
      description: row.description ?? "",
      permissionCodes: row.permissions.map((item) => item.permission.code),
    });
    setOpen(true);
  };

  const togglePermission = (code: string) => {
    setForm((current) => ({
      ...current,
      permissionCodes: current.permissionCodes.includes(code)
        ? current.permissionCodes.filter((item) => item !== code)
        : [...current.permissionCodes, code],
    }));
  };

  const handleSubmit = async (refresh: () => void) => {
    if (!form.name.trim() || form.permissionCodes.length === 0) {
      toast.error("请填写角色名称并至少选择一个权限");
      return;
    }
    setSubmitting(true);
    try {
      const response = await apiFetch(editing ? `/api/roles/${editing.id}` : "/api/roles", {
        method: editing ? "PUT" : "POST",
        body: {
          name: form.name.trim(),
          description: form.description.trim() || undefined,
          permissionCodes: form.permissionCodes,
          ...(editing ? {} : { code: form.code.trim() }),
        },
      });
      const json = await response.json();
      if (!response.ok) {
        toast.error(json.error || "保存失败");
        return;
      }
      toast.success(editing ? "角色已更新" : "角色已创建");
      setOpen(false);
      refresh();
    } catch {
      toast.error("保存失败，请稍后重试");
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleActive = async (refresh: () => void) => {
    if (!toggleTarget) return;
    setToggling(true);
    try {
      const response = await apiFetch(`/api/roles/${toggleTarget.id}`, {
        method: "PUT",
        body: { isActive: !toggleTarget.isActive },
      });
      const json = await response.json();
      if (!response.ok) {
        toast.error(json.error || "操作失败");
        return;
      }
      toast.success(toggleTarget.isActive ? "角色已停用" : "角色已启用");
      setToggleTarget(null);
      refresh();
    } catch {
      toast.error("操作失败，请稍后重试");
    } finally {
      setToggling(false);
    }
  };

  const handleDelete = async (refresh: () => void) => {
    if (!deleteTarget) return;
    try {
      const response = await apiFetch(`/api/roles/${deleteTarget.id}`, { method: "DELETE" });
      const json = await response.json();
      if (!response.ok) {
        toast.error(json.error || "删除失败");
        return;
      }
      toast.success("角色已删除");
      setDeleteTarget(null);
      refresh();
    } catch {
      toast.error("删除失败，请稍后重试");
    }
  };

  return (
    <SimpleListPage<RoleRow>
      title="角色权限"
      description="按模块配置角色功能权限；用户门店范围在用户管理中配置"
      entityLabel="角色"
      listUrl="/api/roles?page=1&pageSize=100"
      createLabel="新建角色"
      onCreate={openCreate}
      searchIn={(row) => [row.name, row.code, row.description]}
      columns={[
        {
          header: "角色",
          className: "w-[180px] max-w-[180px]",
          cell: (row) => <span className="block truncate font-semibold" title={row.name}>{row.name}</span>,
        },
        {
          header: "编码",
          className: "w-[150px] max-w-[150px]",
          cell: (row) => <span className="block truncate font-mono text-xs" title={row.code}>{row.code}</span>,
        },
        {
          header: "说明",
          className: "max-w-[320px]",
          cell: (row) => <span className="block truncate" title={row.description || ""}>{row.description || "-"}</span>,
        },
        { header: "权限数", className: "w-[90px]", cell: (row) => row.permissions.length },
        { header: "用户数", className: "w-[90px]", cell: (row) => row._count.users },
        {
          header: "状态",
          className: "w-[100px]",
          cell: (row) => <StatusBadge status={row.isActive ? "启用" : "停用"} variant={row.isActive ? "success" : "neutral"} />,
        },
      ]}
      rowActions={(row) =>
        row.code === "admin" ? null : (
          <>
            <SkeuActionButton
              label="编辑"
              icon={<Pencil className="h-3.5 w-3.5" />}
              onClick={(event) => {
                event.stopPropagation();
                openEdit(row);
              }}
            />
            <SkeuActionButton
              label={row.isActive ? "停用" : "启用"}
              icon={row.isActive ? <PowerOff className="h-3.5 w-3.5" /> : <Power className="h-3.5 w-3.5" />}
              onClick={(event) => {
                event.stopPropagation();
                setToggleTarget(row);
              }}
            />
            {!row.isSystem && (
              <SkeuActionButton
                label="删除"
                tone="danger"
                icon={<Trash2 className="h-3.5 w-3.5" />}
                onClick={(event) => {
                  event.stopPropagation();
                  setDeleteTarget(row);
                }}
              />
            )}
          </>
        )
      }
    >
      {({ refresh }) => (
        <>
          <RecordDialog
            open={open}
            onOpenChange={setOpen}
            mode={editing ? "edit" : "create"}
            title={editing ? "编辑角色" : "新建角色"}
            onCancel={() => setOpen(false)}
            onSubmit={() => handleSubmit(refresh)}
            submitting={submitting}
            entityLabel="角色"
            size="wide"
            className="max-h-[90dvh] overflow-y-auto"
          >
            <SimpleForm>
              <FormField id="role-code" label="角色编码" required={!editing} hint="小写字母、数字和下划线，创建后不可修改">
                <Input
                  value={form.code}
                  onChange={(event) => setForm({ ...form, code: event.target.value })}
                  disabled={editing != null}
                  placeholder="如 stockkeeper"
                />
              </FormField>
              <FormField id="role-name" label="角色名称" required>
                <Input
                  value={form.name}
                  onChange={(event) => setForm({ ...form, name: event.target.value })}
                  placeholder="如 库管"
                  maxLength={50}
                />
              </FormField>
              <FormField id="role-description" label="说明">
                <Input
                  value={form.description}
                  onChange={(event) => setForm({ ...form, description: event.target.value })}
                  placeholder="岗位职责"
                  maxLength={200}
                />
              </FormField>
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="text-sm font-semibold">功能权限</div>
                  <SkeuButton
                    variant="outline"
                    onClick={() =>
                      setForm({
                        ...form,
                        permissionCodes:
                          form.permissionCodes.length === permissions.length
                            ? []
                            : permissions.map((item) => item.code),
                      })
                    }
                  >
                    {form.permissionCodes.length === permissions.length ? "取消全选" : "全选"}
                  </SkeuButton>
                </div>
                {grouped.map(([module, items]) => (
                  <section key={module} className="rounded-md border border-border p-3">
                    <div className="mb-2 flex items-center justify-between">
                      <h3 className="text-sm font-semibold">{module}</h3>
                      <SkeuButton
                        variant="outline"
                        onClick={() => {
                          const codes = items.map((item) => item.code);
                          const allChecked = codes.every((code) => form.permissionCodes.includes(code));
                          setForm({
                            ...form,
                            permissionCodes: allChecked
                              ? form.permissionCodes.filter((code) => !codes.includes(code))
                              : Array.from(new Set([...form.permissionCodes, ...codes])),
                          });
                        }}
                      >
                        {items.every((item) => form.permissionCodes.includes(item.code)) ? "取消本组" : "选择本组"}
                      </SkeuButton>
                    </div>
                    <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
                      {items.map((permission) => (
                        <label key={permission.code} className="flex items-start gap-2 text-sm">
                          <input
                            type="checkbox"
                            checked={form.permissionCodes.includes(permission.code)}
                            onChange={() => togglePermission(permission.code)}
                            className="mt-0.5 h-4 w-4"
                          />
                          <span>
                            <span className="font-medium">{permission.action}</span>
                            <span className="ml-1 text-muted-foreground">{permission.description}</span>
                          </span>
                        </label>
                      ))}
                    </div>
                  </section>
                ))}
              </div>
            </SimpleForm>
          </RecordDialog>
          <Dialog open={toggleTarget !== null} onOpenChange={(value) => !value && setToggleTarget(null)}>
            <AppDialogContent size="compact">
              <DialogHeader>
                <DialogTitle>{toggleTarget?.isActive ? "确认停用角色" : "确认启用角色"}</DialogTitle>
                <DialogDescription>
                  {toggleTarget?.isActive
                    ? `停用角色「${toggleTarget.name}」前请确认无在用用户绑定该角色。`
                    : `启用后，绑定「${toggleTarget?.name ?? ""}」的用户将恢复对应权限。`}
                </DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <SkeuButton variant="outline" onClick={() => setToggleTarget(null)}>取消</SkeuButton>
                <SkeuButton variant="primary" disabled={toggling} onClick={() => handleToggleActive(refresh)}>
                  {toggling ? "处理中..." : "确认"}
                </SkeuButton>
              </DialogFooter>
            </AppDialogContent>
          </Dialog>
          <DeleteConfirmDialog
            open={deleteTarget !== null}
            onOpenChange={(value) => !value && setDeleteTarget(null)}
            title="确认删除角色"
            message={`确定删除角色「${deleteTarget?.name ?? ""}」吗？`}
            onConfirm={() => handleDelete(refresh)}
          />
        </>
      )}
    </SimpleListPage>
  );
}
