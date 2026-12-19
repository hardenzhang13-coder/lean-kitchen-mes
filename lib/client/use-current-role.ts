"use client";

import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/client/api";

/** 读取当前登录角色（兼容保留；新代码请使用 useCurrentAccess）。 */
export function useCurrentRole(): string | null {
  const [role, setRole] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    apiFetch("/api/auth/me")
      .then(async (res) => {
        if (!res.ok) return;
        const data = await res.json();
        if (alive) setRole(data?.data?.user?.role ?? null);
      })
      .catch(() => {});
    return () => { alive = false; };
  }, []);
  return role;
}
