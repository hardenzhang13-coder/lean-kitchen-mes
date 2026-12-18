"use client";

import type { ReactNode } from "react";
import { Dialog, DialogTitle } from "@/components/ui/dialog";
import { AppDialogContent } from "@/app/components/ui/app-dialog";
import { cn } from "@/lib/shared/utils";

interface WorkbenchDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  headerAside?: ReactNode;
  className?: string;
  /** 需要完全消除弹窗级滚动条时，由子页面自行管理内部滚动 */
  bodyClassName?: string;
  disablePointerDismissal?: boolean;
}

/**
 * 三级页面默认形态：大弹窗内完成创建 / 编辑 / 查看，不再新开整页。
 * 头部与底部固定，只有中间内容区滚动。
 */
export function WorkbenchDialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
  headerAside,
  className,
  bodyClassName,
  disablePointerDismissal = false,
}: WorkbenchDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange} disablePointerDismissal={disablePointerDismissal}>
      <AppDialogContent
        size="workbench"
        className={cn(
          "flex h-[min(760px,calc(100dvh-24px))] max-h-[calc(100dvh-24px)] flex-col gap-0 overflow-hidden p-0",
          className
        )}
      >
        <div className="flex shrink-0 items-start justify-between gap-6 border-b border-skeu-border skeu-surface px-6 pt-6 pb-4 pr-16">
          <div className="min-w-0">
            <DialogTitle className="text-lg font-bold tracking-tight">{title}</DialogTitle>
            {description ? (
              <div className="mt-1 text-[13px] text-muted-foreground">
                {description}
              </div>
            ) : null}
          </div>
          {headerAside ? <div className="shrink-0 text-right">{headerAside}</div> : null}
        </div>

        <div className={cn("skeu-scroll min-h-0 flex-1 overflow-auto px-6 py-4", bodyClassName)}>
          {children}
        </div>

        {footer ? (
          <div className="shrink-0 border-t border-skeu-border bg-white px-6 pt-4 pb-5">
            {footer}
          </div>
        ) : null}
      </AppDialogContent>
    </Dialog>
  );
}
