"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Lock, Pencil, Plus, Power, PowerOff, RotateCcw, Save, Trash2, Users } from "lucide-react";
import { PageShell } from "@/app/components/ui/page-shell";
import { PageHeader } from "@/app/components/ui/page-header";
import { SkeuButton } from "@/app/components/ui/skeu-button";
import { StatusBadge } from "@/app/components/ui/status-badge";
import { EmptyState } from "@/app/components/ui/empty-state";
import { Input } from "@/app/components/ui/form-controls";
import { FormField } from "@/app/components/ui/form-field";
import { SelectField } from "@/app/components/ui/select-field";
import { DeleteConfirmDialog } from "@/app/components/ui/delete-confirm-dialog";
import { DiscardChangesDialog } from "@/app/components/ui/discard-changes-dialog";
import { RecordDialog, SimpleForm, isRecordDirty } from "@/app/components/ui/record-dialog";
import { AppDialogContent } from "@/app/components/ui/app-dialog";
import {
  PermissionMatrix,
  countPermissionsByDomain,
  type PermissionItem,
} from "@/app/components/ui/permission-matrix";
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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

type BoundUser = {
  id: number;
  username: string;
  name: string | null;
  isActive: boolean;
};

type BoundIntent = "view" | "disable" | "delete";

function sameCodeSet(a: string[], b: string[]) {
  if (a.length !== b.length) return false;
  const setA = new Set(a);
  return b.every((code) => setA.has(code));
}

const emptyRecordForm = { name: "", description: "", copyFromId: "" };

export default function RolesPage() {
  const router = useRouter();
  const [roles, setRoles] = useState<RoleRow[]>([]);
  const [permissions, setPermissions] = useState<PermissionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [draftState, setDraftState] = useState<{ roleId: number; codes: string[] } | null>(null);
  const [savingPerms, setSavingPerms] = useState(false);

  const [recordOpen, setRecordOpen] = useState(false);
  const [recordMode, setRecordMode] = useState<"create" | "edit">("create");
  const [recordForm, setRecordForm] = useState(emptyRecordForm);
  const [recordBaseline, setRecordBaseline] = useState(emptyRecordForm);
  const [savingRecord, setSavingRecord] = useState(false);

  const [toggleTarget, setToggleTarget] = useState<RoleRow | null>(null);
  const [toggling, setToggling] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<RoleRow | null>(null);

  const [boundState, setBoundState] = useState<{ role: RoleRow; intent: BoundIntent } | null>(null);
  const [boundUsers, setBoundUsers] = useState<BoundUser[] | null>(null);
  const [boundLoading, setBoundLoading] = useState(false);

  const [discardTarget, setDiscardTarget] = useState<{ intent: "switch" | "back" | "create"; roleId: number | null } | null>(null);

  const fetchAll = useCallback(async () => {
    const [roleResult, permRes] = await Promise.all([
      apiGetPaginated<RoleRow>("/api/roles?page=1&pageSize=100"),
      apiFetch("/api/permissions?all=1"),
    ]);
    if (!permRes.ok) throw new Error("permissions");
    const permJson = await permRes.json();
    return {
      items: roleResult.items,
      permItems: Array.isArray(permJson.data) ? (permJson.data as PermissionItem[]) : [],
    };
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
        setSelectedId((prev) => items.find((r) => r.id === prev)?.id ?? items[0]?.id ?? null);
      })
      .catch(() => {
        if (alive) toast.error("获取角色或权限目录失败");
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [fetchAll]);

  const selectedRole = useMemo(() => roles.find((r) => r.id === selectedId) ?? null, [roles, selectedId]);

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

  const domainCounts = useMemo(() => countPermissionsByDomain(permissions), [permissions]);

  // ── 守卫：切换角色 / 返回 / 新建前，未保存的权限改动先经确认 ────────────────

  const handleSelectRole = (role: RoleRow) => {
    if (dirty && role.id !== selectedId) {
      setDiscardTarget({ intent: "switch", roleId: role.id });
      return;
    }
    setSelectedId(role.id);
  };

  const handleBack = () => {
    if (dirty) {
      setDiscardTarget({ intent: "back", roleId: null });
      return;
    }
    router.push("/settings");
  };

  const openCreateDialog = () => {
    const baseline = emptyRecordForm;
    setRecordMode("create");
    setRecordForm(baseline);
    setRecordBaseline(baseline);
    setRecordOpen(true);
  };

  const handleCreateClick = () => {
    if (dirty) {
      setDiscardTarget({ intent: "create", roleId: null });
      return;
    }
    openCreateDialog();
  };

  const confirmDiscard = () => {
    const target = discardTarget;
    setDiscardTarget(null);
    setDraftState(null);
    if (target?.intent === "back") router.push("/settings");
    else if (target?.intent === "switch" && target.roleId != null) setSelectedId(target.roleId);
    else if (target?.intent === "create") openCreateDialog();
  };

  // ── 权限保存 ────────────────────────────────────────────────────────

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

  // ── 新建 / 编辑角色信息 ──────────────────────────────────────────────

  const openEditDialog = (role: RoleRow) => {
    const baseline = { name: role.name, description: role.description ?? "", copyFromId: "" };
    setRecordMode("edit");
    setRecordForm(baseline);
    setRecordBaseline(baseline);
    setRecordOpen(true);
  };

  const handleSubmitRecord = async () => {
    const name = recordForm.name.trim();
    if (!name) {
      toast.error("角色名称不能为空");
      return;
    }
    const description = recordForm.description.trim() || undefined;
    setSavingRecord(true);
    try {
      if (recordMode === "create") {
        const sourceRole = roles.find((r) => String(r.id) === recordForm.copyFromId);
        const res = await apiFetch("/api/roles", {
          method: "POST",
          body: {
            name,
            description,
            ...(sourceRole ? { permissionCodes: sourceRole.permissions.map((p) => p.permission.code) } : {}),
          },
        });
        const json = await res.json();
        if (!res.ok) {
          toast.error(json.error || "创建失败");
          return;
        }
        toast.success(`已创建角色「${name}」，可在右侧配置权限`);
        setRecordOpen(false);
        setDraftState(null);
        await loadData(json.data?.id);
      } else if (selectedRole) {
        const res = await apiFetch(`/api/roles/${selectedRole.id}`, {
          method: "PUT",
          body: { name, description },
        });
        const json = await res.json();
        if (!res.ok) {
          toast.error(json.error || "保存失败");
          return;
        }
        toast.success("角色信息已更新");
        setRecordOpen(false);
        await loadData(selectedRole.id);
      }
    } catch {
      toast.error("操作失败，请稍后重试");
    } finally {
      setSavingRecord(false);
    }
  };

  // ── 停用 / 启用 / 删除 ──────────────────────────────────────────────

  const openBoundUsers = async (role: RoleRow, intent: BoundIntent) => {
    setBoundState({ role, intent });
    setBoundUsers(null);
    setBoundLoading(true);
    try {
      const res = await apiFetch(`/api/roles/${role.id}`);
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "获取绑定用户失败");
        setBoundState(null);
        return;
      }
      setBoundUsers(json.data?.users ?? []);
    } catch {
      toast.error("获取绑定用户失败");
      setBoundState(null);
    } finally {
      setBoundLoading(false);
    }
  };

  const handleToggleClick = (role: RoleRow) => {
    if (role.isActive && role._count.users > 0) {
      openBoundUsers(role, "disable");
      return;
    }
    setToggleTarget(role);
  };

  const handleDeleteClick = (role: RoleRow) => {
    if (role._count.users > 0) {
      openBoundUsers(role, "delete");
      return;
    }
    setDeleteTarget(role);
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

  // ── 页面 ────────────────────────────────────────────────────────────

  return (
    <PageShell
      variant="panel"
      header={
        <PageHeader
          variant="topbar"
          showBack
          onBack={handleBack}
          title="角色权限"
          description="按岗位配置功能权限；绑定用户在用户管理中调整"
          actions={
            <SkeuButton onClick={handleCreateClick}>
              <Plus className="h-4 w-4" />
              新建角色
            </SkeuButton>
          }
        />
      }
    >
      <div className="flex min-h-0 flex-1 flex-col gap-4 lg:flex-row">
        {/* 左栏：岗位角色选择列表 */}
        <aside className="flex w-full shrink-0 flex-col overflow-hidden rounded-[14px] border border-skeu-border skeu-surface shadow-sk-raised lg:w-[280px]">
          <div className="flex items-center justify-between border-b border-skeu-border px-4 py-3">
            <span className="text-sm font-semibold text-foreground">岗位角色</span>
            <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium tabular-nums text-muted-foreground">
              {roles.length} 个
            </span>
          </div>
          <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-3 skeu-scroll">
            {loading ? (
              <div className="space-y-2">
                {[1, 2, 3, 4, 5, 6].map((i) => (
                  <div key={i} className="h-[64px] animate-pulse rounded-[10px] bg-muted/60" />
                ))}
              </div>
            ) : (
              roles.map((role) => {
                const active = role.id === selectedId;
                return (
                  <button
                    key={role.id}
                    type="button"
                    onClick={() => handleSelectRole(role)}
                    aria-pressed={active}
                    className={cn(
                      "w-full rounded-[10px] border p-3 text-left transition-all duration-150",
                      active
                        ? "border-primary/50 bg-[var(--sk-primary-soft-solid)] shadow-sk-inset"
                        : "border-border/70 skeu-surface hover:border-skeu-border-strong"
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <span className="truncate text-sm font-semibold text-foreground">
                          {role.name}
                        </span>
                        {role.code === "admin" && (
                          <Lock className="h-3.5 w-3.5 shrink-0 text-primary" aria-label="系统预置" />
                        )}
                      </div>
                      <StatusBadge
                        size="sm"
                        status={role.isActive ? "启用" : "停用"}
                        variant={role.isActive ? "success" : "neutral"}
                      />
                    </div>
                    <div className="mt-1.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                      <span>{role.isSystem ? "预置" : "自定义"}</span>
                      <span aria-hidden>·</span>
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <Users className="h-3 w-3" />
                        {role._count.users} 人
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* 右栏：角色信息头 + 权限配置区 */}
        <section className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-[14px] border border-skeu-border skeu-surface shadow-sk-raised">
          {!selectedRole ? (
            <EmptyState
              className="flex-1"
              title="请从左侧选择一个角色"
              description="选中角色后在此查看与配置功能权限。"
            />
          ) : (
            <>
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-skeu-border px-5 py-4">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="truncate text-lg font-bold text-foreground">
                      {selectedRole.name}
                    </h2>
                    <StatusBadge
                      size="sm"
                      status={selectedRole.isActive ? "启用" : "停用"}
                      variant={selectedRole.isActive ? "success" : "neutral"}
                    />
                    <span className="rounded-md bg-muted px-2 py-0.5 font-mono text-xs text-muted-foreground">
                      {selectedRole.code}
                    </span>
                    <button
                      type="button"
                      onClick={() => openBoundUsers(selectedRole, "view")}
                      className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-medium text-primary hover:underline"
                      aria-label={`查看绑定「${selectedRole.name}」的用户`}
                    >
                      <Users className="h-3.5 w-3.5" />
                      绑定 {selectedRole._count.users} 人
                    </button>
                  </div>
                  <p className="mt-1 truncate text-sm text-muted-foreground">
                    {selectedRole.description || "暂未填写岗位说明"}
                  </p>
                </div>

                {!isAdminRole && (
                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <SkeuButton type="button" variant="outline" size="sm" onClick={() => openEditDialog(selectedRole)}>
                      <Pencil className="h-3.5 w-3.5" />
                      编辑信息
                    </SkeuButton>
                    <SkeuButton type="button" variant="outline" size="sm" onClick={() => handleToggleClick(selectedRole)}>
                      {selectedRole.isActive ? <PowerOff className="h-3.5 w-3.5" /> : <Power className="h-3.5 w-3.5" />}
                      {selectedRole.isActive ? "停用" : "启用"}
                    </SkeuButton>
                    {!selectedRole.isSystem && (
                      <SkeuButton
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                        onClick={() => handleDeleteClick(selectedRole)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        删除
                      </SkeuButton>
                    )}
                  </div>
                )}
              </div>

              {isAdminRole ? (
                /* 系统管理员：摘要卡，不渲染 89 格只读矩阵 */
                <div className="flex min-h-0 flex-1 items-center justify-center p-5">
                  <div className="w-full max-w-[560px] rounded-[14px] border border-skeu-border skeu-surface p-6 shadow-sk-inset">
                    <div className="flex items-center gap-2.5">
                      <Lock className="h-5 w-5 shrink-0 text-primary" />
                      <h3 className="text-lg font-bold text-foreground">系统管理员</h3>
                    </div>
                    <p className="mt-2.5 text-sm text-muted-foreground">
                      拥有全部 {permissions.length} 项功能权限，已锁定。
                    </p>
                    <p className="mt-1 text-sm text-muted-foreground">
                      为防止误操作锁死后台，该角色不可改名、停用或删减权限。
                    </p>
                    <div className="mt-4 flex flex-wrap gap-1.5">
                      {domainCounts.map((domain) => (
                        <span
                          key={domain.key}
                          className="inline-flex items-center gap-1.5 rounded-full bg-muted px-2.5 py-1 text-xs text-muted-foreground"
                        >
                          {domain.label}
                          <span className="font-medium tabular-nums text-foreground">{domain.count}</span>
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              ) : (
                <>
                  <div className="flex min-h-0 flex-1 flex-col p-4 pt-3">
                    <PermissionMatrix
                      permissions={permissions}
                      selectedCodes={draftCodes}
                      onChange={setDraftCodes}
                    />
                  </div>

                  {dirty && (
                    <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-skeu-border bg-[var(--sk-primary-soft-solid)] px-5 py-3">
                      <span className="inline-flex items-center gap-2 text-sm font-medium text-foreground">
                        <span className="size-2 rounded-full bg-primary" aria-hidden />
                        {changedCount} 项权限未保存
                      </span>
                      <div className="flex items-center gap-2">
                        <SkeuButton type="button" variant="outline" size="sm" onClick={() => setDraftState(null)}>
                          <RotateCcw className="h-3.5 w-3.5" />
                          还原
                        </SkeuButton>
                        <SkeuButton type="button" size="sm" disabled={savingPerms} onClick={handleSavePermissions}>
                          <Save className="h-3.5 w-3.5" />
                          {savingPerms ? "保存中..." : "保存权限"}
                        </SkeuButton>
                      </div>
                    </div>
                  )}
                </>
              )}
            </>
          )}
        </section>
      </div>

      {/* 新建 / 编辑角色信息：简单记录弹窗（内部自带脏改动守卫） */}
      <RecordDialog
        open={recordOpen}
        onOpenChange={(open) => {
          if (!open) setRecordOpen(false);
        }}
        mode={recordMode}
        title={recordMode === "create" ? "新建角色" : "编辑角色信息"}
        submitLabel={recordMode === "create" ? "创建" : "保存"}
        entityLabel={recordMode === "create" ? "新角色" : "角色信息"}
        dirty={isRecordDirty(recordForm, recordBaseline)}
        submitting={savingRecord}
        onSubmit={handleSubmitRecord}
      >
        <SimpleForm>
          <FormField id="role-name" label="角色名称" required>
            <Input
              id="role-name"
              value={recordForm.name}
              onChange={(e) => setRecordForm({ ...recordForm, name: e.target.value })}
              placeholder="例如：切配主管、财务对账"
              maxLength={50}
            />
          </FormField>
          <FormField id="role-desc" label="岗位说明" hint="选填：简要说明职责范围">
            <Input
              id="role-desc"
              value={recordForm.description}
              onChange={(e) => setRecordForm({ ...recordForm, description: e.target.value })}
              placeholder="例如：负责切配线日常排产与库存"
              maxLength={200}
            />
          </FormField>
          {recordMode === "create" && (
            <FormField
              id="role-copy"
              label="复制已有角色权限"
              hint="选填：快速复用相近岗位的权限作为起点；不复制时默认仅授权工作台与个人资料"
            >
              <SelectField
                value={recordForm.copyFromId}
                onChange={(val) => setRecordForm({ ...recordForm, copyFromId: val })}
                placeholder="不复制（默认最小权限）"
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
          )}
        </SimpleForm>
      </RecordDialog>

      {/* 停用 / 启用确认 */}
      <Dialog open={toggleTarget !== null} onOpenChange={(v) => !v && setToggleTarget(null)}>
        <AppDialogContent size="compact">
          <DialogHeader>
            <DialogTitle>{toggleTarget?.isActive ? "确认停用角色" : "确认启用角色"}</DialogTitle>
            <DialogDescription>
              {toggleTarget?.isActive
                ? `停用后，绑定「${toggleTarget.name}」的用户将立即失去对应权限，历史记录不受影响。确定停用吗？`
                : `启用后，绑定「${toggleTarget?.name ?? ""}」的用户将恢复对应权限。确定启用吗？`}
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

      {/* 删除确认 */}
      <DeleteConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(v) => !v && setDeleteTarget(null)}
        title="确认删除角色"
        message={`确定删除角色「${deleteTarget?.name ?? ""}」吗？删除后不可恢复，历史审计记录保留。`}
        onConfirm={handleDeleteRole}
      />

      {/* 绑定用户清单：右栏入口 + 停用 / 删除前核对 */}
      <Dialog
        open={boundState !== null}
        onOpenChange={(v) => {
          if (!v) {
            setBoundState(null);
            setBoundUsers(null);
          }
        }}
      >
        <AppDialogContent size="form">
          <DialogHeader>
            <DialogTitle>
              {boundState?.intent === "view"
                ? `「${boundState.role.name}」绑定的用户`
                : boundState?.intent === "disable"
                  ? "停用前需先调整绑定用户"
                  : "删除前需先调整绑定用户"}
            </DialogTitle>
            {boundState && boundState.intent !== "view" && (
              <DialogDescription>
                「{boundState.role.name}」仍被以下 {boundState.role._count.users} 位用户使用，
                {boundState.intent === "disable" ? "停用" : "删除"}前请先在用户管理中为其改绑角色。
              </DialogDescription>
            )}
          </DialogHeader>
          {boundLoading ? (
            <div className="space-y-2">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-11 animate-pulse rounded-[10px] bg-muted/60" />
              ))}
            </div>
          ) : boundUsers && boundUsers.length > 0 ? (
            <div className="divide-y divide-border/70 rounded-[10px] border border-skeu-border">
              {boundUsers.map((user) => (
                <div key={user.id} className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="truncate text-sm font-medium text-foreground">{user.name || "—"}</span>
                    <span className="truncate font-mono text-xs text-muted-foreground">{user.username}</span>
                  </div>
                  <StatusBadge
                    size="sm"
                    status={user.isActive ? "启用" : "停用"}
                    variant={user.isActive ? "success" : "neutral"}
                  />
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              className="py-10"
              title="暂无用户绑定该角色"
              description="可在用户管理中为用户分配该角色。"
            />
          )}
          <DialogFooter>
            <SkeuButton
              variant="outline"
              onClick={() => {
                setBoundState(null);
                setBoundUsers(null);
                router.push("/settings/users");
              }}
            >
              前往用户管理
            </SkeuButton>
            <SkeuButton
              variant="outline"
              onClick={() => {
                setBoundState(null);
                setBoundUsers(null);
              }}
            >
              关闭
            </SkeuButton>
          </DialogFooter>
        </AppDialogContent>
      </Dialog>

      {/* 切换角色 / 返回 / 新建前放弃权限改动 */}
      <DiscardChangesDialog
        open={discardTarget !== null}
        onOpenChange={(v) => !v && setDiscardTarget(null)}
        entityLabel={`「${selectedRole?.name ?? "当前角色"}」的权限改动`}
        onDiscard={confirmDiscard}
      />
    </PageShell>
  );
}
