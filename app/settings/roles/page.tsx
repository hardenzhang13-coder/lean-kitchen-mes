"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Lock, Pencil, Plus, Power, PowerOff, RotateCcw, Save, Trash2, Users } from "lucide-react";
import { PageShell } from "@/app/components/ui/page-shell";
import { PageHeader } from "@/app/components/ui/page-header";
import { SkeuButton } from "@/app/components/ui/skeu-button";
import { StatusBadge } from "@/app/components/ui/status-badge";
import { Input } from "@/app/components/ui/form-controls";
import { FormField } from "@/app/components/ui/form-field";
import { SelectField } from "@/app/components/ui/select-field";
import { DeleteConfirmDialog } from "@/app/components/ui/delete-confirm-dialog";
import { AppDialogContent } from "@/app/components/ui/app-dialog";
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { PermissionMatrix, type PermissionItem } from "@/app/components/settings/permission-matrix";
import { apiFetch, apiGetPaginated } from "@/lib/client/api";
import { cn } from "@/lib/shared/utils";
import { toast } from "sonner";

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

function sameCodeSet(a: string[], b: string[]) {
  if (a.length !== b.length) return false;
  const setA = new Set(a);
  return b.every((code) => setA.has(code));
}

export default function RolesPage() {
  const [roles, setRoles] = useState<RoleRow[]>([]);
  const [permissions, setPermissions] = useState<PermissionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [draftState, setDraftState] = useState<{ roleId: number; codes: string[] } | null>(null);
  const [savingPerms, setSavingPerms] = useState(false);

  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState({ name: "", description: "", copyFromId: "" });
  const [creating, setCreating] = useState(false);

  const [metaOpen, setMetaOpen] = useState(false);
  const [metaForm, setMetaForm] = useState({ name: "", description: "" });
  const [savingMeta, setSavingMeta] = useState(false);

  const [toggleTarget, setToggleTarget] = useState<RoleRow | null>(null);
  const [toggling, setToggling] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<RoleRow | null>(null);

  const fetchAll = useCallback(async () => {
    const [roleResult, permRes] = await Promise.all([
      apiGetPaginated<RoleRow>("/api/roles?page=1&pageSize=100"),
      apiFetch("/api/permissions?all=1"),
    ]);
    if (!permRes.ok) throw new Error("permissions");
    const permJson = await permRes.json();
    const permItems: PermissionItem[] = Array.isArray(permJson.data) ? permJson.data : [];
    return { items: roleResult.items, permItems };
  }, []);

  const loadData = useCallback(async (preferRoleId?: number) => {
    try {
      const { items, permItems } = await fetchAll();
      setRoles(items);
      setPermissions(permItems);
      setSelectedId((prev) => {
        const targetId = preferRoleId ?? prev;
        const hit = items.find((r) => r.id === targetId);
        return hit ? hit.id : (items[0]?.id ?? null);
      });
    } catch {
      toast.error("获取角色或权限目录失败");
    } finally {
      setLoading(false);
    }
  }, [fetchAll]);

  useEffect(() => {
    let alive = true;
    fetchAll()
      .then(({ items, permItems }) => {
        if (!alive) return;
        setRoles(items);
        setPermissions(permItems);
        setSelectedId((prev) => {
          const hit = items.find((r) => r.id === prev);
          return hit ? hit.id : (items[0]?.id ?? null);
        });
      })
      .catch(() => {
        if (alive) toast.error("获取角色或权限目录失败");
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => { alive = false; };
  }, [fetchAll]);

  const selectedRole = useMemo(
    () => roles.find((r) => r.id === selectedId) ?? null,
    [roles, selectedId]
  );

  const savedCodes = useMemo(
    () => (selectedRole ? selectedRole.permissions.map((p) => p.permission.code) : []),
    [selectedRole]
  );

  const draftCodes = useMemo(
    () => (draftState && draftState.roleId === selectedId ? draftState.codes : savedCodes),
    [draftState, selectedId, savedCodes]
  );

  const setDraftCodes = useCallback((next: string[]) => {
    if (selectedId != null) {
      setDraftState({ roleId: selectedId, codes: next });
    }
  }, [selectedId]);

  const isAdminRole = selectedRole?.code === "admin";
  const dirty = selectedRole != null && !isAdminRole && !sameCodeSet(draftCodes, savedCodes);

  const changedCount = useMemo(() => {
    if (!dirty) return 0;
    const saved = new Set(savedCodes);
    const draft = new Set(draftCodes);
    let diff = 0;
    for (const c of saved) if (!draft.has(c)) diff++;
    for (const c of draft) if (!saved.has(c)) diff++;
    return diff;
  }, [dirty, savedCodes, draftCodes]);

  const handleSelectRole = (role: RoleRow) => {
    if (dirty && role.id !== selectedId) {
      toast.warning("当前角色有未保存的权限改动，请先保存或还原");
      return;
    }
    setSelectedId(role.id);
  };

  const handleSavePermissions = async () => {
    if (!selectedRole || isAdminRole) return;
    if (draftCodes.length === 0) {
      toast.error("请至少保留一项权限");
      return;
    }
    setSavingPerms(true);
    try {
      const res = await apiFetch(`/api/roles/${selectedRole.id}`, {
        method: "PUT",
        body: { permissionCodes: draftCodes },
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "保存权限失败");
        return;
      }
      toast.success(`已保存「${selectedRole.name}」的权限配置`);
      setDraftState(null);
      await loadData(selectedRole.id);
    } catch {
      toast.error("保存失败，请稍后重试");
    } finally {
      setSavingPerms(false);
    }
  };

  const handleCreateRole = async () => {
    const name = createForm.name.trim();
    if (!name) {
      toast.error("请输入角色名称");
      return;
    }
    const sourceRole = roles.find((r) => String(r.id) === createForm.copyFromId);
    const initialCodes = sourceRole
      ? sourceRole.permissions.map((p) => p.permission.code)
      : ["dashboard.view", "profile.view"];
    if (initialCodes.length === 0) {
      toast.error("来源角色无权限可复制");
      return;
    }
    setCreating(true);
    try {
      const res = await apiFetch("/api/roles", {
        method: "POST",
        body: {
          name,
          description: createForm.description.trim() || undefined,
          permissionCodes: initialCodes,
        },
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "创建失败");
        return;
      }
      toast.success(`已创建角色「${name}」，请在右侧继续微调权限`);
      setCreateOpen(false);
      setCreateForm({ name: "", description: "", copyFromId: "" });
      setDraftState(null);
      await loadData(json.data?.id);
    } catch {
      toast.error("创建失败，请稍后重试");
    } finally {
      setCreating(false);
    }
  };

  const handleSaveMeta = async () => {
    if (!selectedRole) return;
    if (!metaForm.name.trim()) {
      toast.error("角色名称不能为空");
      return;
    }
    setSavingMeta(true);
    try {
      const res = await apiFetch(`/api/roles/${selectedRole.id}`, {
        method: "PUT",
        body: {
          name: metaForm.name.trim(),
          description: metaForm.description.trim() || undefined,
        },
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "保存失败");
        return;
      }
      toast.success("角色信息已更新");
      setMetaOpen(false);
      await loadData(selectedRole.id);
    } catch {
      toast.error("保存失败，请稍后重试");
    } finally {
      setSavingMeta(false);
    }
  };

  const handleToggleActive = async () => {
    if (!toggleTarget) return;
    setToggling(true);
    try {
      const res = await apiFetch(`/api/roles/${toggleTarget.id}`, {
        method: "PUT",
        body: { isActive: !toggleTarget.isActive },
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "操作失败");
        return;
      }
      toast.success(toggleTarget.isActive ? "角色已停用" : "角色已启用");
      setToggleTarget(null);
      await loadData(toggleTarget.id);
    } catch {
      toast.error("操作失败，请稍后重试");
    } finally {
      setToggling(false);
    }
  };

  const handleDeleteRole = async () => {
    if (!deleteTarget) return;
    try {
      const res = await apiFetch(`/api/roles/${deleteTarget.id}`, { method: "DELETE" });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "删除失败");
        return;
      }
      toast.success("角色已删除");
      const nextId = roles.find((r) => r.id !== deleteTarget.id)?.id;
      setDeleteTarget(null);
      await loadData(nextId);
    } catch {
      toast.error("删除失败，请稍后重试");
    }
  };

  return (
    <PageShell
      variant="panel"
      header={
        <PageHeader
          variant="topbar"
          title="角色权限"
          actions={
            <SkeuButton
              onClick={() => {
                setCreateForm({ name: "", description: "", copyFromId: "" });
                setCreateOpen(true);
              }}
            >
              <Plus className="h-4 w-4" />
              新建角色
            </SkeuButton>
          }
        />
      }
    >
      <div className="flex min-h-0 flex-1 flex-col gap-4 lg:flex-row">
        <aside className="flex w-full shrink-0 flex-col overflow-hidden rounded-[14px] border border-skeu-border skeu-surface shadow-sk-raised lg:w-[272px]">
          <div className="flex items-center justify-between border-b border-skeu-border px-4 py-3">
            <span className="text-sm font-semibold text-foreground">岗位角色</span>
            <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium tabular-nums text-muted-foreground">
              {roles.length} 个
            </span>
          </div>
          <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-3 skeu-scroll">
            {loading ? (
              <div className="space-y-2">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="h-[76px] animate-pulse rounded-[10px] bg-muted/60" />
                ))}
              </div>
            ) : (
              roles.map((role) => {
                const active = role.id === selectedId;
                const permCount = role.permissions.length;
                const totalPerms = Math.max(permissions.length, 1);
                const pct = Math.min(100, Math.round((permCount / totalPerms) * 100));
                return (
                  <button
                    key={role.id}
                    type="button"
                    onClick={() => handleSelectRole(role)}
                    className={cn(
                      "w-full rounded-[10px] border p-3 text-left transition-all duration-150",
                      active
                        ? "border-primary/50 bg-[#fff5ee] shadow-[inset_0_1px_0_rgba(255,255,255,0.85),0_2px_6px_rgba(234,88,12,0.12)]"
                        : "border-border/70 bg-white hover:border-border hover:bg-[#fcfaf6]"
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <span className="truncate text-sm font-semibold text-foreground">
                          {role.name}
                        </span>
                        {role.code === "admin" && (
                          <Lock className="h-3.5 w-3.5 shrink-0 text-primary" />
                        )}
                      </div>
                      <span
                        className={cn(
                          "shrink-0 rounded-full px-1.5 py-0.5 text-xs font-medium",
                          !role.isActive
                            ? "bg-muted text-muted-foreground"
                            : role.isSystem
                              ? "bg-primary/10 text-primary"
                              : "bg-slate-100 text-slate-600"
                        )}
                      >
                        {!role.isActive ? "停用" : role.isSystem ? "预置" : "自定义"}
                      </span>
                    </div>
                    <div className="mt-2 flex items-center justify-between text-xs text-muted-foreground">
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <Users className="h-3 w-3" />
                        {role._count.users} 人
                      </span>
                      <span className="tabular-nums">
                        {permCount} / {permissions.length} 项
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-muted">
                      <div
                        className={cn(
                          "h-full rounded-full transition-all",
                          active ? "bg-primary" : "bg-primary/50"
                        )}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        <section className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-[14px] border border-skeu-border skeu-surface shadow-sk-raised">
          {!selectedRole ? (
            <div className="flex flex-1 items-center justify-center text-sm text-muted-foreground">
              请从左侧选择一个角色查看或配置权限
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-skeu-border px-5 py-4">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="truncate text-lg font-bold text-foreground">
                      {selectedRole.name}
                    </h2>
                    <StatusBadge
                      status={selectedRole.isActive ? "启用" : "停用"}
                      variant={selectedRole.isActive ? "success" : "neutral"}
                    />
                    <span className="rounded-md bg-muted px-2 py-0.5 font-mono text-xs text-muted-foreground">
                      {selectedRole.code}
                    </span>
                    <span className="text-xs tabular-nums text-muted-foreground">
                      绑定 {selectedRole._count.users} 人
                    </span>
                  </div>
                  <p className="mt-1 truncate text-sm text-muted-foreground">
                    {selectedRole.description || "暂未填写岗位说明"}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {dirty && (
                    <>
                      <span className="rounded-full bg-[#fff5ee] px-2.5 py-1 text-xs font-semibold text-primary">
                        {changedCount} 项未保存
                      </span>
                      <SkeuButton type="button" variant="outline" size="sm" onClick={() => setDraftState(null)}>
                        <RotateCcw className="h-3.5 w-3.5" />
                        还原
                      </SkeuButton>
                      <SkeuButton type="button" size="sm" disabled={savingPerms} onClick={handleSavePermissions}>
                        <Save className="h-3.5 w-3.5" />
                        {savingPerms ? "保存中..." : "保存权限"}
                      </SkeuButton>
                    </>
                  )}
                  {!isAdminRole && (
                    <>
                      <SkeuButton
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setMetaForm({ name: selectedRole.name, description: selectedRole.description ?? "" });
                          setMetaOpen(true);
                        }}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        编辑信息
                      </SkeuButton>
                      <SkeuButton type="button" variant="outline" size="sm" onClick={() => setToggleTarget(selectedRole)}>
                        {selectedRole.isActive ? <PowerOff className="h-3.5 w-3.5" /> : <Power className="h-3.5 w-3.5" />}
                        {selectedRole.isActive ? "停用" : "启用"}
                      </SkeuButton>
                      {!selectedRole.isSystem && (
                        <SkeuButton
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                          onClick={() => setDeleteTarget(selectedRole)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          删除
                        </SkeuButton>
                      )}
                    </>
                  )}
                </div>
              </div>

              {isAdminRole && (
                <div className="mx-5 mt-4 flex items-center gap-2 rounded-[10px] border border-primary/25 bg-[#fff5ee] px-3.5 py-2.5 text-xs text-foreground">
                  <Lock className="h-4 w-4 shrink-0 text-primary" />
                  <span>
                    <strong>系统管理员</strong>拥有全部 {permissions.length} 项权限，已锁定防止误操作锁死后台（不可改名、停用或删减权限）。
                  </span>
                </div>
              )}

              <div className="flex min-h-0 flex-1 flex-col p-5 pt-4">
                <PermissionMatrix
                  permissions={permissions}
                  selectedCodes={draftCodes}
                  onChange={setDraftCodes}
                  readOnly={isAdminRole}
                />
              </div>
            </>
          )}
        </section>
      </div>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <AppDialogContent size="form">
          <DialogHeader>
            <DialogTitle>新建角色</DialogTitle>
            <DialogDescription className="pr-6">
              填写名称即可创建，编码自动生成，创建后在右侧勾选权限。
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <FormField id="create-role-name" label="角色名称" required>
              <Input
                id="create-role-name"
                value={createForm.name}
                onChange={(e) => setCreateForm({ ...createForm, name: e.target.value })}
                placeholder="例如：切配主管、财务对账"
                maxLength={50}
              />
            </FormField>
            <FormField id="create-role-desc" label="岗位说明">
              <Input
                id="create-role-desc"
                value={createForm.description}
                onChange={(e) => setCreateForm({ ...createForm, description: e.target.value })}
                placeholder="选填：简要说明职责范围"
                maxLength={200}
              />
            </FormField>
            <FormField id="create-role-copy" label="复制已有角色权限" hint="选填：快速复用相近岗位的权限作为起点">
              <SelectField
                value={createForm.copyFromId}
                onChange={(val) => setCreateForm({ ...createForm, copyFromId: val })}
                placeholder="默认只给工作台与个人资料查看权"
                options={[
                  { value: "", label: "不复制（默认最小权限）" },
                  ...roles
                    .filter((r) => r.isActive)
                    .map((r) => ({
                      value: String(r.id),
                      label: `${r.name}（${r.permissions.length} 项权限）`,
                    })),
                ]}
              />
            </FormField>
          </div>
          <DialogFooter>
            <SkeuButton variant="outline" onClick={() => setCreateOpen(false)}>取消</SkeuButton>
            <SkeuButton disabled={creating} onClick={handleCreateRole}>
              {creating ? "创建中..." : "创建并配置权限"}
            </SkeuButton>
          </DialogFooter>
        </AppDialogContent>
      </Dialog>

      <Dialog open={metaOpen} onOpenChange={setMetaOpen}>
        <AppDialogContent size="form">
          <DialogHeader>
            <DialogTitle>编辑角色信息</DialogTitle>
            <DialogDescription className="pr-6">修改岗位名称或职责说明，不影响已勾选的权限。</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <FormField id="meta-role-name" label="角色名称" required>
              <Input
                id="meta-role-name"
                value={metaForm.name}
                onChange={(e) => setMetaForm({ ...metaForm, name: e.target.value })}
                maxLength={50}
              />
            </FormField>
            <FormField id="meta-role-desc" label="岗位说明">
              <Input
                id="meta-role-desc"
                value={metaForm.description}
                onChange={(e) => setMetaForm({ ...metaForm, description: e.target.value })}
                maxLength={200}
              />
            </FormField>
          </div>
          <DialogFooter>
            <SkeuButton variant="outline" onClick={() => setMetaOpen(false)}>取消</SkeuButton>
            <SkeuButton disabled={savingMeta} onClick={handleSaveMeta}>
              {savingMeta ? "保存中..." : "保存"}
            </SkeuButton>
          </DialogFooter>
        </AppDialogContent>
      </Dialog>

      <Dialog open={toggleTarget !== null} onOpenChange={(v) => !v && setToggleTarget(null)}>
        <AppDialogContent size="compact">
          <DialogHeader>
            <DialogTitle>{toggleTarget?.isActive ? "确认停用角色" : "确认启用角色"}</DialogTitle>
            <DialogDescription>
              {toggleTarget?.isActive
                ? `停用「${toggleTarget.name}」前请确认无在用用户绑定该角色。`
                : `启用后，绑定「${toggleTarget?.name ?? ""}」的用户将恢复对应权限。`}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <SkeuButton variant="outline" onClick={() => setToggleTarget(null)}>取消</SkeuButton>
            <SkeuButton disabled={toggling} onClick={handleToggleActive}>
              {toggling ? "处理中..." : "确认"}
            </SkeuButton>
          </DialogFooter>
        </AppDialogContent>
      </Dialog>

      <DeleteConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(v) => !v && setDeleteTarget(null)}
        title="确认删除角色"
        message={`确定删除角色「${deleteTarget?.name ?? ""}」吗？删除后不可恢复。`}
        onConfirm={handleDeleteRole}
      />
    </PageShell>
  );
}
