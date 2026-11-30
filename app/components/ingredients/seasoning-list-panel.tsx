"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Pencil, ArrowRightLeft } from "lucide-react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { SkeuActionButton } from "@/app/components/ui/skeu-row-action";
import { EmptyValue } from "@/app/components/ui/empty-value";
import { IngredientDetailSheet } from "@/app/components/ingredients/ingredient-detail-sheet";
import { IngredientFormDialog } from "@/app/components/ingredients/ingredient-form-dialog";
import { SeasoningProductFormDialog } from "@/app/components/ingredients/seasoning-product-form-dialog";
import { SeasoningProductListSheet } from "@/app/components/ingredients/seasoning-product-list-sheet";
import type { RawDetail } from "@/app/components/ingredients/ingredient-detail-sheet";
import { DataTable } from "@/app/components/ui/data-table";
import { CodeText } from "@/app/components/ui/code-text";
import { ListToolbar } from "@/app/components/ui/list-toolbar";
import { CategoryFilter } from "@/app/components/ui/category-filter";
import { SeasoningTypeTag } from "@/app/components/ui/seasoning-type-tag";
import { DeleteConfirmDialog } from "@/app/components/ui/delete-confirm-dialog";
import {
  DEFAULT_PAGE_SIZE,
  formatPageSummary,
} from "@/lib/client/use-pagination";
import { useRecordCopy } from "@/lib/client/use-record-copy";
import type { IngredientFormInitialData } from "@/app/components/ingredients/use-ingredient-form";
import { toast } from "sonner";
import { formatMoney } from "@/lib/shared/display-format";
import {
  getIngredientTypeDomainOption,
  INGREDIENT_KIND_LABELS,
  type IngredientTypeL1Like,
} from "@/lib/shared/ingredient-type";

type Ingredient = {
  id: number;
  code: string;
  name: string;
  alias: string | null;
  seasoningType: string | null;
  ingredientTypeL1Id: number | null;
  ingredientTypeL1: IngredientTypeL1Like | null;
  purchaseSpec: string | null;
  purchaseUnit: string | null;
  stockUnit: string | null;
  unitsPerPurchase: number | null;
  latestRefPrice: number | null;
  pricePerJin: number | null;
  yieldRate: number | null;
  defaultSupplierId: number | null;
};

type Unit = {
  id: number;
  name: string;
  category: string;
  gramsPerUnit?: number | string | null;
  isActive?: boolean;
};

export interface SeasoningListPanelProps {
  units: Unit[];
  types: IngredientTypeL1Like[];
  refreshToken: number;
  /** 原料层域：seasoning=调味品 / spice=香料（同构镜像，差异仅文案与 kind 过滤） */
  sourceKind?: "seasoning" | "spice";
  /** 转化出调料产物后回调（产物落在其他页签，由页面层刷新对应列表） */
  onTransformed?: () => void;
}

/**
 * 调味品/香料原料层列表（「调味品」「全部香料」页签）：扁平清单。
 * 两者均不挂食材分类树——归类走各自的一级/二级分类体系。
 * 行操作：查看 / 编辑 / 转化（生成调料产物档案）。
 */
export function SeasoningListPanel({
  units,
  types,
  refreshToken,
  sourceKind = "seasoning",
  onTransformed,
}: SeasoningListPanelProps) {
  const kindLabel = INGREDIENT_KIND_LABELS[sourceKind];
  const typeFieldLabel =
    getIngredientTypeDomainOption(sourceKind)?.fieldLabel ?? "分类";
  const [data, setData] = useState<Ingredient[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [l1Filter, setL1Filter] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [pagination, setPagination] = useState<{
    totalItems: number;
    totalPages: number;
  } | null>(null);
  const [detailId, setDetailId] = useState<number | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailEdit, setDetailEdit] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Ingredient | null>(null);
  // 「转化」：以该调味品为原料创建调料产物（SeasoningProduct）
  const [convertSourceId, setConvertSourceId] = useState<number | null>(null);
  const [convertDialogOpen, setConvertDialogOpen] = useState(false);
  // 「查看已有产物」抽屉（转化弹窗头部入口）
  const [packagedOpen, setPackagedOpen] = useState(false);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        kind: sourceKind,
        page: String(page),
        pageSize: String(pageSize),
      });
      if (search.trim()) params.set("q", search.trim());
      if (l1Filter) params.set("typeL1Id", l1Filter);
      const ingRes = await fetch(`/api/ingredients?${params.toString()}`);
      const json = await ingRes.json();
      setData(json.data || []);
      setPagination(json.pagination || null);
    } catch {
      toast.error("获取数据失败");
    } finally {
      setLoading(false);
    }
  }, [l1Filter, page, pageSize, search, sourceKind]);

  useEffect(() => {
    const timer = setTimeout(fetchData, 300);
    return () => clearTimeout(timer);
  }, [fetchData, refreshToken]);

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    setPage(1);
  }, [search]);
  /* eslint-enable react-hooks/set-state-in-effect */

  const categoryTree = useMemo(
    () =>
      types.map((l1) => ({
        code: String(l1.id),
        name: l1.name,
        children: l1.children.map((l2) => ({
          code: String(l2.id),
          name: l2.name,
        })),
      })),
    [types]
  );

  const openView = (row: Ingredient) => {
    setDetailId(row.id);
    setDetailEdit(false);
    setDetailOpen(true);
  };

  const openEdit = (row: Ingredient) => {
    setDetailId(row.id);
    setDetailEdit(true);
    setDetailOpen(true);
  };

  // 复制：以现有档案为模板新建一条，名称默认加「-副本」避免重名校验拦截
  const { openCopy, copyDialogProps } = useRecordCopy<
    Ingredient | RawDetail,
    IngredientFormInitialData
  >({
    buildInitialData: (row) => ({
      alias: row.alias,
      typeL1Id: row.ingredientTypeL1Id,
      purchaseSpec: row.purchaseSpec,
      purchaseUnit: row.purchaseUnit,
      stockUnit: row.stockUnit,
      unitsPerPurchase: row.unitsPerPurchase ?? 1,
      latestRefPrice: row.latestRefPrice,
      pricePerJin: row.pricePerJin,
      defaultSupplierId: row.defaultSupplierId,
    }),
    title: `复制${kindLabel}`,
    onCopySuccess: () => {
      setDetailOpen(false);
      fetchData();
    },
  });

  // 「转化」来源行：取来源档案的编号/名称/类型/采购规格/每斤单价
  const convertSourceRow = useMemo(
    () => data.find((row) => row.id === convertSourceId) ?? null,
    [data, convertSourceId]
  );

  // 转化按类型归档：未设置类型的档案先回补类型
  const openConvert = useCallback(
    (id: number) => {
      const row = data.find((item) => item.id === id);
      if (!row?.ingredientTypeL1Id) {
        toast.error(`请先在${kindLabel}档案中选择一级分类`);
        return;
      }
      setConvertSourceId(id);
      setConvertDialogOpen(true);
    },
    [data, kindLabel]
  );

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      const res = await fetch(`/api/ingredients/${deleteTarget.id}`, {
        method: "DELETE",
      });
      const json: unknown = await res.json().catch(() => ({}));
      if (!res.ok) {
        const message =
          typeof json === "object" && json !== null && "error" in json
            ? String((json as { error?: unknown }).error ?? "删除失败")
            : "删除失败";
        toast.error(message);
        return;
      }
      toast.success("删除成功");
      setDeleteTarget(null);
      fetchData();
    } catch {
      toast.error("删除失败，请稍后重试");
    }
  };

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
              setL1Filter("");
              setPage(1);
            }}
            hasFilters={!!l1Filter}
          >
            <CategoryFilter
              categories={categoryTree}
              l1={l1Filter}
              l2=""
              l1Only
              onChange={(l1) => {
                setL1Filter(l1);
                setPage(1);
              }}
              className="w-[160px]"
              title={`筛选${typeFieldLabel}`}
            />
          </ListToolbar>
        </CardHeader>
        <CardContent className="skeu-panel-body flex min-h-0 flex-1 flex-col px-0 pb-0">
          <DataTable<Ingredient>
            data={data}
            loading={loading}
            fillHeight
            variant="skeu"
            actionsWidth="w-[150px]"
            tableClassName="min-w-max"
            onRowClick={openView}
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
                className: "w-[72px]",
                cell: (row) => <CodeText>{row.code}</CodeText>,
              },
              {
                header: `${kindLabel}名称`,
                className: "w-[150px]",
                cell: (row) => (
                  <span className="font-semibold text-primary">{row.name}</span>
                ),
              },
              {
                header: "商品名称",
                className: "w-[110px]",
                cell: (row) => row.alias || <EmptyValue />,
              },
              {
                header: "一级分类",
                className: "w-[130px]",
                cell: (row) =>
                  row.ingredientTypeL1 ? (
                    <SeasoningTypeTag type={row.ingredientTypeL1.name} />
                  ) : (
                    <EmptyValue />
                  ),
              },
              {
                header: "采购规格",
                className: "w-[120px]",
                cell: (row) => row.purchaseSpec || <EmptyValue />,
              },
              {
                header: "采购单位",
                className: "w-[80px]",
                cell: (row) => row.purchaseUnit || <EmptyValue />,
              },
              {
                header: "最新参照单价",
                className: "w-[100px]",
                cell: (row) =>
                  row.latestRefPrice != null ? (
                    <span className="tabular-nums">
                      {formatMoney(row.latestRefPrice)}
                    </span>
                  ) : (
                    <EmptyValue />
                  ),
              },
              {
                header: "入库单位",
                className: "w-[80px]",
                cell: (row) => row.stockUnit || <EmptyValue />,
              },
              {
                header: "出成率",
                className: "w-[80px]",
                cell: (row) =>
                  row.yieldRate != null ? (
                    <span className="tabular-nums">
                      {Number(row.yieldRate)}%
                    </span>
                  ) : (
                    <EmptyValue title="未设置，转化调料时手动填写" />
                  ),
              },
              {
                header: "每斤单价",
                className: "w-[96px]",
                cell: (row) =>
                  row.pricePerJin != null ? (
                    <span className="font-semibold tabular-nums text-primary">
                      {formatMoney(row.pricePerJin, "斤")}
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
            emptyState={{ title: "暂无数据" }}
            rowActions={(row) => (
              <>
                <SkeuActionButton
                  label="编辑"
                  icon={<Pencil className="h-4 w-4" />}
                  onClick={(event) => {
                    event.stopPropagation();
                    openEdit(row);
                  }}
                />
                <SkeuActionButton
                  label="转化"
                  tone="primary"
                  icon={<ArrowRightLeft className="h-3.5 w-3.5" />}
                  onClick={(event) => {
                    event.stopPropagation();
                    openConvert(row.id);
                  }}
                />
              </>
            )}
          />
        </CardContent>
      </Card>

      <IngredientDetailSheet
        open={detailOpen}
        onOpenChange={setDetailOpen}
        kind={sourceKind}
        ingredientId={detailId}
        inlineEdit
        startInEditMode={detailEdit}
        onUpdated={fetchData}
        onCopy={(record) => {
          openCopy(record as RawDetail);
        }}
        onDelete={(id) => {
          const row = data.find((item) => item.id === id);
          if (!row) return;
          setDetailOpen(false);
          setDeleteTarget(row);
        }}
        onConvert={(id) => {
          setDetailOpen(false);
          openConvert(id);
        }}
      />

      <IngredientFormDialog
        {...copyDialogProps}
        units={units}
        mode={sourceKind}
      />

      {convertSourceRow != null && (
        <SeasoningProductFormDialog
          open={convertDialogOpen}
          onOpenChange={setConvertDialogOpen}
          source={{
            id: convertSourceRow.id,
            code: convertSourceRow.code,
            name: convertSourceRow.name,
            kind: sourceKind,
            purchaseSpec: convertSourceRow.purchaseSpec ?? null,
            pricePerJin:
              convertSourceRow.pricePerJin != null
                ? Number(convertSourceRow.pricePerJin)
                : null,
            seasoningType: convertSourceRow.seasoningType,
            typeL1Id: convertSourceRow.ingredientTypeL1Id,
            typeL1Name: convertSourceRow.ingredientTypeL1?.name ?? null,
            yieldRate:
              convertSourceRow.yieldRate != null
                ? Number(convertSourceRow.yieldRate)
                : null,
          }}
          onSuccess={() => {
            setConvertDialogOpen(false);
            setConvertSourceId(null);
            fetchData();
            onTransformed?.();
          }}
          onViewExisting={() => setPackagedOpen(true)}
        />
      )}

      <SeasoningProductListSheet
        open={packagedOpen}
        onOpenChange={setPackagedOpen}
        sourceIngredientId={convertSourceId}
        sourceName={convertSourceRow?.name ?? null}
        sourceCode={convertSourceRow?.code ?? null}
      />

      <DeleteConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        message={`确定要删除${kindLabel}「${deleteTarget?.name ?? ""}」吗？此操作不可撤销。`}
        onConfirm={handleDelete}
      />
    </>
  );
}
