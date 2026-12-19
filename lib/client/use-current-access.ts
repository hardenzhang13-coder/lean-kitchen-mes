"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { apiFetch } from "@/lib/client/api";

export interface CurrentAccessState {
  role: string | null;
  permissions: string[];
  loading: boolean;
  hasPermission: (code: string) => boolean;
  hasAnyPermission: (codes: readonly string[]) => boolean;
}

/** 读取当前登录用户的角色与有效权限集合（只用于控制按钮显隐，权限判定仍以后端为准）。 */
export function useCurrentAccess(): CurrentAccessState {
  const [role, setRole] = useState<string | null>(null);
  const [permissions, setPermissions] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const res = await apiFetch("/api/auth/me");
        if (!res.ok) return;
        const json = await res.json();
        if (!alive) return;
        setRole(json?.data?.user?.role ?? null);
        setPermissions(Array.isArray(json?.data?.permissions) ? json.data.permissions : []);
      } catch {
        // 读取失败时按无权限处理
      } finally {
        if (alive) setLoading(false);
      }
    };
    load();
    return () => { alive = false; };
  }, []);

  const permissionSet = useMemo(() => new Set(permissions), [permissions]);
  const hasPermission = useCallback((code: string) => permissionSet.has(code), [permissionSet]);
  const hasAnyPermission = useCallback(
    (codes: readonly string[]) => codes.some((code) => permissionSet.has(code)),
    [permissionSet]
  );

  return { role, permissions, loading, hasPermission, hasAnyPermission };
}
