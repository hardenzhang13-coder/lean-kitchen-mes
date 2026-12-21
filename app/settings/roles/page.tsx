"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Loader2,
  LockKeyhole,
  MoreHorizontal,
  Pencil,
  Plus,
  Power,
  PowerOff,
  RotateCcw,
  Save,
  Trash2,
} from "lucide-react";
import { PageShell } from "@/app/components/ui/page-shell";
import { PageHeader } from "@/app/components/ui/page-header";
import { SkeuButton } from "@/app/components/ui/skeu-button";
import { StatusBadge } from "@/app/components/ui/status-badge";
import { Input } from "@/app/components/ui/form-controls";
import { FormField } from "@/app/components/ui/form-field";
import { SelectField } from "@/app/components/ui/select-field";
import { DeleteConfirmDialog } from "@/app/components/ui/delete-confirm-dialog";
import { DiscardChangesDialog } from "@/app/components/ui/discard-changes-dialog";
import { EmptyState } from "@/app/components/ui/empty-state";
import { AppDialogContent } from "@/app/components/ui/app-dialog";
import {
  RecordDialog,
  SimpleForm,
  isRecordDirty,
} from "@/app/components/ui/record-dialog";
import { useRecordGuard } from "@/app/components/ui/use-record-guard";
import {
  RolePermissionEditor,
  type PermissionItem,
} from "@/app/components/settings/role-permission-editor";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { apiFetch, apiGetPaginated } from "@/lib/client/api";
import { useCurrentAccess } from "@/lib/client/use-current-access";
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

const emptyCreateForm = { name: "", description: "", copyFromId: "" };

function sameCodeSet(a: string[], b: string[]) {
  if (a.length !== b.length) return false;
  const setA = new Set(a);
  return b.every((code) => setA.has(code));
}

function pickConfigurableRoleId(items: RoleRow[], preferRoleId?: number) {
  const configurable = items.filter((role) => role.code !== "admin");
  return (
    configurable.find((role) => role.id === preferRoleId)?.id ??
    configurable[0]?.id ??
    null
  );
}

export default function RolesPage() {
  const router = useRouter();
  const { hasPermission, loading: accessLoading } = useCurrentAccess();
  const canCreate = hasPermission("role.create");
  const canUpdate = hasPermission("role.update");
  const canDelete = hasPermission("role.delete");
  const readOnly = accessLoading || !canUpdate;

  const [roles, setRoles] = useState<RoleRow[]>([]);
  const [permissions, setPermissions] = useState<PermissionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [draftState, setDraftState] = useState<{
    roleId: number;
    codes: string[];
  } | null>(null);
  const [savingPerms, setSavingPerms] = useState(false);

  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState(emptyCreateForm);
  const [creating, setCreating] = useState(false);

  const [metaOpen, setMetaOpen] = useState(false);
  const [metaForm, setMetaForm] = useState({ name: "", description: "" });
  const [metaBaseline, setMetaBaseline] = useState({
    name: "",
    description: "",
  });
  const [savingMeta, setSavingMeta] = useState(false);

  const [toggleTarget, setToggleTarget] = useState<RoleRow | null>(null);
  const [toggling, setToggling] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<RoleRow | null>(null);
  const pendingGuardedAction = useRef<(() => void) | null>(null);

  const fetchAll = useCallback(async () => {
    const [roleResult, permRes] = await Promise.all([
      apiGetPaginated<RoleRow>("/api/roles?page=1&pageSize=100"),
      apiFetch("/api/permissions?all=1"),
    ]);
    if (!permRes.ok) throw new Error("permissions");
    const permJson = await permRes.json();
    const permItems: PermissionItem[] = Array.isArray(permJson.data)
      ? permJson.data
      : [];
    return { items: roleResult.items, permItems };
  }, []);

  const loadData = useCallback(
    async (preferRoleId?: number, showLoading = true) => {
      if (showLoading) {
        setLoading(true);
        setLoadError(false);
      }
      try {
        const { items, permItems } = await fetchAll();
        setRoles(items);
        setPermissions(permItems);
        setSelectedId((prev) =>
          pickConfigurableRoleId(items, preferRoleId ?? prev ?? undefined)
        );
      } catch {
        if (showLoading) {
          setLoadError(true);
          toast.error("获取角色或权限目录失败");
        } else {
          toast.error("操作已保存，但列表刷新失败，请重新加载");
        }
      } finally {
        if (showLoading) setLoading(false);
      }
    },
    [fetchAll]
  );

  useEffect(() => {
    let alive = true;
    fetchAll()
      .then(({ items, permItems }) => {
        if (!alive) return;
        setRoles(items);
        setPermissions(permItems);
        setSelectedId((prev) =>
          pickConfigurableRoleId(items, prev ?? undefined)
        );
        setLoadError(false);
      })
      .catch(() => {
        if (!alive) return;
        setLoadError(true);
        toast.error("获取角色或权限目录失败");
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [fetchAll]);

  const configurableRoles = useMemo(
    () => roles.filter((role) => role.code !== "admin"),
    [roles]
  );

  const selectedRole = useMemo(
    () => configurableRoles.find((role) => role.id === selectedId) ?? null,
    [configurableRoles, selectedId]
  );

  const savedCodes = useMemo(
    () =>
      selectedRole
        ? selectedRole.permissions.map((item) => item.permission.code)
        : [],
    [selectedRole]
  );

  const draftCodes = useMemo(
    () =>
      draftState && draftState.roleId === selectedId
        ? draftState.codes
        : savedCodes,
    [draftState, selectedId, savedCodes]
  );

  const dirty =
    selectedRole != null && !sameCodeSet(draftCodes, savedCodes);

  const changedCount = useMemo(() => {
    if (!dirty) return 0;
    const saved = new Set(savedCodes);
    const draft = new Set(draftCodes);
    let diff = 0;
    for (const code of saved) if (!draft.has(code)) diff++;
    for (const code of draft) if (!saved.has(code)) diff++;
    return diff;
  }, [dirty, savedCodes, draftCodes]);

  const guard = useRecordGuard({
    open: true,
    isDirty: dirty,
    onDiscard: () => setDraftState(null),
    onClose: (nextOpen) => {
      if (nextOpen) return;
      const action = pendingGuardedAction.current;
      pendingGuardedAction.current = null;
      action?.();
    },
  });
  const requestGuardedClose = guard.requestClose;

  const runGuarded = useCallback(
    (action: () => void) => {
      if (!dirty) {
        action();
        return;
      }
      pendingGuardedAction.current = action;
      requestGuardedClose(false);
    },
    [dirty, requestGuardedClose]
  );

  useEffect(() => {
    if (!dirty) return;
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [dirty]);

  const setDraftCodes = useCallback(
    (next: string[]) => {
      if (selectedId == null || !canUpdate) return;
      setDraftState({ roleId: selectedId, codes: next });
    },
    [selectedId, canUpdate]
  );

  const handleSelectRole = (role: RoleRow) => {
    if (role.id === selectedId || savingPerms) return;
    runGuarded(() => setSelectedId(role.id));
  };

  const handleBack = () => {
    runGuarded(() => router.push("/settings"));
  };

  const handleOpenCreate = () => {
    if (!canCreate) return;
    runGuarded(() => {
      setCreateForm(emptyCreateForm);
      setCreateOpen(true);
    });
  };

  const handleSavePermissions = async () => {
    if (!selectedRole || !canUpdate) return;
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
      await loadData(selectedRole.id, false);
    } catch {
      toast.error("保存失败，请稍后重试");
    } finally {
      setSavingPerms(false);
    }
  };

  const handleCreateRole = async () => {
    if (!canCreate) return;
    const name = createForm.name.trim();
    if (!name) {
      toast.error("请输入角色名称");
      return;
    }
    const sourceRole = configurableRoles.find(
      (role) => String(role.id) === createForm.copyFromId
    );
    const initialCodes = sourceRole
      ? sourceRole.permissions.map((item) => item.permission.code)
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
      setCreateForm(emptyCreateForm);
      setDraftState(null);
      await loadData(json.data?.id, false);
    } catch {
      toast.error("创建失败，请稍后重试");
    } finally {
      setCreating(false);
    }
  };

  const handleOpenMeta = () => {
    if (!selectedRole || !canUpdate) return;
    const nextForm = {
      name: selectedRole.name,
      description: selectedRole.description ?? "",
    };
    setMetaForm(nextForm);
    setMetaBaseline(nextForm);
    setMetaOpen(true);
  };

  const handleSaveMeta = async () => {
    if (!selectedRole || !canUpdate) return;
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
      await loadData(selectedRole.id, false);
    } catch {
      toast.error("保存失败，请稍后重试");
    } finally {
      setSavingMeta(false);
    }
  };

  const handleToggleActive = async () => {
    if (!toggleTarget || !canUpdate) return;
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
      await loadData(toggleTarget.id, false);
    } catch {
      toast.error("操作失败，请稍后重试");
    } finally {
      setToggling(false);
    }
  };

  const handleDeleteRole = async () => {
    if (!deleteTarget || !canDelete) return;
    try {
      const res = await apiFetch(`/api/roles/${deleteTarget.id}`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "删除失败");
        return;
      }
      toast.success("角色已删除");
      const nextId = configurableRoles.find(
        (role) => role.id !== deleteTarget.id
      )?.id;
      setDeleteTarget(null);
      await loadData(nextId, false);
    } catch {
      toast.error("删除失败，请稍后重试");
    }
  };

  const pageLoading = loading || accessLoading;
  const roleSettingsAvailable =
    canUpdate || (canDelete && selectedRole != null && !selectedRole.isSystem);

  return (
    <PageShell
      variant="panel"
      header={
        <PageHeader
          variant="topbar"
          showBack
          onBack={handleBack}
          backLabel="返回设置首页"
          title="角色权限"
          description="按岗位职责配置角色可以处理的工作范围。"
          actions={
            canCreate ? (
              <SkeuButton onClick={handleOpenCreate}>
                <Plus className="h-4 w-4" />
                新建角色
              </SkeuButton>
            ) : undefined
          }
        />
      }
    >
      <div className="flex min-h-0 flex-1 overflow-hidden rounded-[14px] border border-skeu-border skeu-surface shadow-sk-raised">
        <aside className="flex w-full shrink-0 flex-col border-r border-border bg-muted/20 lg:w-[248px]">
          <div className="flex items-center justify-between px-5 pb-3 pt-5">
            <span className="text-sm font-semibold text-foreground">角色</span>
            <span className="text-xs tabular-nums text-muted-foreground">
              {configurableRoles.length} 个
            </span>
          </div>
          <div className="min-h-0 flex-1 space-y-1 overflow-y-auto px-2.5 pb-4 skeu-scroll">
            {pageLoading ? (
              <div className="space-y-1 px-1" aria-label="正在加载角色">
                {[1, 2, 3, 4, 5].map((item) => (
                  <div
                    key={item}
                    className="h-[58px] animate-pulse rounded-lg bg-muted/60"
                  />
                ))}
              </div>
            ) : (
              configurableRoles.map((role) => {
                const active = role.id === selectedId;
                return (
                  <button
                    key={role.id}
                    type="button"
                    aria-current={active ? "true" : undefined}
                    aria-label={`${role.name}，${role.isActive ? "启用" : "停用"}，${
                      role._count.users > 0
                        ? `${role._count.users} 名用户`
                        : "暂无用户"
                    }`}
                    title={role.name}
                    disabled={savingPerms}
                    onClick={() => handleSelectRole(role)}
                    className={cn(
                      "grid w-full cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 rounded-lg border px-3 py-2.5 text-left transition-colors outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--sk-focus)]",
                      active
                        ? "border-primary/40 bg-primary/10"
                        : "border-transparent hover:bg-muted/60",
                      savingPerms && "cursor-not-allowed opacity-60"
                    )}
                  >
                    <span className="truncate text-sm font-semibold text-foreground">
                      {role.name}
                    </span>
                    <StatusBadge
                      size="sm"
                      status={role.isActive ? "启用" : "停用"}
                      variant={role.isActive ? "success" : "neutral"}
                      className="border-0 bg-transparent px-0 shadow-none"
                    />
                    <span className="col-span-2 text-xs tabular-nums text-muted-foreground">
                      {role._count.users > 0
                        ? `${role._count.users} 名用户`
                        : "暂无用户"}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        <section className="flex min-h-0 min-w-0 flex-1 flex-col bg-card">
          {pageLoading ? (
            <div className="flex-1 p-7" aria-label="正在加载角色权限">
              <div className="h-6 w-40 animate-pulse rounded bg-muted/60" />
              <div className="mt-3 h-4 w-96 max-w-full animate-pulse rounded bg-muted/50" />
              <div className="mt-10 space-y-4">
                {[1, 2, 3, 4, 5, 6].map((item) => (
                  <div
                    key={item}
                    className="h-14 animate-pulse rounded-lg bg-muted/40"
                  />
                ))}
              </div>
            </div>
          ) : loadError ? (
            <EmptyState
              tone="danger"
              title="角色权限加载失败"
              description="请检查网络后重试，已保存配置不会受影响。"
              action={{ label: "重新加载", onClick: () => void loadData() }}
              className="m-auto"
            />
          ) : !selectedRole ? (
            <EmptyState
              title="暂无可配置角色"
              description="系统管理员不可配置，请新建岗位角色。"
              action={
                canCreate
                  ? { label: "新建角色", onClick: handleOpenCreate }
                  : undefined
              }
              className="m-auto"
            />
          ) : (
            <>
              <header className="flex flex-wrap items-start justify-between gap-4 border-b border-border px-5 py-5 sm:px-7">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h2
                      className="min-w-0 max-w-full truncate text-lg font-bold text-foreground"
                      title={selectedRole.name}
                    >
                      {selectedRole.name}
                    </h2>
                    <StatusBadge
                      status={selectedRole.isActive ? "启用" : "停用"}
                      variant={selectedRole.isActive ? "success" : "neutral"}
                    />
                    {readOnly ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-border bg-muted/40 px-2 py-0.5 text-xs text-muted-foreground">
                        <LockKeyhole aria-hidden className="h-3 w-3" />
                        只读
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-1.5 max-w-2xl break-words text-sm leading-6 text-muted-foreground">
                    {selectedRole.description || "暂未填写岗位说明"}
                  </p>
                </div>
                {roleSettingsAvailable ? (
                  <DropdownMenu>
                    <DropdownMenuTrigger
                      render={
                        <SkeuButton
                          variant="outline"
                          size="icon-sm"
                          aria-label="角色设置"
                          title="角色设置"
                        >
                          <MoreHorizontal className="h-4 w-4" />
                        </SkeuButton>
                      }
                    />
                    <DropdownMenuContent align="end" className="w-44">
                      {canUpdate ? (
                        <>
                          <DropdownMenuItem
                            className="gap-2"
                            onClick={handleOpenMeta}
                          >
                            <Pencil className="h-4 w-4" />
                            编辑角色信息
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            className="gap-2"
                            onClick={() => setToggleTarget(selectedRole)}
                          >
                            {selectedRole.isActive ? (
                              <PowerOff className="h-4 w-4" />
                            ) : (
                              <Power className="h-4 w-4" />
                            )}
                            {selectedRole.isActive ? "停用角色" : "启用角色"}
                          </DropdownMenuItem>
                        </>
                      ) : null}
                      {canUpdate && canDelete && !selectedRole.isSystem ? (
                        <DropdownMenuSeparator />
                      ) : null}
                      {canDelete && !selectedRole.isSystem ? (
                        <DropdownMenuItem
                          variant="destructive"
                          className="gap-2"
                          onClick={() =>
                            runGuarded(() => setDeleteTarget(selectedRole))
                          }
                        >
                          <Trash2 className="h-4 w-4" />
                          删除角色
                        </DropdownMenuItem>
                      ) : null}
                    </DropdownMenuContent>
                  </DropdownMenu>
                ) : null}
              </header>

              <div
                role="region"
                aria-label="权限职责配置"
                className="min-h-0 flex-1 overflow-y-auto px-5 py-6 skeu-scroll sm:px-7"
              >
                <div className="mx-auto w-full max-w-[1120px]">
                  <div className="mb-4 flex items-end justify-between gap-4">
                    <div>
                      <h3 className="text-[15px] font-semibold text-foreground">
                        工作职责
                      </h3>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {readOnly
                          ? "当前为只读查看，权限配置由具备编辑权限的用户维护。"
                          : "展开需要调整的工作范围，再配置具体权限。"}
                      </p>
                    </div>
                    <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                      {selectedRole._count.users > 0
                        ? `已分配给 ${selectedRole._count.users} 名用户`
                        : "暂未分配用户"}
                    </span>
                  </div>

                  <RolePermissionEditor
                    key={selectedRole.id}
                    permissions={permissions}
                    selectedCodes={draftCodes}
                    onChange={setDraftCodes}
                    readOnly={readOnly}
                  />
                </div>
              </div>

              {canUpdate ? (
                <footer
                  aria-label="权限保存操作"
                  aria-busy={savingPerms}
                  className={cn(
                    "flex min-h-[64px] shrink-0 flex-wrap items-center justify-between gap-3 border-t bg-card px-5 py-3 sm:px-7",
                    dirty ? "border-border" : "border-transparent"
                  )}
                >
                  {dirty ? (
                    <div
                      aria-live="polite"
                      className="flex items-center gap-2 text-[13px] text-muted-foreground"
                    >
                      <span
                        className="h-1.5 w-1.5 rounded-full bg-primary"
                        aria-hidden
                      />
                      <span>有 {changedCount} 项权限尚未保存</span>
                    </div>
                  ) : (
                    <span />
                  )}
                  {dirty ? (
                    <div className="flex items-center gap-2">
                      <SkeuButton
                        variant="outline"
                        size="sm"
                        disabled={savingPerms}
                        onClick={() => setDraftState(null)}
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        还原
                      </SkeuButton>
                      <SkeuButton
                        size="sm"
                        disabled={savingPerms}
                        onClick={handleSavePermissions}
                      >
                        {savingPerms ? (
                          <Loader2
                            aria-hidden
                            className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none"
                          />
                        ) : (
                          <Save className="h-3.5 w-3.5" />
                        )}
                        {savingPerms ? "保存中..." : "保存更改"}
                      </SkeuButton>
                    </div>
                  ) : null}
                </footer>
              ) : null}
            </>
          )}
        </section>
      </div>

      <RecordDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        mode="create"
        title="新建角色"
        onCancel={() => setCreateOpen(false)}
        onSubmit={handleCreateRole}
        dirty={isRecordDirty(createForm, emptyCreateForm)}
        submitting={creating}
        submitLabel="创建并配置权限"
        entityLabel="角色"
      >
        <SimpleForm>
          <FormField id="create-role-name" label="角色名称" required>
            <Input
              value={createForm.name}
              onChange={(event) =>
                setCreateForm({ ...createForm, name: event.target.value })
              }
              placeholder="例如：切配主管、财务对账"
              maxLength={50}
            />
          </FormField>
          <FormField id="create-role-desc" label="岗位说明">
            <Input
              value={createForm.description}
              onChange={(event) =>
                setCreateForm({ ...createForm, description: event.target.value })
              }
              placeholder="选填：简要说明职责范围"
              maxLength={200}
            />
          </FormField>
          <FormField
            id="create-role-copy"
            label="从相近岗位开始"
            hint="选填：复用相近岗位的权限作为起点，创建后仍可逐项调整"
          >
            <SelectField
              value={createForm.copyFromId}
              onChange={(value) =>
                setCreateForm({ ...createForm, copyFromId: value })
              }
              placeholder="不复制（默认最小权限）"
              ariaLabel="从相近岗位开始"
              options={[
                { value: "", label: "不复制（默认最小权限）" },
                ...configurableRoles
                  .filter((role) => role.isActive)
                  .map((role) => ({
                    value: String(role.id),
                    label: role.name,
                  })),
              ]}
            />
          </FormField>
        </SimpleForm>
      </RecordDialog>

      <RecordDialog
        open={metaOpen}
        onOpenChange={setMetaOpen}
        mode="edit"
        title="编辑角色信息"
        onCancel={() => setMetaOpen(false)}
        onSubmit={handleSaveMeta}
        dirty={isRecordDirty(metaForm, metaBaseline)}
        submitting={savingMeta}
        entityLabel="角色"
      >
        <SimpleForm>
          <FormField id="meta-role-name" label="角色名称" required>
            <Input
              value={metaForm.name}
              onChange={(event) =>
                setMetaForm({ ...metaForm, name: event.target.value })
              }
              maxLength={50}
            />
          </FormField>
          <FormField id="meta-role-desc" label="岗位说明">
            <Input
              value={metaForm.description}
              onChange={(event) =>
                setMetaForm({ ...metaForm, description: event.target.value })
              }
              maxLength={200}
            />
          </FormField>
        </SimpleForm>
      </RecordDialog>

      <Dialog
        open={toggleTarget !== null}
        onOpenChange={(open) => !open && setToggleTarget(null)}
      >
        <AppDialogContent size="compact">
          <DialogHeader>
            <DialogTitle>
              {toggleTarget?.isActive ? "确认停用角色" : "确认启用角色"}
            </DialogTitle>
            <DialogDescription>
              {toggleTarget?.isActive
                ? toggleTarget._count.users > 0
                  ? `该角色仍被 ${toggleTarget._count.users} 名用户使用，请先调整用户角色后再停用。`
                  : `停用「${toggleTarget.name}」后，绑定用户将无法继续使用该角色权限。`
                : `启用后，绑定「${toggleTarget?.name ?? ""}」的用户将恢复对应权限。`}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <SkeuButton variant="outline" onClick={() => setToggleTarget(null)}>
              取消
            </SkeuButton>
            <SkeuButton
              disabled={
                toggling ||
                (toggleTarget?.isActive === true &&
                  toggleTarget._count.users > 0)
              }
              onClick={handleToggleActive}
            >
              {toggling ? "处理中..." : "确认"}
            </SkeuButton>
          </DialogFooter>
        </AppDialogContent>
      </Dialog>

      <DeleteConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="确认删除角色"
        message={`确定删除角色「${deleteTarget?.name ?? ""}」吗？删除后不可恢复。`}
        onConfirm={handleDeleteRole}
      />

      <DiscardChangesDialog
        open={guard.discardOpen}
        onOpenChange={(open) => {
          if (open) return;
          pendingGuardedAction.current = null;
          guard.cancelDiscard();
        }}
        entityLabel="角色权限"
        onDiscard={guard.discardAndClose}
      />
    </PageShell>
  );
}
