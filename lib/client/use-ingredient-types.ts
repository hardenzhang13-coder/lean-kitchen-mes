"use client";

import { useEffect, useState } from "react";

import type { IngredientTypeDomain, IngredientTypeLike } from "@/lib/shared/ingredient-type";

const CACHE_TTL_MS = 60_000;

type IngredientTypesState = {
  /** 启用中的类型行（选项源）；失败时为 null，调用方自行降级 */
  types: IngredientTypeLike[] | null;
  loading: boolean;
  error: boolean;
};

const cache = new Map<IngredientTypeDomain, { rows: IngredientTypeLike[]; expiresAt: number }>();
const inflight = new Map<IngredientTypeDomain, Promise<IngredientTypeLike[] | null>>();

async function fetchTypes(domain: IngredientTypeDomain): Promise<IngredientTypeLike[] | null> {
  const hit = cache.get(domain);
  if (hit && hit.expiresAt > Date.now()) return hit.rows;
  let pending = inflight.get(domain);
  if (!pending) {
    pending = (async () => {
      try {
        const res = await fetch(`/api/ingredient-types?domain=${domain}&all=1`);
        if (!res.ok) return null;
        const json = await res.json();
        const rows = Array.isArray(json?.data) ? (json.data as IngredientTypeLike[]) : null;
        if (!rows) return null;
        cache.set(domain, { rows, expiresAt: Date.now() + CACHE_TTL_MS });
        return rows;
      } catch {
        return null;
      } finally {
        inflight.delete(domain);
      }
    })();
    inflight.set(domain, pending);
  }
  return pending;
}

/**
 * 原材料类型字典数据源：调味品/香料表单的类型选项唯一来源。
 * 模块级 60s 缓存 + 并发去重；接口失败时 types 为 null，调用方降级展示。
 * domain 传 null 时不发请求（食材表单无类型字段）。
 */
export function useIngredientTypes(domain: IngredientTypeDomain | null): IngredientTypesState {
  // 不在 render 期读缓存（Date.now 纯度约束）；effect 内同步命中缓存立即返回
  const [state, setState] = useState<IngredientTypesState>({
    types: null,
    loading: domain != null,
    error: false,
  });

  useEffect(() => {
    if (domain == null) {
      setState({ types: null, loading: false, error: false });
      return;
    }
    let alive = true;
    fetchTypes(domain).then((rows) => {
      if (!alive) return;
      if (rows) {
        setState({ types: rows, loading: false, error: false });
      } else {
        setState({ types: null, loading: false, error: true });
      }
    });
    return () => {
      alive = false;
    };
  }, [domain]);

  return state;
}
