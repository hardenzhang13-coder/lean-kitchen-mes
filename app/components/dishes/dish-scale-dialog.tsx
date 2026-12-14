"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import {
  Dialog,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { AppDialogContent } from "@/app/components/ui/app-dialog";
import { SkeuButton } from "@/app/components/ui/skeu-button";
import { SkeuChipTag } from "@/app/components/ui/skeu-chip";
import { Input } from "@/app/components/ui/form-controls";
import { LoadingState } from "@/app/components/ui/loading-state";
import { PortionTag } from "@/app/components/ui/portion-tag";
import type { DishDetail } from "@/app/components/dish-form/types";
import {
  LEGACY_PORTION_OPTIONS,
  portionScaleFactor,
  toPortionOption,
} from "@/lib/shared/portion-scale";
import { usePortionProfiles } from "@/lib/client/use-portion-profiles";
import { syncNamePackageSpec } from "@/lib/shared/name-utils";
import { cn } from "@/lib/shared/utils";
import type {
  DishScalePlan,
  DishScaleSpecPlan,
} from "@/lib/shared/dish-scale";
import { toast } from "sonner";
import { apiFetch } from "@/lib/client/api";

type EditSpec = {
  name: string;
  packageSpec: string;
  yieldRate: string;
  processingFeePerJin: string;
  grossMarginRate: string;
};

type DishScaleDialogProps = {
  dish: DishDetail;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: (dish: DishDetail) => void;
};

function specKey(spec: { kind: string; sourceNetIngId: number }): string {
  return `${spec.kind}:${spec.sourceNetIngId}`;
}

function buildEdits(plan: DishScalePlan): Record<string, EditSpec> {
  const next: Record<string, EditSpec> = {};
  for (const item of [...plan.net, ...plan.minor]) {
    if (item.status !== "missing") continue;
    next[specKey(item)] = {
      name: item.proposal.name,
      packageSpec: String(item.proposal.packageSpec),
      yieldRate: String(item.proposal.yieldRate),
      processingFeePerJin:
        item.proposal.processingFeePerJin != null
          ? String(item.proposal.processingFeePerJin)
          : "",
      grossMarginRate:
        item.proposal.grossMarginRate != null
          ? String(item.proposal.grossMarginRate)
          : "",
    };
  }
  return next;
}

function isEditValid(edit: EditSpec | undefined): boolean {
  if (!edit) return false;
  if (!edit.name.trim()) return false;
  const packageSpec = Number(edit.packageSpec);
  if (!Number.isFinite(packageSpec) || packageSpec <= 0) return false;
  if (Math.abs(packageSpec * 100 - Math.round(packageSpec * 100)) > 1e-8) return false;
  const yieldRate = Number(edit.yieldRate);
  if (!(yieldRate > 0) || yieldRate > 500) return false;
  const fee = edit.processingFeePerJin.trim();
  if (fee !== "" && (Number.isNaN(Number(fee)) || Number(fee) < 0)) {
    return false;
  }
  const margin = edit.grossMarginRate.trim();
  if (
    margin !== "" &&
    (Number.isNaN(Number(margin)) || Number(margin) < 0 || Number(margin) > 95)
  ) {
    return false;
  }
  return true;
}

export function DishScaleDialog({
  dish,
  open,
  onOpenChange,
  onSuccess,
}: DishScaleDialogProps) {
  // 目标份量选项唯一来源：份量档案（设置模块），排除源份量。
  // 档案加载中不渲染选项（避免出现档案外的历史兜底选中项）；接口失败才降级历史兜底。
  const { profiles, error: profilesError } = usePortionProfiles();
  const portionOptions = useMemo(
    () =>
      profiles
        ? profiles.filter((p) => p.portion !== dish.portion).map(toPortionOption)
        : profilesError
          ? Object.values(LEGACY_PORTION_OPTIONS).filter(
              (option) => option.value !== dish.portion
            )
          : [],
    [profiles, profilesError, dish.portion]
  );
  const defaultPortion = portionOptions[0]?.value ?? "";
  const [portion, setPortion] = useState(defaultPortion);
  const [plan, setPlan] = useState<DishScalePlan | null>(null);
  const [edits, setEdits] = useState<Record<string, EditSpec>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const loadPreview = useCallback(
    async (targetPortion: string) => {
      if (!targetPortion) return;
      setLoading(true);
      setError(null);
      try {
        const res = await apiFetch(`/api/dishes/${dish.id}/scale/preview`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ portion: targetPortion }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data.error || "获取转化预览失败");
        }
        const nextPlan = data.data as DishScalePlan;
        setPlan(nextPlan);
        setEdits(buildEdits(nextPlan));
      } catch (err) {
        setPlan(null);
        setError(err instanceof Error ? err.message : "获取转化预览失败");
      } finally {
        setLoading(false);
      }
    },
    [dish.id]
  );

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (!open || !portion) return;
    void loadPreview(portion);
  }, [open, portion, loadPreview]);

  // 份量档案异步到达后补齐初始目标份量（首渲染时档案可能尚未加载）；
  // 已选目标不在档案中（如首渲染时的历史兜底值）时回退到默认目标
  useEffect(() => {
    if (!open) return;
    if (!portion) {
      if (defaultPortion) setPortion(defaultPortion);
      return;
    }
    if (profiles && !profiles.some((p) => p.portion === portion)) {
      setPortion(defaultPortion);
      setPlan(null);
      setEdits({});
    }
  }, [open, portion, defaultPortion, profiles]);
  /* eslint-enable react-hooks/set-state-in-effect */

  const handlePortionChange = (value: string) => {
    setPortion(value);
    setPlan(null);
    setEdits({});
  };

  const updateEdit = (key: string, patch: Partial<EditSpec>) => {
    setEdits((prev) => ({
      ...prev,
      [key]: { ...prev[key], ...patch },
    }));
  };

  const missingSpecs = plan
    ? [...plan.net, ...plan.minor].filter((item) => item.status === "missing")
    : [];
  const blockedSpecs = missingSpecs.filter((item) => !item.canCreate);
  const factor =
    plan?.factor ??
    (profiles ? portionScaleFactor(dish.portion, portion, profiles) : null);
  const canSubmit =
    Boolean(plan) &&
    !loading &&
    !error &&
    blockedSpecs.length === 0 &&
    missingSpecs.every((item) => isEditValid(edits[specKey(item)])) &&
    !submitting;

  const handleSubmit = async () => {
    if (!plan || !canSubmit) return;
    setSubmitting(true);
    try {
      const specs = missingSpecs.map((item) => {
        const edit = edits[specKey(item)];
        return {
          kind: item.kind,
          sourceNetIngId: item.sourceNetIngId,
          name: edit.name.trim(),
          packageSpec: Number(edit.packageSpec),
          yieldRate: Number(edit.yieldRate),
          processingFeePerJin:
            edit.processingFeePerJin.trim() === ""
              ? null
              : Number(edit.processingFeePerJin),
          grossMarginRate:
            edit.grossMarginRate.trim() === ""
              ? null
              : Number(edit.grossMarginRate),
        };
      });

      const res = await apiFetch(`/api/dishes/${dish.id}/scale`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ portion, specs }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error || "转化失败");
        return;
      }
      const newDish = data.data as DishDetail;
      toast.success(
        `已生成「${portion}」菜品档案${newDish.code ? "：" + newDish.code : ""}`
      );
      onSuccess(newDish);
    } catch {
      toast.error("转化失败");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <AppDialogContent
        size="workbench"
        className="flex max-h-[90vh] flex-col gap-0 p-0"
      >
        <DialogHeader className="border-b border-skeu-border px-6 py-4">
          <DialogTitle className="text-lg">菜品转化</DialogTitle>
        </DialogHeader>

        <div className="flex-1 space-y-4 overflow-y-auto px-6 py-4">
          <p className="text-sm text-muted-foreground">
            将「{dish.name}」（<PortionTag portion={dish.portion} />
            ）转化生成新的份量规格档案（草稿），菜品用量、净料与小料规格同步换算，源档案不受影响。
          </p>

          <div className="space-y-1.5">
            <span className="text-sm font-medium">目标份量</span>
            <div role="group" aria-label="目标份量" className="grid grid-cols-3 gap-2">
              {portionOptions.map((option) => {
                const active = option.value === portion;
                return (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => handlePortionChange(option.value)}
                    className={cn(
                      "flex h-12 flex-col items-center justify-center gap-0.5 rounded-[var(--sk-radius-sm)] border px-3",
                      active
                        ? "border-[var(--sk-primary-to)] bg-[var(--sk-primary-soft)] font-semibold text-[var(--sk-primary-ink)] shadow-[var(--sk-primary-shadow)]"
                        : "border-skeu-border-strong skeu-surface hover:border-[#f97316aa]"
                    )}
                  >
                    <span className="max-w-full truncate text-sm">{option.label}</span>
                    <span className="text-xs text-muted-foreground">
                      {option.description}
                    </span>
                  </button>
                );
              })}
            </div>
            <p className="text-xs text-muted-foreground">
              净料/小料与菜品用量按份量倍率自动换算
              {factor != null && factor > 0 ? `：全部明细 ×${factor}` : ""}
            </p>
          </div>

          <div className="skeu-surface-muted space-y-1 rounded-[var(--sk-radius-md)] px-4 py-3 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">用料成本</span>
              <span className="font-medium tabular-nums">
                {dish.cost != null && factor != null && factor > 0
                  ? `¥${Number(dish.cost).toFixed(2)} × ${factor} = ¥${(
                      Number(dish.cost) * factor
                    ).toFixed(2)}`
                  : "—"}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">售价</span>
              <span className="font-medium tabular-nums">
                {dish.price != null && factor != null && factor > 0
                  ? `¥${Number(dish.price).toFixed(2)} × ${factor} = ¥${(
                      Number(dish.price) * factor
                    ).toFixed(2)}`
                  : "—"}
              </span>
            </div>
          </div>

          {loading ? (
            <LoadingState type="list" rows={2} />
          ) : error ? (
            <div className="space-y-2 rounded-md border border-destructive/30 bg-destructive/5 p-3">
              <p className="text-sm text-destructive">{error}</p>
              <SkeuButton
                variant="outline"
                className="h-9"
                onClick={() => void loadPreview(portion)}
              >
                重试
              </SkeuButton>
            </div>
          ) : plan ? (
            <div className="space-y-4">
              <PlanSummary plan={plan} />
              <SpecSection
                title="净料（主料 / 辅料）"
                items={plan.net}
                edits={edits}
                onEdit={updateEdit}
              />
              <SpecSection
                title="小料"
                items={plan.minor}
                edits={edits}
                onEdit={updateEdit}
              />
              {blockedSpecs.length > 0 && (
                <p className="text-sm text-destructive">
                  以下食材缺少来源原料，无法自动创建目标规格：
                  {[...new Set(blockedSpecs.map((item) => item.sourceName))].join(
                    "、"
                  )}
                  。请先在食材库补齐后重试。
                </p>
              )}
            </div>
          ) : null}
        </div>

        <DialogFooter className="border-t border-skeu-border px-6 py-4">
          <SkeuButton variant="outline" onClick={() => onOpenChange(false)}>
            取消
          </SkeuButton>
          <SkeuButton variant="primary" onClick={handleSubmit} disabled={!canSubmit}>
            {submitting ? "转化中..." : "确认转化"}
          </SkeuButton>
        </DialogFooter>
      </AppDialogContent>
    </Dialog>
  );
}

function PlanSummary({ plan }: { plan: DishScalePlan }) {
  const total = plan.net.length + plan.minor.length;
  const missing = [...plan.net, ...plan.minor].filter(
    (item) => item.status === "missing"
  ).length;
  const existing = total - missing;

  return (
    <p className="rounded-md border bg-card px-3 py-2 text-sm text-muted-foreground">
      共 {total} 个净料/小料：
      <span className="font-medium text-foreground"> {existing} </span>
      个目标规格已存在，
      <span className="font-medium text-foreground"> {missing} </span>
      个需要新建。待新建项可在下方确认或修改。
    </p>
  );
}

function SpecSection({
  title,
  items,
  edits,
  onEdit,
}: {
  title: string;
  items: DishScaleSpecPlan[];
  edits: Record<string, EditSpec>;
  onEdit: (key: string, patch: Partial<EditSpec>) => void;
}) {
  if (items.length === 0) return null;

  return (
    <section className="space-y-2">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold">{title}</h3>
        <span className="text-xs text-muted-foreground">{items.length} 项</span>
      </div>
      <div className="space-y-2">
        {items.map((item) => (
          <SpecRow
            key={specKey(item)}
            item={item}
            edit={edits[specKey(item)]}
            onEdit={(patch) => onEdit(specKey(item), patch)}
          />
        ))}
      </div>
    </section>
  );
}

function SpecRow({
  item,
  edit,
  onEdit,
}: {
  item: DishScaleSpecPlan;
  edit: EditSpec | undefined;
  onEdit: (patch: Partial<EditSpec>) => void;
}) {
  const isExisting = item.status === "existing";

  return (
    <div
      className={
        "space-y-2 rounded-md border p-3 " +
        (isExisting ? "bg-card" : "border-warning/40 bg-warning/5")
      }
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium">{item.sourceName}</p>
          <p className="text-xs text-muted-foreground">
            来源原料：{item.sourceIngredientName ?? "—"} · 源规格：
            {item.sourcePackageSpec != null
              ? `${item.sourcePackageSpec}g`
              : "—"}
          </p>
        </div>
        <SkeuChipTag tone={isExisting ? "green" : "amber"}>
          {isExisting ? "已存在" : "待创建"}
        </SkeuChipTag>
      </div>

      {isExisting ? (
        <p className="text-sm text-muted-foreground">
          目标规格：{item.existing?.name}（{item.existing?.code}） ·{" "}
          {item.existing?.packageSpec ?? "—"}g
        </p>
      ) : (
        <>
          {!item.canCreate && (
            <p className="text-xs text-destructive">
              缺少来源原料，无法自动创建；请先在食材库维护。
            </p>
          )}
          <div className="grid grid-cols-2 gap-3 xl:grid-cols-5">
            <EditField label="名称">
              <Input
                value={edit?.name ?? ""}
                onChange={(e) => onEdit({ name: e.target.value })}
                disabled={!item.canCreate}
                className="h-9 px-2 text-sm"
              />
            </EditField>
            <EditField label="封装规格 (g)">
              <Input
                type="number"
                min={0.01}
                step="0.01"
                value={edit?.packageSpec ?? ""}
                onChange={(e) => {
                  const raw = e.target.value;
                  const numeric = Number(raw);
                  const patch: Partial<EditSpec> = { packageSpec: raw };
                  if (
                    edit &&
                    Number.isFinite(numeric) &&
                    numeric > 0
                  ) {
                    patch.name = syncNamePackageSpec(edit.name, numeric);
                  }
                  onEdit(patch);
                }}
                disabled={!item.canCreate}
                className="h-9 px-2 text-sm"
              />
            </EditField>
            <EditField label="出成率 (%)">
              <Input
                type="number"
                min={0.01}
                max={500}
                step={0.01}
                value={edit?.yieldRate ?? ""}
                onChange={(e) => onEdit({ yieldRate: e.target.value })}
                disabled={!item.canCreate}
                className="h-9 px-2 text-sm"
              />
            </EditField>
            <EditField label="加工费 (元/斤)">
              <Input
                type="number"
                min={0}
                step={0.01}
                value={edit?.processingFeePerJin ?? ""}
                onChange={(e) =>
                  onEdit({ processingFeePerJin: e.target.value })
                }
                disabled={!item.canCreate}
                className="h-9 px-2 text-sm"
              />
            </EditField>
            <EditField label="毛利率 (%)">
              <Input
                type="number"
                min={0}
                max={95}
                step={0.1}
                value={edit?.grossMarginRate ?? ""}
                onChange={(e) => onEdit({ grossMarginRate: e.target.value })}
                disabled={!item.canCreate}
                className="h-9 px-2 text-sm"
              />
            </EditField>
          </div>
        </>
      )}
    </div>
  );
}

function EditField({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <label className="space-y-1">
      <span className="block text-xs text-muted-foreground">{label}</span>
      {children}
    </label>
  );
}
