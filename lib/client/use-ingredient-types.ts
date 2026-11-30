"use client";

import { useEffect, useState } from "react";

import type {
  IngredientTypeDomain,
  IngredientTypeL1Like,
} from "@/lib/shared/ingredient-type";

type IngredientTypesState = {
  /** 启用中的一级 + 二级分类树；失败时为 null */
  types: IngredientTypeL1Like[] | null;
  loading: boolean;
  error: boolean;
};

type TypesSnapshot = {
  domain: IngredientTypeDomain | null;
  rows: IngredientTypeL1Like[] | null;
  error: boolean;
};

const inflight = new Map<
  IngredientTypeDomain,
  Promise<IngredientTypeL1Like[] | null>
>();

async function fetchTypes(
  domain: IngredientTypeDomain
): Promise<IngredientTypeL1Like[] | null> {
  const existing = inflight.get(domain);
  if (existing) return existing;
  const pending = (async () => {
    try {
      const res = await fetch(`/api/ingredient-types?domain=${domain}&all=1`, {
        cache: "no-store",
      });
      if (!res.ok) return null;
      const json: unknown = await res.json();
      if (
        typeof json !== "object" ||
        json === null ||
        !("data" in json) ||
        !Array.isArray((json as { data?: unknown }).data)
      ) {
        return null;
      }
      return (json as { data: IngredientTypeL1Like[] }).data;
    } catch {
      return null;
    } finally {
      inflight.delete(domain);
    }
  })();
  inflight.set(domain, pending);
  return pending;
}

/**
 * 调味品/香料分类树唯一客户端数据源。
 * 不做跨页面 TTL 缓存：设置页维护分类后返回业务页必须立即看到最新定义。
 */
export function useIngredientTypes(
  domain: IngredientTypeDomain | null
): IngredientTypesState {
  const [snapshot, setSnapshot] = useState<TypesSnapshot>({
    domain: null,
    rows: null,
    error: false,
  });

  useEffect(() => {
    if (domain == null) return;
    let alive = true;

    const load = () => {
      fetchTypes(domain).then((rows) => {
        if (!alive) return;
        setSnapshot({ domain, rows, error: rows == null });
      });
    };
    load();
    const refresh = () => load();
    window.addEventListener("focus", refresh);
    window.addEventListener("pageshow", refresh);
    return () => {
      alive = false;
      window.removeEventListener("focus", refresh);
      window.removeEventListener("pageshow", refresh);
    };
  }, [domain]);

  if (domain == null) return { types: null, loading: false, error: false };

  const fresh = snapshot.domain === domain;
  const types = fresh ? snapshot.rows : null;
  const error = fresh ? snapshot.error : false;
  return { types, loading: types == null && !error, error };
}
