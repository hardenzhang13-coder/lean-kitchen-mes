"use client";

import { useEffect, useState } from "react";
import { Copy, Power, PowerOff, ShieldOff } from "lucide-react";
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
};

type UserOption = { id: number; username: string; name: string | null; isActive: boolean };
type CredentialAction = "activate" | "deactivate" | "revoke";

const emptyForm = { name: "", userId: "", expiresAt: "" };

function displayUser(user: UserOption | AgentCredential["user"]) {
  return user.name ? `${user.name}（${user.username}）` : user.username;
}

export default function AgentSettingsPage() {
  const [users, setUsers] = useState<UserOption[]>([]);
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [submitting, setSubmitting] = useState(false);
  const [issuedToken, setIssuedToken] = useState<string | null>(null);
  const [actionTarget, setActionTarget] = useState<{ credential: AgentCredential; action: CredentialAction } | null>(null);
  const [actionLoading, setActionLoading] = useState(false);

  useEffect(() => {
    let alive = true;
    apiGetPaginated<UserOption>("/api/users?page=1&pageSize=100")
      .then((result) => {
        if (alive) setUsers(result.items.filter((user) => user.isActive));
      })
      .catch(() => {
        if (alive) toast.error("获取用户列表失败");
      });
    return () => {
      alive = false;
    };
  }, []);

  const handleCreate = async (refresh: () => void) => {
    if (!form.name.trim() || !form.userId) {
      toast.error("请填写凭证名称并选择绑定用户");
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
        },
      });
      const json = await response.json();
      if (!response.ok) {
        toast.error(json.error || "签发失败");
        return;
      }
      setIssuedToken(json.data.token as string);
      setCreateOpen(false);
      setForm(emptyForm);
      refresh();
    } catch {
      toast.error("签发失败，请稍后重试");
    } finally {
      setSubmitting(false);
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
      description="连接 AI 助手管理食材、调味品和香料，写入操作记录在绑定用户名下"
      entityLabel="Agent 凭证"
      listUrl="/api/agent/credentials?page=1&pageSize=100"
      createLabel="签发令牌"
      onCreate={() => setCreateOpen(true)}
      actionsWidth="w-[220px]"
      columns={[
        {
          header: "名称",
          className: "w-[160px]",
          cell: (row) => <span className="font-semibold">{row.name}</span>,
        },
        {
          header: "绑定用户",
          className: "w-[180px]",
          cell: (row) => displayUser(row.user),
        },
        {
          header: "令牌前缀",
          className: "w-[150px]",
          cell: (row) => <span className="font-mono text-xs">{row.tokenPrefix}…</span>,
        },
        {
          header: "状态",
          className: "w-[100px]",
          cell: (row) => (
            <StatusBadge
              status={row.isActive ? "启用中" : "已停用"}
              variant={row.isActive ? "success" : "neutral"}
            />
          ),
        },
        {
          header: "到期时间",
          className: "w-[120px]",
          cell: (row) => row.expiresAt ? formatDate(row.expiresAt) : <EmptyValue />,
        },
        {
          header: "最近使用",
          className: "w-[120px]",
          cell: (row) => row.lastUsedAt ? formatDate(row.lastUsedAt) : <EmptyValue />,
        },
      ]}
      rowActions={(row) => (
        <>
          {row.isActive ? (
            <>
              <SkeuActionButton
                label="吊销"
                tone="danger"
                icon={<ShieldOff className="h-3.5 w-3.5" />}
                onClick={(event) => {
                  event.stopPropagation();
                  setActionTarget({ credential: row, action: "revoke" });
                }}
              />
              <SkeuActionButton
                label="停用"
                tone="warn"
                icon={<PowerOff className="h-3.5 w-3.5" />}
                onClick={(event) => {
                  event.stopPropagation();
                  setActionTarget({ credential: row, action: "deactivate" });
                }}
              />
            </>
          ) : (
            <SkeuActionButton
              label="启用"
              tone="ok"
              icon={<Power className="h-3.5 w-3.5" />}
              onClick={(event) => {
                event.stopPropagation();
                setActionTarget({ credential: row, action: "activate" });
              }}
            />
          )}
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
          >
            <SimpleForm>
              <FormField id="agent-name" label="凭证名称" required>
                <Input
                  value={form.name}
                  onChange={(event) => setForm({ ...form, name: event.target.value })}
                  placeholder="如 WorkBuddy / 张浩"
                  maxLength={50}
                />
              </FormField>
              <FormField id="agent-user" label="绑定用户" required>
                <SelectField
                  value={form.userId}
                  onChange={(value) => setForm({ ...form, userId: value })}
                  options={users.map((user) => ({ value: String(user.id), label: displayUser(user) }))}
                  placeholder="请选择绑定用户"
                />
              </FormField>
              <FormField
                id="agent-expires"
                label="到期时间"
                hint="留空表示长期有效；临时接入可设置到期日，到期后令牌自动失效。"
              >
                <DatePicker
                  value={form.expiresAt}
                  onChange={(value) => setForm({ ...form, expiresAt: value })}
                  placeholder="留空表示长期有效"
                  clearable
                />
              </FormField>
            </SimpleForm>
          </RecordDialog>

          <Dialog open={issuedToken !== null} onOpenChange={(open) => !open && setIssuedToken(null)}>
            <AppDialogContent size="form">
              <DialogHeader>
                <DialogTitle>令牌已签发</DialogTitle>
                <DialogDescription>
                  明文令牌只显示这一次。请立即复制并配置到外部 Agent，关闭后无法再次查看。
                </DialogDescription>
              </DialogHeader>
              <div className="flex items-center gap-2">
                <input
                  key={issuedToken}
                  readOnly
                  value={issuedToken ?? ""}
                  onFocus={(event) => event.currentTarget.select()}
                  className="skeu-input h-11 w-full min-w-0 rounded-md border border-input bg-input/50 px-3 font-mono text-sm outline-none"
                />
                <SkeuButton
                  variant="outline"
                  onClick={async () => {
                    await navigator.clipboard.writeText(issuedToken ?? "");
                    toast.success("令牌已复制");
                  }}
                >
                  <Copy className="mr-2 h-4 w-4" />
                  复制
                </SkeuButton>
              </div>
              <DialogFooter>
                <SkeuButton onClick={() => setIssuedToken(null)}>我已保存</SkeuButton>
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
