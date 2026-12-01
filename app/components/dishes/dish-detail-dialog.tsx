"use client";

import {
  Dialog,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { AppDialogContent } from "@/app/components/ui/app-dialog";
import { CodeText } from "@/app/components/ui/code-text";
import { DishStatusTag } from "@/app/components/ui/dish-status-tag";
import type { DishDetail } from "@/app/components/dish-form/types";
import { DishDetailActions } from "./dish-detail-actions";
import { DishDetailBody, formatDishDateTime } from "./dish-detail-body";
import { LoadingState } from "@/app/components/ui/loading-state";

/**
 * 菜品档案正面弹窗（预览）：列表行点击的详情入口（替代原半屏抽屉）。
 * 标题区挂编号 + 创建时间，操作簇完整置于右下页脚；内容体与路由详情页共用。
 */
export function DishDetailDialog({
  dish,
  loading,
  open,
  onOpenChange,
  onChanged,
  onDeleted,
}: {
  dish: DishDetail;
  loading: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onChanged: () => void;
  onDeleted: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <AppDialogContent
        size="workbench"
        className="flex h-[min(90dvh,760px)] max-h-[90vh] flex-col gap-0 p-0"
      >
        <div className="skeu-surface-muted flex items-start justify-between gap-4 rounded-t-[var(--sk-radius-lg)] border-b border-skeu-border px-6 py-4">
          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-2">
              <DialogTitle className="truncate text-lg">{dish.name}</DialogTitle>
              <DishStatusTag status={dish.status} />
            </div>
            <div className="flex items-center gap-3">
              <CodeText>{dish.code}</CodeText>
              <span className="text-sm text-muted-foreground">
                创建于 {formatDishDateTime(dish.createdAt)}
              </span>
            </div>
            <DialogDescription className="sr-only">
              菜品 {dish.name}（{dish.code}）的完整档案
            </DialogDescription>
          </div>
        </div>

        <div className="skeu-scroll min-h-[440px] flex-1 overflow-y-auto px-6 py-5">
          {loading ? (
            <LoadingState type="page" className="motion-reduce:animate-none" />
          ) : (
            <div className="animate-in fade-in-0 slide-in-from-bottom-1 duration-200 motion-reduce:animate-none">
              <DishDetailBody dish={dish} />
            </div>
          )}
        </div>

        <div className="flex min-h-[69px] shrink-0 flex-wrap items-center justify-end gap-2 border-t border-skeu-border px-6 py-4">
          {loading ? (
            <div
              className="h-9 w-56 animate-pulse rounded-md bg-muted motion-reduce:animate-none"
              aria-hidden="true"
            />
          ) : (
            <DishDetailActions
              dish={dish}
              onChanged={onChanged}
              onDeleted={() => {
                onOpenChange(false);
                onDeleted();
              }}
            />
          )}
        </div>
      </AppDialogContent>
    </Dialog>
  );
}
