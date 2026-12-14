"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ArrowRightLeft,
  Copy,
  Link2,
  Loader2,
  PackageOpen,
  Pencil,
  Printer,
  Trash2,
} from "lucide-react";
import { SkeuButton } from "@/app/components/ui/skeu-button";
import { CategoryTag } from "@/app/components/ui/category-tag";
import { DetailSection, InfoCell } from "@/app/components/ui/detail-section";
import { EmptyState } from "@/app/components/ui/empty-state";
import { LoadingState } from "@/app/components/ui/loading-state";
import {
  RecordActions,
  RecordSheet,
} from "@/app/components/ui/record-sheet";
import { DiscardChangesDialog } from "@/app/components/ui/discard-changes-dialog";
import { useRecordGuard } from "@/app/components/ui/use-record-guard";
import { MaterialUsageDialog } from "@/app/components/ingredients/material-usage-dialog";
import { SeasoningProductListSheet } from "@/app/components/ingredients/seasoning-product-list-sheet";
import {
  CategoryL1,
  IngredientFormFields,
  Unit,
} from "@/app/components/ingredients/ingredient-form-fields";
import { useIngredientForm } from "@/app/components/ingredients/use-ingredient-form";
import {
  NetIngredientFormFields,
  RawIngredientOption,
} from "@/app/components/ingredients/net-ingredient-form-fields";
import { useNetIngredientForm } from "@/app/components/ingredients/use-net-ingredient-form";
import { formatPercent, formatDateTime } from "@/lib/shared/display-format";
import {
  getIngredientTypeDomainOption,
  type IngredientTypeL1Like,
} from "@/lib/shared/ingredient-type";
import { apiFetch } from "@/lib/client/api";

export type IngredientDetailKind = "raw" | "seasoning" | "spice" | "net";

/** 详情抽屉 kind → 中文标签（标题/文案统一口径） */
const DETAIL_KIND_LABELS: Record<IngredientDetailKind, string> = {
  raw: "食材",
  seasoning: "调味品",
  spice: "香料",
  net: "净料",
};

/** 原材料层（raw/seasoning/spice 走 /api/ingredients + 原位编辑）；net 走净料接口 */
function isRawKind(kind: IngredientDetailKind): kind is "raw" | "seasoning" | "spice" {
  return kind !== "net";
}

/** 原材料层 kind → 表单 mode（spice/seasoning 各自独立域） */
function formModeForKind(kind: IngredientDetailKind): "ingredient" | "seasoning" | "spice" {
  return kind === "seasoning" ? "seasoning" : kind === "spice" ? "spice" : "ingredient";
}

export type RawDetail = {
  id: number;
  code: string;
  name: string;
  alias: string | null;
  /** 食材二级分类；调味品/香料独立体系不挂分类，恒为空 */
  l2Code?: string | null;
  /** 三级分类（可选，不做强限制） */
  l3Code?: string | null;
  /** 兼容旧名称快照；新分类以 ingredientType 关系为准 */
  seasoningType?: string | null;
  ingredientTypeL1Id?: number | null;
  ingredientTypeL1?: IngredientTypeL1Like | null;
  purchaseSpec: string | null;
  purchaseUnit: string | null;
  stockUnit: string | null;
  unitsPerPurchase?: number | null;
  defaultSupplierId: number | null;
  defaultSupplier?: { id: number; name: string } | null;
  latestRefPrice: number | null;
  pricePerJin: number | null;
  /** 出成率（%）：建档默认值，转化净料/调料时预填 */
  yieldRate?: number | null;
  /** 建档时间 */
  createdAt?: string | null;
};

export type NetDetail = {
  id: number;
  code: string;
  name: string;
  l2Code: string;
  l3Code?: string | null;
  sourceIngredientId: number | null;
  sourceIngredient?: {
    id: number;
    name: string;
    pricePerJin?: number | null;
  } | null;
  packageSpec: number | null;
  packageMaterial: string | null;
  packageSize: string | null;
  processingFeePerJin: number | null;
  yieldRate: number | null;
  unitPrice: number | null;
  grossMarginRate: number | null;
  /** 份量（小碗菜 / 社区口径） */
  portion?: string | null;
  /** 建档时间 */
  createdAt?: string | null;
  costPricePerJin?: number | null;
  outPricePerJin?: number | null;
  standardPackagePrice?: number | null;
};

interface IngredientDetailSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  kind: IngredientDetailKind;
  ingredientId: number | null;
  categoryName?: string;
  categories?: CategoryL1[];
  units?: Unit[];
  rawIngredients?: RawIngredientOption[];
  /** 食材详情在抽屉内原位切换只读/编辑 */
  inlineEdit?: boolean;
  /** 从列表“编辑”入口打开时直接进入编辑态 */
  startInEditMode?: boolean;
  onUpdated?: () => void;
  onEdit?: (id: number) => void;
  onConvert?: (id: number) => void;
  onPrintLabel?: (id: number) => void;
  onDelete?: (id: number) => void;
  /** 复制：以当前记录为模板新建一条数据 */
  onCopy?: (record: RawDetail | NetDetail) => void;
}

function formatMoney(value: number | null | undefined) {
  return value != null ? `¥${Number(value).toFixed(2)}` : "—";
}

export function IngredientDetailSheet({
  open,
  onOpenChange,
  kind,
  ingredientId,
  categoryName,
  categories = [],
  units = [],
  rawIngredients = [],
  inlineEdit = false,
  startInEditMode = false,
  onUpdated,
  onEdit,
  onConvert,
  onPrintLabel,
  onDelete,
  onCopy,
}: IngredientDetailSheetProps) {
  const [raw, setRaw] = useState<RawDetail | null>(null);
  // 调料的「封装调料」查看弹窗
  const [packagedOpen, setPackagedOpen] = useState(false);
  const [net, setNet] = useState<NetDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [editing, setEditing] = useState(false);
  const [relatedDishesOpen, setRelatedDishesOpen] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  const rawInitialData = useMemo(
    () =>
      raw
        ? {
            id: raw.id,
            code: raw.code,
            name: raw.name,
            l2Code: raw.l2Code ?? undefined,
            l3Code: raw.l3Code ?? null,
            alias: raw.alias,
            typeL1Id:
              raw.ingredientTypeL1?.id ?? raw.ingredientTypeL1Id ?? null,
            purchaseSpec: raw.purchaseSpec,
            purchaseUnit: raw.purchaseUnit,
            stockUnit: raw.stockUnit,
            latestRefPrice: raw.latestRefPrice,
            pricePerJin: raw.pricePerJin,
            yieldRate: raw.yieldRate,
            defaultSupplierId: raw.defaultSupplierId,
          }
        : undefined,
    [raw]
  );

  const {
    form: rawForm,
    errors: rawErrors,
    submitting: rawSubmitting,
    isDirty: rawIsDirty,
    handleChange: handleRawChange,
    submit: submitRaw,
    resetForm: resetRawForm,
  } = useIngredientForm({
    active:
      open &&
      inlineEdit &&
      isRawKind(kind) &&
      raw != null,
    autoCalculate: editing,
    initialData: rawInitialData,
    categories,
    units,
    mode: formModeForKind(kind),
    onSaved: () => {
      setEditing(false);
      setRefreshKey((value) => value + 1);
      onUpdated?.();
    },
  });

  const {
    form: netForm,
    errors: netErrors,
    submitting: netSubmitting,
    isDirty: netIsDirty,
    handleChange: handleNetChange,
    submit: submitNet,
    resetForm: resetNetForm,
  } = useNetIngredientForm({
    active:
      open &&
      inlineEdit &&
      kind === "net" &&
      net != null,
    initialData: net,
    categories,
    rawIngredients,
    sourcePricePerJin: net?.sourceIngredient?.pricePerJin,
    onSaved: () => {
      setEditing(false);
      setRefreshKey((value) => value + 1);
      onUpdated?.();
    },
  });

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (!open) {
      setEditing(false);
      return;
    }
    setEditing(inlineEdit && startInEditMode);
  }, [open, ingredientId, inlineEdit, startInEditMode]);
  /* eslint-enable react-hooks/set-state-in-effect */

  useEffect(() => {
    if (!open || !ingredientId) return;
    const controller = new AbortController();
    const load = async () => {
      setLoading(true);
      setFailed(false);
      setRaw(null);
      setNet(null);
      try {
        const url = isRawKind(kind)
          ? `/api/ingredients/${ingredientId}`
          : `/api/net-ingredients/${ingredientId}`;
        const response = await apiFetch(url, { signal: controller.signal });
        if (!response.ok) throw new Error("加载详情失败");
        const json: unknown = await response.json();
        const data =
          typeof json === "object" &&
          json !== null &&
          "data" in json &&
          typeof json.data === "object" &&
          json.data !== null
            ? json.data
            : json;
        if (isRawKind(kind)) setRaw(data as RawDetail);
        else setNet(data as NetDetail);
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };
    load();
    return () => controller.abort();
  }, [open, ingredientId, kind, refreshKey]);

  const title = `${DETAIL_KIND_LABELS[kind]}详情`;
  const data = isRawKind(kind) ? raw : net;
  const canInlineEdit = inlineEdit;
  const parentCategory = data
    ? categories.find((category) =>
        category.children.some((child) => child.code === data.l2Code)
      )
    : undefined;
  const childCategory = parentCategory?.children.find(
    (child) => child.code === data?.l2Code
  );
  // 三级分类名称（可选层）：查看态拼在「分类」后展示
  const l3Name = childCategory?.children?.find(
    (child) => child.code === data?.l3Code
  )?.name;
  const headerCode = data?.code || "";
  // 调味品/香料不挂分类树：头部与分类标签一律不展示分类
  const showCategory = kind === "raw" || kind === "net";
  const headerL1 = showCategory ? parentCategory?.name || "" : "";
  const headerL2 = showCategory
    ? childCategory?.name || categoryName || ""
    : "";
  const headerSource =
    kind === "net"
      ? net?.sourceIngredient?.name || ""
      : "";
  const sheetTitle = canInlineEdit
    ? editing
      ? `编辑${DETAIL_KIND_LABELS[kind]}`
      : `${DETAIL_KIND_LABELS[kind]}详情`
    : data?.name || title;
  const headerMeta = canInlineEdit ? (
    <>
      {headerCode && (
        <span className="font-mono font-medium tabular-nums text-muted-foreground">
          {headerCode}
        </span>
      )}
      {headerCode && (headerL1 || headerL2 || headerSource) && (
        <span aria-hidden="true">·</span>
      )}
      {headerL1 && (
        <span className="font-medium text-foreground">{headerL1}</span>
      )}
      {headerL1 && headerL2 && <span aria-hidden="true">·</span>}
      {headerL2 && <CategoryTag l2Code={data?.l2Code} name={headerL2} />}
      {headerL2 && headerSource && <span aria-hidden="true">·</span>}
      {headerSource && (
        <span className="font-medium text-foreground">{headerSource}</span>
      )}
    </>
  ) : (
    <>
      <span>{data?.code || "—"}</span>
      {showCategory && (
        <>
          <span>·</span>
          <CategoryTag
            l2Code={data?.l2Code}
            name={categoryName || data?.l2Code || "—"}
          />
        </>
      )}
    </>
  );

  const activeSubmitting = isRawKind(kind) ? rawSubmitting : netSubmitting;
  const activeIsDirty = isRawKind(kind) ? rawIsDirty : netIsDirty;
  const activeSubmit = isRawKind(kind) ? submitRaw : submitNet;
  const activeResetForm = isRawKind(kind) ? resetRawForm : resetNetForm;

  const cancelEdit = () => {
    activeResetForm();
    setEditing(false);
  };

  const {
    discardOpen,
    requestClose,
    cancelDiscard,
    discardAndClose,
  } = useRecordGuard({
    open,
    isDirty: canInlineEdit && editing && activeIsDirty,
    onDiscard: () => {
      setEditing(false);
      activeResetForm();
    },
    onClose: onOpenChange,
  });

  return (
    <>
      <RecordSheet
        open={open}
        onOpenChange={requestClose}
        title={sheetTitle}
        meta={headerMeta}
        headerAside={
          data?.createdAt ? (
            <span>建档 {formatDateTime(data.createdAt)}</span>
          ) : null
        }
        footer={
          data ? (
            canInlineEdit ? (
              editing ? (
                <RecordActions
                  secondary={
                    <SkeuButton size="sm"
                      variant="outline"
                      onClick={cancelEdit}
                      disabled={activeSubmitting}
                    >
                      取消
                    </SkeuButton>
                  }
                  primary={
                    <SkeuButton size="sm"
                      onClick={() => {
                        void activeSubmit();
                      }}
                      disabled={activeSubmitting}
                    >
                      {activeSubmitting && (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      )}
                      保存
                    </SkeuButton>
                  }
                />
              ) : (
                <RecordActions
                  destructive={
                    onDelete ? (
                      <SkeuButton size="sm"
                        variant="danger"
                        onClick={() => onDelete(data.id)}
                      >
                        <Trash2 className="h-4 w-4" />
                        删除
                      </SkeuButton>
                    ) : undefined
                  }
                  secondary={
                    <>
                      {kind === "net" ? (
                        <SkeuButton size="sm"
                          variant="outline"
                          onClick={() => setRelatedDishesOpen(true)}
                        >
                          <Link2 className="h-4 w-4" />
                          使用概况
                        </SkeuButton>
                      ) : null}
                      {kind === "seasoning" || kind === "spice" ? (
                        <SkeuButton size="sm"
                          variant="outline"
                          onClick={() => setPackagedOpen(true)}
                        >
                          <PackageOpen className="h-4 w-4" />
                          查看调料
                        </SkeuButton>
                      ) : null}
                      {onCopy ? (
                        <SkeuButton size="sm"
                          variant="outline"
                          onClick={() => onCopy(data)}
                        >
                          <Copy className="h-4 w-4" />
                          复制
                        </SkeuButton>
                      ) : null}
                      {isRawKind(kind) ? (
                        <SkeuButton size="sm"
                          variant="outline"
                          onClick={() => setEditing(true)}
                        >
                          <Pencil className="h-4 w-4" />
                          编辑
                        </SkeuButton>
                      ) : (kind === "net") &&
                        onPrintLabel ? (
                        <SkeuButton size="sm"
                          variant="outline"
                          onClick={() => setEditing(true)}
                        >
                          <Pencil className="h-4 w-4" />
                          编辑
                        </SkeuButton>
                      ) : null}
                    </>
                  }
                  primary={
                    onConvert ? (
                      <SkeuButton size="sm" onClick={() => onConvert(data.id)}>
                        <ArrowRightLeft className="h-4 w-4" />
                        转化
                      </SkeuButton>
                    ) : (kind === "net") &&
                      onPrintLabel ? (
                      <SkeuButton size="sm"
                        onClick={() => onPrintLabel(data.id)}
                        disabled={
                          net?.packageSpec == null ||
                          net.packageSpec <= 0
                        }
                        title={
                          net?.packageSpec != null && net.packageSpec > 0
                            ? "打印净菜标签"
                            : "缺少包装规格，无法打印标签"
                        }
                      >
                        <Printer className="h-4 w-4" />
                        打印标签
                      </SkeuButton>
                    ) : kind === "net" ? (
                      <SkeuButton size="sm" onClick={() => setEditing(true)}>
                        <Pencil className="h-4 w-4" />
                        编辑
                      </SkeuButton>
                    ) : undefined
                  }
                />
              )
            ) : (
              <RecordActions
                destructive={
                  onDelete ? (
                    <SkeuButton size="sm"
                      variant="danger"
                      onClick={() => onDelete(data.id)}
                    >
                      <Trash2 className="h-4 w-4" />
                      删除
                    </SkeuButton>
                  ) : undefined
                }
                secondary={
                  <>
                    {onCopy ? (
                      <SkeuButton size="sm"
                        variant="outline"
                        onClick={() => onCopy(data)}
                      >
                        <Copy className="h-4 w-4" />
                        复制
                      </SkeuButton>
                    ) : null}
                    {onEdit ? (
                      <SkeuButton size="sm"
                        variant="outline"
                        onClick={() => onEdit(data.id)}
                      >
                        <Pencil className="h-4 w-4" />
                        编辑
                      </SkeuButton>
                    ) : null}
                  </>
                }
                primary={
                  isRawKind(kind) &&
                  onConvert ? (
                    <SkeuButton size="sm" onClick={() => onConvert(data.id)}>
                      <ArrowRightLeft className="h-4 w-4" />
                      转化
                    </SkeuButton>
                  ) : !onEdit ? (
                    <SkeuButton size="sm"
                      variant="outline"
                      onClick={() => onOpenChange(false)}
                    >
                      关闭
                    </SkeuButton>
                  ) : undefined
                }
              />
            )
          ) : undefined
        }
      >
        {loading ? (
          <LoadingState type="page" />
        ) : failed || !data ? (
          <EmptyState
            title="详情加载失败"
            description="请关闭后重试，或检查该食材是否已被删除"
          />
        ) : (
          <div className="space-y-6">
            {canInlineEdit && isRawKind(kind) ? (
              <IngredientFormFields
                form={rawForm}
                onChange={handleRawChange}
                errors={rawErrors}
                categories={categories}
                units={units}
                mode={formModeForKind(kind)}
                viewMode={!editing}
                layout="sheet"
                supplierName={raw?.defaultSupplier?.name}
              />
            ) : canInlineEdit && kind === "net" ? (
              <NetIngredientFormFields
                form={netForm}
                onChange={handleNetChange}
                errors={netErrors}
                categories={categories}
                rawIngredients={rawIngredients}
                sourcePricePerJin={net?.sourceIngredient?.pricePerJin}
                viewMode={!editing}
                readOnly={{
                  l1Code: true,
                  l2Code: true,
                  sourceIngredientId: true,
                }}
                layout="sheet"
              />
            ) : isRawKind(kind) ? (
              <RawDetailContent
                data={raw as RawDetail}
                categoryName={categoryName}
                l3Name={l3Name}
                kind={kind}
              />
            ) : (
              <NetDetailContent
                data={net as NetDetail}
                categoryName={categoryName}
                l3Name={l3Name}
              />
            )}

          </div>
        )}
      </RecordSheet>

      {(kind === "seasoning" || kind === "spice") && data && (
        <SeasoningProductListSheet
          open={packagedOpen}
          onOpenChange={setPackagedOpen}
          sourceIngredientId={data.id}
          sourceName={data.name}
          sourceCode={data.code}
        />
      )}

      <MaterialUsageDialog
        key={`${data?.id ?? "none"}-${relatedDishesOpen}`}
        open={relatedDishesOpen}
        onOpenChange={setRelatedDishesOpen}
        fetchUrl={data?.id != null ? `/api/net-ingredients/${data.id}/dishes` : null}
        materialName={data?.name ?? null}
        materialLabel="净料"
      />

      <DiscardChangesDialog
        open={discardOpen}
        onOpenChange={(next) => {
          if (!next) cancelDiscard();
        }}
        entityLabel={DETAIL_KIND_LABELS[kind]}
        onDiscard={discardAndClose}
      />
    </>
  );
}

function RawDetailContent({
  data,
  categoryName,
  l3Name,
  kind,
}: {
  data: RawDetail;
  categoryName?: string;
  l3Name?: string;
  kind: IngredientDetailKind;
}) {
  // 分类字段称呼随域：调味品=调料分类 / 香料=香料分类
  const typeFieldLabel =
    getIngredientTypeDomainOption(kind === "spice" ? "spice" : "seasoning")?.fieldLabel ??
    "分类";
  return (
    <div className="space-y-4">
      <DetailSection title="基础信息">
        <InfoCell label="编号" value={data.code} />
        <InfoCell label="名称" value={data.name} emphasis />
        <InfoCell
          label={kind === "raw" ? "品牌名称" : "商品名称"}
          value={data.alias || "—"}
        />
        {kind !== "raw" && (
          <InfoCell
            label={typeFieldLabel}
            value={data.ingredientTypeL1?.name ?? data.seasoningType ?? "—"}
          />
        )}
        {/* 调味品/香料走独立两级分类；仅食材展示食材分类树 */}
        {kind === "raw" && (
          <InfoCell
            label="分类"
            value={
              (categoryName || data.l2Code || "—") +
              (l3Name ? ` / ${l3Name}` : "")
            }
          />
        )}
      </DetailSection>
      <DetailSection title="采购与计量">
        <InfoCell label="采购规格" value={data.purchaseSpec || "—"} />
        <InfoCell label="采购单位" value={data.purchaseUnit || "—"} />
        <InfoCell label="入库单位" value={data.stockUnit || "—"} />
        <InfoCell label="最新参照单价" value={formatMoney(data.latestRefPrice)} />
        <InfoCell
          label="每斤单价"
          value={
            data.pricePerJin != null
              ? `${formatMoney(data.pricePerJin)}/斤`
              : "—"
          }
          emphasis
        />
        <InfoCell
          label={kind === "raw" ? "供应商名称" : "默认供应商"}
          value={data.defaultSupplier?.name || "—"}
        />
      </DetailSection>
    </div>
  );
}

function NetDetailContent({
  data,
  categoryName,
  l3Name,
}: {
  data: NetDetail;
  categoryName?: string;
  l3Name?: string;
}) {
  return (
    <div className="space-y-4">
      <DetailSection title="基础信息">
        <InfoCell label="编号" value={data.code} />
        <InfoCell label="名称" value={data.name} emphasis />
        <InfoCell
          label="分类"
          value={
            (categoryName || data.l2Code) + (l3Name ? ` / ${l3Name}` : "")
          }
        />
        <InfoCell
          label="来源食材"
          value={data.sourceIngredient?.name || "—"}
        />
      </DetailSection>
      <DetailSection title="包装与规格">
        <InfoCell
          label="包装规格"
          value={data.packageSpec != null ? `${data.packageSpec}g` : "—"}
        />
        <InfoCell label="包装物料" value={data.packageMaterial || "—"} />
        <InfoCell label="包装尺寸" value={data.packageSize || "—"} />
        <InfoCell
          label="出成率"
          value={data.yieldRate != null ? `${data.yieldRate}%` : "—"}
        />
        <InfoCell label="份量" value={data.portion || "—"} />
      </DetailSection>
      <DetailSection title="价格与成本">
        <InfoCell
          label="净料单价"
          value={`${formatMoney(data.unitPrice)}/斤`}
        />
        <InfoCell
          label="成本价"
          value={`${formatMoney(data.costPricePerJin)}/斤`}
        />
        <InfoCell
          label="毛利率"
          value={formatPercent(data.grossMarginRate)}
        />
        <InfoCell
          label="标准规格价"
          value={`${formatMoney(data.standardPackagePrice)}/份`}
          emphasis
        />
      </DetailSection>
    </div>
  );
}
