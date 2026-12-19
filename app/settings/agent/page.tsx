"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Copy, Power, PowerOff, Settings2, ShieldOff } from "lucide-react";
import { Input } from "@/app/components/ui/form-controls";
import { DatePicker } from "@/app/components/ui/date-picker";
import { FormField } from "@/app/components/ui/form-field";
import { SelectField } from "@/app/components/ui/select-field";
import { SkeuActionButton } from "@/app/components/ui/skeu-row-action";
import { SkeuButton } from "@/app/components/ui/skeu-button";
import { SimpleListPage } from "@/app/components/ui/simple-list-page";
import { RecordDialog, SimpleForm } from "@/app/components/ui/record-dialog";
import { StatusBadge } from "@/app/components/ui/status-badge";
import { EmptyValue } from "@/app/components/ui/empty-value";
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
import { formatDate } from "@/lib/shared/date-format";
import { toast } from "sonner";

type AgentCredential = {
  id: number;
  name: string;
  tokenPrefix: string;
  userId: number;
  isActive: boolean;
  expiresAt: string | null;
  lastUsedAt: string | null;
  revokedAt: string | null;
  createdAt: string;
  user: { id: number; username: string; name: string | null };
  permissions: Array<{ permission: { code: string } }>;
};

type UserOption = {
  id: number;
  username: string;
  name: string | null;
  isActive: boolean;
  roleId: number | null;
};
type RoleOption = {
  id: number;
  isActive: boolean;
  permissions: Array<{ permission: { code: string } }>;
};
type CredentialAction = "activate" | "deactivate" | "revoke";

/** 当前 MCP 端点已接入工具消费的权限码 */
const ACTIVE_MCP_PERMISSIONS = new Set([
  "ingredient.view",
  "ingredient.create",
  "ingredient.update",
  "ingredient_category.view",
  "ingredient_type.view",
]);

const emptyForm = { name: "", userId: "", expiresAt: "", permissionCodes: [] as string[] };

function displayUser(user: UserOption | AgentCredential["user"]) {
  return user.name ? `${user.name}（${user.username}）` : user.username;
}

export default function AgentSettingsPage() {
  const [users, setUsers] = useState<UserOption[]>([]);
  const [roles, setRoles] = useState<RoleOption[]>([]);
  const [permissions, setPermissions] = useState<PermissionItem[]>([]);
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [submitting, setSubmitting] = useState(false);
  const [issuedToken, setIssuedToken] = useState<string | null>(null);
  const [copyFailed, setCopyFailed] = useState(false);
  const tokenInputRef = useRef<HTMLInputElement>(null);
  const [actionTarget, setActionTarget] = useState<{ credential: AgentCredential; action: CredentialAction } | null>(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [scopeTarget, setScopeTarget] = useState<AgentCredential | null>(null);
  const [scopeCodes, setScopeCodes] = useState<string[]>([]);
  const [scopeLoading, setScopeLoading] = useState(false);

  useEffect(() => {
    let alive = true;
    Promise.all([
      apiGetPaginated<UserOption>("/api/users?page=1&pageSize=100"),
      apiGetPaginated<RoleOption>("/api/roles?page=1&pageSize=100"),
      apiFetch("/api/permissions?all=1").then(async (res) => {
        if (!res.ok) throw new Error("permissions");
        const json = await res.json();
        return Array.isArray(json.data) ? (json.data as PermissionItem[]) : [];
      }),
    ])
      .then(([userResult, roleResult, permissionItems]) => {
        if (!alive) return;
        setUsers(userResult.items.filter((user) => user.isActive));
        setRoles(roleResult.items);
        setPermissions(permissionItems);
      })
      .catch(() => {
        if (alive) toast.error("获取用户、角色或权限目录失败");
      });
    return () => { alive = false; };
  }, []);

  const rolePermissionsById = useMemo(() => {
    const map = new Map<number, Set<string>>();
    for (const role of roles) {
      map.set(
        role.id,
        new Set(role.isActive ? role.permissions.map((item) => item.permission.code) : [])
      );
    }
    return map;
  }, [roles]);

  const userPermissionSet = useMemo(() => {
    return (userId: number | string) => {
      const id = Number(userId);
      if (!id) return null;
      const target = users.find((u) => u.id === id);
      if (!target || target.roleId == null) return new Set<string>();
      return rolePermissionsById.get(target.roleId) ?? new Set<string>();
    };
  }, [users, rolePermissionsById]);

  const createAllowedPermissions = useMemo(() => {
    const allowed = userPermissionSet(form.userId);
    return allowed ? permissions.filter((item) => allowed.has(item.code)) : [];
  }, [form.userId, permissions, userPermissionSet]);

  const scopeAllowedSet = useMemo(
    () => (scopeTarget ? userPermissionSet(scopeTarget.userId) : null),
    [scopeTarget, userPermissionSet]
  );
  const scopeAllowedPermissions = useMemo(
    () => (scopeAllowedSet ? permissions.filter((item) => scopeAllowedSet.has(item.code)) : permissions),
    [permissions, scopeAllowedSet]
  );
  const staleScopeCodes = useMemo(
    () => (scopeAllowedSet ? scopeCodes.filter((code) => !scopeAllowedSet.has(code)) : []),
    [scopeCodes, scopeAllowedSet]
  );

  const handleCreate = async (refresh: () => void) => {
    if (!form.name.trim() || !form.userId || form.permissionCodes.length === 0) {
      toast.error("请填写凭证名称、选择绑定用户并配置 Agent 权限");
      return;
    }
    setSubmitting(true);
    try {
      const response = await apiFetch("/api/agent/credentials", {
        method: "POST",
        body: {
          name: form.name.trim(),
          userId: Number(form.userId),
          expiresAt: form.expiresAt ? new Date(`${form.expiresAt}T23:59:59`).toISOString() : undefined,
          permissionCodes: form.permissionCodes,
        },
      });
      const json = await response.json();
      if (!response.ok) {
        toast.error(json.error || "签发失败");
        return;
      }
      setIssuedToken(json.data.token as string);
      setCopyFailed(false);
      setCreateOpen(false);
      setForm(emptyForm);
      refresh();
    } catch {
      toast.error("签发失败，请稍后重试");
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateScope = async (refresh: () => void) => {
    if (!scopeTarget) return;
    const validCodes = scopeAllowedSet
      ? scopeCodes.filter((code) => scopeAllowedSet.has(code))
      : scopeCodes;
    if (validCodes.length === 0) {
      toast.error("至少保留一项绑定用户拥有的有效权限");
      return;
    }
    setScopeLoading(true);
    try {
      const response = await apiFetch(`/api/agent/credentials/${scopeTarget.id}`, {
        method: "PATCH",
        body: { action: "update_scope", permissionCodes: validCodes },
      });
      const json = await response.json();
      if (!response.ok) {
        toast.error(json.error || "作用域更新失败");
        return;
      }
      toast.success("Agent 作用域已更新");
      setScopeTarget(null);
      refresh();
    } catch {
      toast.error("作用域更新失败，请稍后重试");
    } finally {
      setScopeLoading(false);
    }
  };

  const closeIssuedToken = () => {
    setIssuedToken(null);
    setCopyFailed(false);
  };

  const handleCopyToken = async () => {
    if (!issuedToken) return;
    try {
      if (!navigator.clipboard?.writeText) throw new Error("Clipboard API unavailable");
      await navigator.clipboard.writeText(issuedToken);
      setCopyFailed(false);
      toast.success("令牌已复制");
    } catch {
      setCopyFailed(true);
      tokenInputRef.current?.focus();
      tokenInputRef.current?.select();
      toast.error("自动复制失败，令牌已选中，请使用系统复制快捷键");
    }
  };

  const handleAction = async (refresh: () => void) => {
    if (!actionTarget) return;
    setActionLoading(true);
    try {
      const response = await apiFetch(`/api/agent/credentials/${actionTarget.credential.id}`, {
        method: "PATCH",
        body: { action: actionTarget.action },
      });
      const json = await response.json();
      if (!response.ok) {
        toast.error(json.error || "操作失败");
        return;
      }
      toast.success(actionTarget.action === "activate" ? "已启用" : actionTarget.action === "deactivate" ? "已停用" : "已吊销");
      setActionTarget(null);
      refresh();
    } catch {
      toast.error("操作失败，请稍后重试");
    } finally {
      setActionLoading(false);
    }
  };

  return (
    <SimpleListPage<AgentCredential>
      title="Agent 接入"
      description="连接外部 AI 助手，按「绑定用户权限 ∩ 令牌作用域」控制调用范围"
      entityLabel="Agent 令牌"
      listUrl="/api/agent/credentials?page=1&pageSize=100"
      createLabel="签发令牌"
      onCreate={() => {
        setForm(emptyForm);
        setCreateOpen(true);
      }}
      searchIn={(row) => [row.name, row.tokenPrefix, row.user.username, row.user.name]}
      columns={[
        { header: "凭证名称", className: "w-[180px]", cell: (row) => <span className="font-semibold">{row.name}</span> },
        { header: "前缀", className: "w-[150px]", cell: (row) => <span className="font-mono text-xs">{row.tokenPrefix}</span> },
        { header: "绑定用户", className: "w-[180px]", cell: (row) => displayUser(row.user) },
        {
          header: "状态",
          className: "w-[100px]",
          cell: (row) => <StatusBadge status={row.isActive ? "启用" : "停用"} variant={row.isActive ? "success" : "neutral"} />,
        },
        {
          header: "到期时间",
          className: "w-[120px]",
          cell: (row) => row.expiresAt ? formatDate(row.expiresAt) : <span className="text-muted-foreground">长期有效</span>,
        },
        {
          header: "最近使用",
          className: "w-[120px]",
          cell: (row) => row.lastUsedAt ? formatDate(row.lastUsedAt) : <EmptyValue />,
        },
        {
          header: "作用域",
          className: "w-[100px]",
          cell: (row) => `${row.permissions.length} 项`,
        },
      ]}
      rowActions={(row) => (
        <>
          <SkeuActionButton
            label="作用域"
            icon={<Settings2 className="h-3.5 w-3.5" />}
            onClick={(event) => {
              event.stopPropagation();
              setScopeTarget(row);
              setScopeCodes(row.permissions.map((item) => item.permission.code));
            }}
          />
          {row.isActive ? (
            <SkeuActionButton
              label="停用"
              icon={<PowerOff className="h-3.5 w-3.5" />}
              onClick={(event) => {
                event.stopPropagation();
                setActionTarget({ credential: row, action: "deactivate" });
              }}
            />
          ) : (
            <SkeuActionButton
              label="启用"
              icon={<Power className="h-3.5 w-3.5" />}
              onClick={(event) => {
                event.stopPropagation();
                setActionTarget({ credential: row, action: "activate" });
              }}
            />
          )}
          <SkeuActionButton
            label="吊销"
            tone="danger"
            icon={<ShieldOff className="h-3.5 w-3.5" />}
            onClick={(event) => {
              event.stopPropagation();
              setActionTarget({ credential: row, action: "revoke" });
            }}
          />
        </>
      )}
    >
      {({ refresh }) => (
        <>
          <RecordDialog
            open={createOpen}
            onOpenChange={setCreateOpen}
            mode="create"
            title="签发 Agent 令牌"
            onCancel={() => setCreateOpen(false)}
            onSubmit={() => handleCreate(refresh)}
            submitting={submitting}
            entityLabel="Agent 令牌"
            size="workbench"
            className="max-h-[90dvh] overflow-y-auto"
          >
            <SimpleForm>
              <div className="grid gap-4 md:grid-cols-3">
                <FormField id="agent-name" label="凭证名称" required>
                  <Input
                    value={form.name}
                    onChange={(event) => setForm({ ...form, name: event.target.value })}
                    placeholder="例如：WorkBuddy 原料助手"
                    maxLength={50}
                  />
                </FormField>
                <FormField id="agent-user" label="绑定用户" required hint="操作记在该用户名下">
                  <SelectField
                    value={form.userId}
                    onChange={(value) => {
                      const allowed = userPermissionSet(value);
                      setForm({
                        ...form,
                        userId: value,
                        permissionCodes: allowed
                          ? form.permissionCodes.filter((code) => allowed.has(code))
                          : form.permissionCodes,
                      });
                    }}
                    options={users.map((user) => ({ value: String(user.id), label: displayUser(user) }))}
                    placeholder="请选择绑定用户"
                  />
                </FormField>
                <FormField id="agent-expires" label="到期时间" hint="留空长期有效">
                  <DatePicker
                    value={form.expiresAt}
                    onChange={(value) => setForm({ ...form, expiresAt: value })}
                    placeholder="留空为长期有效"
                    clearable
                  />
                </FormField>
              </div>
              <FormField label="Agent 权限范围" required hint="仅展示所选绑定用户拥有的权限；实际权限取两者交集">
                {!form.userId ? (
                  <p className="rounded-[10px] border border-dashed border-border bg-[#faf7f2] p-4 text-sm text-muted-foreground">
                    请先选择绑定用户，再在下方权限矩阵中勾选允许调用的范围。
                  </p>
                ) : (
                  <PermissionMatrix
                    permissions={createAllowedPermissions}
                    selectedCodes={form.permissionCodes}
                    onChange={(next) => setForm({ ...form, permissionCodes: next })}
                    highlightCodes={ACTIVE_MCP_PERMISSIONS}
                    highlightLabel="当前 MCP 工具可用"
                    compact
                  />
                )}
              </FormField>
            </SimpleForm>
          </RecordDialog>

          <Dialog open={scopeTarget !== null} onOpenChange={(open) => !open && setScopeTarget(null)}>
            <AppDialogContent size="workbench">
              <DialogHeader>
                <DialogTitle>配置 Agent 作用域</DialogTitle>
                <DialogDescription>
                  {scopeTarget?.name}：仅展示绑定用户当前拥有的权限，保存后立即生效。
                </DialogDescription>
              </DialogHeader>
              {staleScopeCodes.length > 0 && (
                <p className="rounded-[8px] border border-primary/30 bg-[#fff5ee] px-3 py-2 text-xs text-foreground">
                  检测到绑定用户已失去 {staleScopeCodes.length} 项原授权（{staleScopeCodes.join(", ")}），保存后将自动移除。
                </p>
              )}
              <PermissionMatrix
                permissions={scopeAllowedPermissions}
                selectedCodes={scopeCodes}
                onChange={setScopeCodes}
                highlightCodes={ACTIVE_MCP_PERMISSIONS}
                highlightLabel="当前 MCP 工具可用"
                compact
              />
              <DialogFooter>
                <SkeuButton variant="outline" onClick={() => setScopeTarget(null)}>取消</SkeuButton>
                <SkeuButton
                  disabled={scopeLoading || scopeCodes.length === 0}
                  onClick={() => handleUpdateScope(refresh)}
                >
                  {scopeLoading ? "保存中..." : "保存"}
                </SkeuButton>
              </DialogFooter>
            </AppDialogContent>
          </Dialog>

          <Dialog open={issuedToken !== null} onOpenChange={(open) => !open && closeIssuedToken()}>
            <AppDialogContent size="form">
              <DialogHeader>
                <DialogTitle>令牌已签发</DialogTitle>
                <DialogDescription>
                  明文令牌只显示这一次。请立即复制并配置到外部 Agent，关闭后无法再次查看。
                </DialogDescription>
              </DialogHeader>
              <div className="flex items-center gap-2">
                <input
                  ref={tokenInputRef}
                  key={issuedToken}
                  aria-label="Agent 令牌"
                  readOnly
                  value={issuedToken ?? ""}
                  onFocus={(event) => event.currentTarget.select()}
                  className="skeu-input h-11 w-full min-w-0 rounded-md border border-input bg-input/50 px-3 font-mono text-sm outline-none"
                />
                <SkeuButton variant="outline" onClick={handleCopyToken}>
                  <Copy className="mr-2 h-4 w-4" />
                  复制
                </SkeuButton>
              </div>
              {copyFailed && (
                <p className="text-sm text-destructive" role="alert">
                  自动复制失败，令牌已选中，请使用系统复制快捷键。
                </p>
              )}
              <DialogFooter>
                <SkeuButton onClick={closeIssuedToken}>我已保存</SkeuButton>
              </DialogFooter>
            </AppDialogContent>
          </Dialog>

          <Dialog open={actionTarget !== null} onOpenChange={(open) => !open && setActionTarget(null)}>
            <AppDialogContent size="compact">
              <DialogHeader>
                <DialogTitle>
                  {actionTarget?.action === "revoke" ? "确认吊销令牌" : actionTarget?.action === "deactivate" ? "确认停用令牌" : "确认启用令牌"}
                </DialogTitle>
                <DialogDescription>
                  {actionTarget?.action === "revoke"
                    ? "吊销后令牌立即失效，且不可恢复。"
                    : actionTarget?.action === "deactivate"
                      ? "停用后令牌立即失效，可以重新启用。"
                      : "启用后令牌将立即恢复访问。"}
                </DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <SkeuButton variant="outline" onClick={() => setActionTarget(null)}>取消</SkeuButton>
                <SkeuButton
                  variant={actionTarget?.action === "revoke" ? "danger" : "primary"}
                  disabled={actionLoading}
                  onClick={() => handleAction(refresh)}
                >
                  {actionLoading ? "处理中..." : "确认"}
                </SkeuButton>
              </DialogFooter>
            </AppDialogContent>
          </Dialog>
        </>
      )}
    </SimpleListPage>
  );
}
