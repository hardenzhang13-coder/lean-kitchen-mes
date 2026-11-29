"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Plus } from "lucide-react";
import { PageHeader } from "@/app/components/ui/page-header";
import { PageShell } from "@/app/components/ui/page-shell";
import { PageTabs } from "@/app/components/ui/page-tabs";
import { SkeuButton } from "@/app/components/ui/skeu-button";
import { IngredientFormDialog } from "@/app/components/ingredients/ingredient-form-dialog";
import { SeasoningListPanel } from "@/app/components/ingredients/seasoning-list-panel";
import { SeasoningProductListPanel } from "@/app/components/ingredients/seasoning-product-list-panel";
import { useIngredientTypes } from "@/lib/client/use-ingredient-types";
import { toast } from "sonner";

const ALL_TAB = "all";

type Unit = {
  id: number;
  name: string;
  category: string;
  gramsPerUnit?: number | string | null;
  isActive?: boolean;
};

function SeasoningListContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const tabParam = searchParams.get("tab");

  // 页签一 = 调味品原料层（kind=seasoning）；其余页签 = 调料产物层，由调料类型字典驱动
  // （「类型就是分类」：字典在 设置 › 原料分类 › 调味品分类 维护，新增类型即新增页签）
  const { types } = useIngredientTypes("seasoning");
  const tabs = useMemo(
    () => [
      { value: ALL_TAB, label: "调味品" },
      ...(types ?? []).map((t) => ({ value: t.name, label: t.name })),
    ],
    [types]
  );
  const dictLoaded = types !== null;
  // URL tab 失效（类型被删除/改名）时兜底回「调味品」；字典尚未到达时先按 URL 参数占位，
  // 避免首屏把原料层也挂上（多发一次原料列表请求）
  const activeTab = tabs.some((t) => t.value === tabParam)
    ? (tabParam as string)
    : dictLoaded
      ? ALL_TAB
      : (tabParam ?? ALL_TAB);

  const [units, setUnits] = useState<Unit[]>([]);
  // 挂载缓存初始为空：只挂载当前生效页签（类型页签需等字典到达才能确定），避免多余请求
  const [mountedTabs, setMountedTabs] = useState<string[]>([]);
  const [createOpen, setCreateOpen] = useState(false);
  const [refreshTokens, setRefreshTokens] = useState<Record<string, number>>({});

  const refresh = useCallback((tab: string) => {
    setRefreshTokens((prev) => ({ ...prev, [tab]: (prev[tab] ?? 0) + 1 }));
  }, []);

  const refreshProductTabs = useCallback(() => {
    (types ?? []).forEach((t) => refresh(t.name));
  }, [types, refresh]);

  const fetchMeta = useCallback(async () => {
    try {
      // 调味品不挂分类树（归类走「调料分类」体系），只需拉单位字典
      const unitRes = await fetch("/api/units?page=1&pageSize=100");
      const unitJson = await unitRes.json();
      if (unitRes.ok) setUnits(unitJson.data || []);
    } catch {
      toast.error("获取筛选数据失败");
    }
  }, []);

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    fetchMeta();
  }, [fetchMeta]);

  // 字典异步到达后 URL 指定的类型页签才生效：把生效页签补进挂载缓存（页签保持挂载，切换不重拉）
  useEffect(() => {
    setMountedTabs((previous) => {
      if (previous.includes(activeTab)) return previous;
      const known =
        activeTab === ALL_TAB ||
        (dictLoaded && tabs.some((t) => t.value === activeTab));
      return known ? [...previous, activeTab] : previous;
    });
  }, [activeTab, dictLoaded, tabs]);
  /* eslint-enable react-hooks/set-state-in-effect */

  const handleTabChange = (next: string) => {
    if (!tabs.some((t) => t.value === next)) return;
    router.replace(`/ingredients/seasoning?tab=${encodeURIComponent(next)}`);
  };

  return (
    <PageShell
      variant="panel"
      header={
        <PageHeader
          variant="topbar"
          showBack
          backHref="/ingredients"
          title="调味品"
          description="调味品是原材料层，可转化为标准化调料（与香料产物同体系归档），供菜品 BOM 按克选用"
          actions={
            <SkeuButton onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" />
              新增调味品
            </SkeuButton>
          }
        />
      }
    >
      <div className="skeu-panel flex min-h-0 flex-1 flex-col overflow-hidden py-0 ring-0">
        <PageTabs
          tabs={tabs}
          value={activeTab}
          onChange={handleTabChange}
          ariaLabel="调味品分类视图"
        />
        <div className="flex min-h-0 flex-1 flex-col">
          {mountedTabs.includes(ALL_TAB) && (
            <div className={activeTab === ALL_TAB ? "contents" : "hidden"}>
              <SeasoningListPanel
                units={units}
                sourceKind="seasoning"
                refreshToken={refreshTokens[ALL_TAB] ?? 0}
                onTransformed={() => {
                  // 转化产物按类型落在各产物页签；页签保持挂载缓存，必须显式刷新
                  refreshProductTabs();
                }}
              />
            </div>
          )}
          {(types ?? []).map((t) => {
            const tab = t.name;
            return (
              mountedTabs.includes(tab) && (
                <div key={tab} className={activeTab === tab ? "contents" : "hidden"}>
                  <SeasoningProductListPanel
                    productType={t.name}
                    refreshToken={refreshTokens[tab] ?? 0}
                  />
                </div>
              )
            );
          })}
        </div>
      </div>

      <IngredientFormDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        units={units}
        mode="seasoning"
        onSuccess={() => {
          setCreateOpen(false);
          refresh(activeTab);
          // 新建产物/原料互不影响，但转化可能落在其他 Tab：全部刷新
          refresh(ALL_TAB);
          refreshProductTabs();
        }}
      />
    </PageShell>
  );
}

export default function SeasoningIngredientsPage() {
  return (
    <Suspense fallback={null}>
      <SeasoningListContent />
    </Suspense>
  );
}
