"use client";

import { usePathname } from "next/navigation";
import { cn } from "@/lib/shared/utils";
import { Sidebar } from "./sidebar";

export function LayoutWrapper({
  children,
  user,
  permissions = [],
}: {
  children: React.ReactNode;
  user: { username: string; name?: string | null; role?: string | null } | null;
  permissions?: string[];
}) {
  const pathname = usePathname();
  const isLogin = pathname === "/login";

  return (
    <>
      {!isLogin && <Sidebar user={user} permissions={permissions} />}
      <main
        className={cn(
          "flex min-h-dvh min-w-0 flex-1 flex-col",
          !isLogin && "ml-20"
        )}
      >
        {children}
      </main>
    </>
  );
}
