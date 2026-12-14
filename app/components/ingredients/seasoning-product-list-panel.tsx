"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Link2, Loader2, Pencil } from "lucide-react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { SkeuButton } from "@/app/components/ui/skeu-button";
import { SkeuActionButton } from "@/app/components/ui/skeu-row-action";
import {
  Dialog,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { AppDialogContent } from "@/app/components/ui/app-dialog";
import { DataTable } from "@/app/components/ui/data-table";
import { EmptyValue } from "@/app/components/ui/empty-value";
import { ListToolbar } from "@/app/components/ui/list-toolbar";
import { CategoryFilter } from "@/app/components/ui/category-filter";
import { SeasoningTypeTag } from "@/app/components/ui/seasoning-type-tag";
import {
  SeasoningProductFormDialog,
  type SeasoningProductFormItem,
} from "@/app/components/ingredients/seasoning-product-form-dialog";
import type { SeasoningProductListRow } from "@/app/components/ingredients/seasoning-product-list-sheet";
import { MaterialUsageDialog } from "@/app/components/ingredients/material-usage-dialog";
import type { SeasoningProductSource } from "@/app/components/ingredients/seasoning-product-form-fields";
import {
  DEFAULT_PAGE_SIZE,
  formatPageSummary,
} from "@/lib/client/use-pagination";
import { formatMoney, formatPercent } from "@/lib/shared/display-format";
import { toast } from "sonner";
import {
  ingredientKindLabel,
  type IngredientTypeL1Like,
} from "@/lib/shared/ingredient-type";
import { apiFetch } from "@/lib/client/api";

export interface SeasoningProductListPanelProps {
  sourceKind: "seasoning" | "spice";
  types: IngredientTypeL1Like[];
  /** 酱料等独立页签固定到一个一级分类 */
  fixedL1Id?: number | null;
  refreshToken: number;
}

/**
 * 调料产物列表面板：按产物类型展示 SeasoningProduct（调味品与香料产物同表归档），
 * 数据源 /api/seasoning-products?productType=。产物只能由原材料「转化」生成，
 * 本面板不提供新增入口，仅支持编辑、删除。
 */
export function SeasoningProductListPanel({
  sourceKind,
  types,
  fixedL1Id = null,
  refreshToken,
}: SeasoningProductListPanelProps) {
  const [data, setData] = useState<SeasoningProductListRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [l1Filter, setL1Filter] = useState(
    fixedL1Id != null ? String(fixedL1Id) : ""
  );
  const [l2Filter, setL2Filter] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [pagination, setPagination] = useState<{
    totalItems: number;
    totalPages: number;
  } | null>(null);
  const [editing, setEditing] = useState<SeasoningProductFormItem | undefined>(
    undefined
  );
  const [editSource, setEditSource] = useState<SeasoningProductSource | null>(
    null
  );
  const [formOpen, setFormOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] =
    useState<SeasoningProductListRow | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [usageTarget, setUsageTarget] =
    useState<SeasoningProductListRow | null>(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        sourceKind,
        page: String(page),
        pageSize: String(pageSize),
      });
      const typeL1Id = fixedL1Id ?? (l1Filter ? Number(l1Filter) : null);
      if (typeL1Id) params.set("typeL1Id", String(typeL1Id));
      if (l2Filter) params.set("typeL2Id", l2Filter);
      if (search.trim()) params.set("q", search.trim());
      const res = await apiFetch(`/api/seasoning-products?${params.toString()}`);
      const json: unknown = await res.json();
      if (!res.ok) {
        setData([]);
        setPagination(null);
        return;
      }
      const list =
        typeof json === "object" && json !== null && "data" in json
          ? (json as { data?: SeasoningProductListRow[] }).data
          : [];
      setData(Array.isArray(list) ? list : []);
      setPagination(
        typeof json === "object" &&
          json !== null &&
          "pagination" in json &&
          typeof (json as { pagination?: unknown }).pagination === "object" &&
          (json as { pagination?: unknown }).pagination !== null
          ? (json as {
              pagination: { totalItems: number; totalPages: number };
            }).pagination
          : null
      );
    } catch {
      toast.error("获取数据失败");
    } finally {
      setLoading(false);
    }
  }, [fixedL1Id, l1Filter, l2Filter, sourceKind, page, pageSize, search]);

  useEffect(() => {
    const timer = setTimeout(fetchData, 300);
    return () => clearTimeout(timer);
  }, [fetchData, refreshToken]);

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    setPage(1);
  }, [sourceKind, fixedL1Id, l1Filter, l2Filter, search]);
  /* eslint-enable react-hooks/set-state-in-effect */

  const categoryTree = useMemo(
    () =>
      types
        .filter((l1) => fixedL1Id == null || l1.id === fixedL1Id)
        .map((l1) => ({
          code: String(l1.id),
          name: l1.name,
          children: l1.children.map((l2) => ({
            code: String(l2.id),
            name: l2.name,
          })),
        })),
    [fixedL1Id, types]
  );
  const fixedL1Name =
    fixedL1Id != null
      ? types.find((row) => row.id === fixedL1Id)?.name ?? null
      : null;
  const effectiveL1Filter =
    fixedL1Id != null ? String(fixedL1Id) : l1Filter;

  const openEdit = (row: SeasoningProductListRow) => {
    if (!row.sourceIngredient) {
      toast.error("该调料缺少来源档案，无法编辑");
      return;
    }
    setEditing({
      id: row.id,
      code: row.code,
      name: row.name,
      typeL2Id: row.productTypeRef?.isSystem ? null : row.productTypeId,
      productType: row.productType,
      packageSpec: row.packageSpec,
      yieldRate: row.yieldRate,
      processingFeePerJin: row.processingFeePerJin,
      grossMarginRate: row.grossMarginRate,
    });
    setEditSource({
      id: row.sourceIngredient.id,
      code: row.sourceIngredient.code,
      name: row.sourceIngredient.name,
      kind: row.sourceIngredient.kind ?? null,
      purchaseSpec: row.sourceIngredient.purchaseSpec,
      pricePerJin:
        row.sourceIngredient.pricePerJin != null
          ? Number(row.sourceIngredient.pricePerJin)
          : null,
      seasoningType: row.sourceIngredient.seasoningType,
      typeL1Id: row.sourceIngredient.ingredientTypeL1Id,
      typeL1Name: row.productTypeRef?.parent.name ?? null,
    });
    setFormOpen(true);
  };

  const handleDelete = useCallback(async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await apiFetch(`/api/seasoning-products/${deleteTarget.id}`, {
        method: "DELETE",
      });
      const json: unknown = await res.json();
      if (!res.ok) {
        const message =
          typeof json === "object" && json !== null && "error" in json
            ? String((json as { error?: unknown }).error ?? "删除失败")
            : "删除失败";
        toast.error(message);
        return;
      }
      toast.success("调料已删除");
      setDeleteTarget(null);
      fetchData();
    } catch {
      toast.error("删除出错");
    } finally {
      setDeleting(false);
    }
  }, [deleteTarget, fetchData]);

  return (
    <>
      <Card className="skeu-panel flex min-h-0 flex-1 flex-col gap-0 overflow-hidden py-0 ring-0">
        <CardHeader className="skeu-panel-toolbar shrink-0 px-5 py-4">
          <ListToolbar
            searchValue={search}
            onSearchChange={(v) => {
              setSearch(v);
              setPage(1);
            }}
            searchPlaceholder="搜索名称..."
            onReset={() => {
              setSearch("");
              setL1Filter(fixedL1Id != null ? String(fixedL1Id) : "");
              setL2Filter("");
              setPage(1);
            }}
            hasFilters={
              search.trim() !== "" ||
              l2Filter !== "" ||
              (fixedL1Id == null && l1Filter !== "")
            }
          >
            <CategoryFilter
              categories={categoryTree}
              l1={effectiveL1Filter}
              l2={l2Filter}
              onChange={(l1, l2) => {
                setL1Filter(fixedL1Id == null ? l1 : String(fixedL1Id));
                setL2Filter(l2);
                setPage(1);
              }}
              className="w-[160px]"
              title={`筛选${
                sourceKind === "spice" ? "香料" : "调料"
              }分类`}
            />
          </ListToolbar>
        </CardHeader>
        <CardContent className="skeu-panel-body flex min-h-0 flex-1 flex-col px-0 pb-0">
          <DataTable<SeasoningProductListRow>
            data={data}
            loading={loading}
            fillHeight
            variant="skeu"
            actionsWidth="w-[190px]"
            tableClassName="min-w-max"
            onRowClick={openEdit}
            columns={[
              {
                header: "序号",
                className: "w-[48px]",
                cell: (_, rowIdx) => (
                  <span className="text-muted-foreground">
                    {(page - 1) * pageSize + rowIdx + 1}
                  </span>
                ),
              },
              {
                header: "编号",
                className: "w-[80px]",
                cell: (row) => <span className="font-mono text-xs">{row.code}</span>,
              },
              {
                header: "调料名称",
                className: "w-[140px]",
                cell: (row) => (
                  <span className="font-semibold text-primary">{row.name}</span>
                ),
              },
              {
                header: "规格",
                className: "w-[72px] tabular-nums",
                cell: (row) =>
                  row.packageSpec != null ? `${row.packageSpec}g` : <EmptyValue />,
              },
              {
                header: "一级分类",
                className: "w-[120px]",
                cell: (row) =>
                  row.productTypeRef ? (
                    <SeasoningTypeTag
                      type={row.productTypeRef.parent.name}
                    />
                  ) : (
                    <EmptyValue />
                  ),
              },
              {
                header: "二级分类",
                className: "w-[120px]",
                cell: (row) =>
                  row.productTypeRef ? (
                    <SeasoningTypeTag type={row.productTypeRef.name} />
                  ) : (
                    <EmptyValue title="待细分" />
                  ),
              },
              {
                header: "来源调味品",
                className: "w-[110px]",
                cell: (row) =>
                  row.sourceIngredient?.name || <EmptyValue />,
              },
              {
                header: "出成率",
                className: "w-[72px]",
                cell: (row) =>
                  row.yieldRate != null ? (
                    <span className="tabular-nums">{Number(row.yieldRate)}%</span>
                  ) : (
                    <EmptyValue />
                  ),
              },
              {
                header: "调料单价",
                className: "w-[100px]",
                cell: (row) => (
                  <span className="tabular-nums">
                    {formatMoney(row.unitPrice, "斤")}
                  </span>
                ),
              },
              {
                header: "毛利率",
                className: "w-[72px]",
                cell: (row) => (
                  <span className="tabular-nums">
                    {formatPercent(row.grossMarginRate)}
                  </span>
                ),
              },
              {
                header: "标准规格价",
                className: "w-[96px] tabular-nums text-right",
                cell: (row) =>
                  row.standardPackagePrice != null ? (
                    <span className="font-semibold tabular-nums text-primary">
                      ¥{Number(row.standardPackagePrice).toFixed(2)}/份
                    </span>
                  ) : (
                    <EmptyValue />
                  ),
              },
            ]}
            pagination={
              pagination && pagination.totalItems > 0
                ? {
                    currentPage: page,
                    totalPages: pagination.totalPages,
                    totalItems: pagination.totalItems,
                    pageSize,
                    onPageChange: setPage,
                    totalLabel: formatPageSummary(pagination.totalItems),
                    showPageSize: true,
                    onPageSizeChange: (size) => {
                      setPageSize(size);
                      setPage(1);
                    },
                  }
                : undefined
            }
            emptyState={{
              title: fixedL1Name
                ? `暂无${fixedL1Name}`
                : sourceKind === "spice"
                  ? "暂无香料产品"
                  : `暂无${ingredientKindLabel(sourceKind)}调料`,
              description: "在原料行点「转化」，并在转化时选择二级分类",
            }}
            rowActions={(row) => (
              <>
                <SkeuActionButton
                  label="使用概况"
                  icon={<Link2 className="h-3.5 w-3.5" />}
                  onClick={(event) => {
                    event.stopPropagation();
                    setUsageTarget(row);
                  }}
                />
                <SkeuActionButton
                  label="编辑"
                  tone="primary"
                  icon={<Pencil className="h-3.5 w-3.5" />}
                  onClick={(event) => {
                    event.stopPropagation();
                    openEdit(row);
                  }}
                />
              </>
            )}
          />
        </CardContent>
      </Card>

      {editSource != null && (
        <SeasoningProductFormDialog
          open={formOpen}
          onOpenChange={setFormOpen}
          source={editSource}
          initialData={editing}
          onSuccess={() => fetchData()}
          onRequestDelete={(item) => {
            setFormOpen(false);
            const row = data.find((candidate) => candidate.id === item.id);
            if (row) setDeleteTarget(row);
          }}
        />
      )}

      <MaterialUsageDialog
        open={usageTarget != null}
        onOpenChange={(open) => {
          if (!open) setUsageTarget(null);
        }}
        fetchUrl={
          usageTarget != null
            ? `/api/seasoning-products/${usageTarget.id}/dishes`
            : null
        }
        materialName={usageTarget?.name ?? null}
        materialLabel="调料"
      />

      <Dialog
        open={deleteTarget != null}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
      >
        <AppDialogContent size="compact">
          <DialogHeader>
            <DialogTitle className="text-lg">确认删除</DialogTitle>
          </DialogHeader>
          <p className="text-muted-foreground text-base">
            确定要删除调料「{deleteTarget?.name}」吗？删除后不可恢复。
          </p>
          <DialogFooter>
            <SkeuButton
              variant="outline"
              onClick={() => setDeleteTarget(null)}
            >
              取消
            </SkeuButton>
            <SkeuButton
              variant="danger"
              onClick={() => {
                void handleDelete();
              }}
              disabled={deleting}
            >
              <span aria-live="polite" className="inline-flex items-center">
                {deleting && (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                )}
                删除
              </span>
            </SkeuButton>
          </DialogFooter>
        </AppDialogContent>
      </Dialog>
    </>
  );
}
