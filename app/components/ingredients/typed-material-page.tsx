"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { Plus } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";

import { IngredientFormDialog } from "@/app/components/ingredients/ingredient-form-dialog";
import { SeasoningListPanel } from "@/app/components/ingredients/seasoning-list-panel";
import { SeasoningProductListPanel } from "@/app/components/ingredients/seasoning-product-list-panel";
import { PageHeader } from "@/app/components/ui/page-header";
import { PageShell } from "@/app/components/ui/page-shell";
import { PageTabs } from "@/app/components/ui/page-tabs";
import { SkeuButton } from "@/app/components/ui/skeu-button";
import { useIngredientTypes } from "@/lib/client/use-ingredient-types";
import {
  INGREDIENT_KIND_LABELS,
  type IngredientTypeDomain,
} from "@/lib/shared/ingredient-type";
import { apiFetch } from "@/lib/client/api";

type MaterialTab = "ingredients" | "products" | "sauces";

type Unit = {
  id: number;
  name: string;
  category: string;
  gramsPerUnit?: number | string | null;
  isActive?: boolean;
};

interface TypedMaterialPageProps {
  domain: IngredientTypeDomain;
  path: "/ingredients/seasoning" | "/ingredients/spice";
  title: string;
  description: string;
}

const LEGACY_PRODUCT_TABS = new Set([
  "单品调料",
  "复合调料",
  "东方香料",
  "西方香料",
]);

function resolveTab(
  tab: string | null,
  view: string | null,
  allowSauces: boolean
): MaterialTab {
  if (tab === "products" || view === "products") return "products";
  if (allowSauces && (tab === "sauces" || tab === "成品酱料")) return "sauces";
  if (tab && LEGACY_PRODUCT_TABS.has(tab)) return "products";
  return "ingredients";
}

function TypedMaterialContent({
  domain,
  path,
  title,
  description,
}: TypedMaterialPageProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { types } = useIngredientTypes(domain);
  const kindLabel = INGREDIENT_KIND_LABELS[domain];
  const allowSauces = domain === "seasoning";
  const tabParam = searchParams.get("tab");
  const viewParam = searchParams.get("view");
  const activeTab = resolveTab(tabParam, viewParam, allowSauces);

  const tabs = useMemo(
    () =>
      allowSauces
        ? [
            { value: "ingredients", label: "调味品" },
            { value: "products", label: "调料清单" },
            { value: "sauces", label: "酱料清单" },
          ]
        : [
            { value: "ingredients", label: "香料" },
            { value: "products", label: "香料清单" },
          ],
    [allowSauces]
  );

  const sauceL1Id = useMemo(
    () => types?.find((row) => row.name === "成品酱料")?.id ?? null,
    [types]
  );

  const [units, setUnits] = useState<Unit[]>([]);
  const [createOpen, setCreateOpen] = useState(false);
  const [refreshToken, setRefreshToken] = useState(0);

  const refresh = useCallback(() => {
    setRefreshToken((value) => value + 1);
  }, []);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const res = await apiFetch("/api/units?page=1&pageSize=100");
        const json: unknown = await res.json();
        if (!res.ok || !alive) return;
        const rows =
          typeof json === "object" &&
          json !== null &&
          "data" in json &&
          Array.isArray((json as { data?: unknown }).data)
            ? (json as { data: Unit[] }).data
            : [];
        setUnits(rows);
      } catch {
        if (alive) toast.error("获取筛选数据失败");
      }
    };
    void load();
    return () => {
      alive = false;
    };
  }, []);

  // 旧 URL 兼容：?view=products / ?tab=单品调料 / ?tab=成品酱料 转为新页签。
  useEffect(() => {
    if (tabParam !== "ingredients" && tabParam !== "products" && !(allowSauces && tabParam === "sauces")) {
      if (tabParam === null && viewParam === null) return;
      const next = resolveTab(tabParam, viewParam, allowSauces);
      router.replace(`${path}?tab=${next}`);
    }
  }, [allowSauces, path, router, tabParam, viewParam]);

  const changeTab = (value: string) => {
    if (!tabs.some((tab) => tab.value === value)) return;
    router.replace(`${path}?tab=${value}`);
  };

  return (
    <PageShell
      variant="panel"
      header={
        <PageHeader
          variant="topbar"
          showBack
          backHref="/ingredients"
          title={title}
          description={description}
          actions={
            activeTab === "ingredients" ? (
              <SkeuButton onClick={() => setCreateOpen(true)}>
                <Plus className="h-4 w-4" />
                新增{kindLabel}
              </SkeuButton>
            ) : undefined
          }
        />
      }
    >
      <div className="skeu-panel flex min-h-0 flex-1 flex-col overflow-hidden py-0 ring-0">
        <PageTabs
          tabs={tabs}
          value={activeTab}
          onChange={changeTab}
          ariaLabel={`${kindLabel}清单视图`}
        />
        <div className="flex min-h-0 flex-1 flex-col">
          {activeTab === "ingredients" ? (
            <SeasoningListPanel
              units={units}
              types={types ?? []}
              sourceKind={domain}
              refreshToken={refreshToken}
              onTransformed={refresh}
            />
          ) : activeTab === "sauces" ? (
            <SeasoningProductListPanel
              sourceKind={domain}
              types={types ?? []}
              fixedL1Id={sauceL1Id}
              refreshToken={refreshToken}
            />
          ) : (
            <SeasoningProductListPanel
              sourceKind={domain}
              types={types ?? []}
              refreshToken={refreshToken}
            />
          )}
        </div>
      </div>

      <IngredientFormDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        units={units}
        mode={domain}
        onSuccess={() => {
          setCreateOpen(false);
          refresh();
        }}
      />
    </PageShell>
  );
}

export function TypedMaterialPage(props: TypedMaterialPageProps) {
  return (
    <Suspense fallback={null}>
      <TypedMaterialContent {...props} />
    </Suspense>
  );
}
