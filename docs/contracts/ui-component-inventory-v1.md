# 公共组件盘点 v1

> 快照基线：`874e59f5fa0e11514934234b684095578890bba1`；由代码扫描生成，不作为长期手维护文档。

| 文件 | 层级 | 导出 | 静态导入次数 | UI-Kit 引用 |
| --- | --- | --- | --- | --- |
| app/components/ui/app-dialog.tsx | 业务封装 | AppDialogSize, AppDialogContent | 40 | 是 |
| app/components/ui/app-toaster.tsx | 业务封装 | Toaster | 1 | 否 |
| app/components/ui/category-cascade-select.tsx | 业务封装 | CascadeCategoryL3, CascadeCategoryL2, CascadeCategory, CategoryCascadeSelect | 4 | 是 |
| app/components/ui/category-filter.tsx | 业务封装 | CategoryFilterL3, CategoryFilterL2, CategoryFilterNode, CategoryFilter | 4 | 否 |
| app/components/ui/category-tag.tsx | 业务封装 | CategoryTag | 8 | 是 |
| app/components/ui/code-text.tsx | 业务封装 | CodeText | 13 | 否 |
| app/components/ui/data-table.tsx | 业务封装 | ColumnDef, DataTable | 27 | 是 |
| app/components/ui/date-picker.tsx | 业务封装 | DatePicker | 6 | 是 |
| app/components/ui/date-range-picker.tsx | 业务封装 | DateRangeValue, DateRangePresetOption, DateRangePicker | 6 | 是 |
| app/components/ui/delete-confirm-dialog.tsx | 业务封装 | DeleteErrorInfo, DeleteConfirmDialog | 12 | 否 |
| app/components/ui/detail-section.tsx | 业务封装 | InfoPillTone, DetailSection, InfoCell | 5 | 是 |
| app/components/ui/discard-changes-dialog.tsx | 业务封装 | DiscardChangesDialog | 4 | 是 |
| app/components/ui/dish-status-tag.tsx | 业务封装 | DishStatusTag | 4 | 是 |
| app/components/ui/empty-state.tsx | 业务封装 | EmptyStateProps, EmptyState | 18 | 是 |
| app/components/ui/empty-value.tsx | 业务封装 | EmptyValue | 23 | 否 |
| app/components/ui/entry-card.tsx | 业务封装 | EntryCard | 1 | 否 |
| app/components/ui/form-controls.tsx | 业务封装 | Input, Textarea, BusinessNumberInputProps, BusinessNumberInput, BusinessNumberInputWithSuffixProps, BusinessNumberInputWithSuffix, BusinessFieldInputProps, BusinessFieldInput, ReadOnlyValueProps, ReadOnlyValue | 37 | 是 |
| app/components/ui/form-dialog.tsx | 业务封装 | FormDialog | 11 | 否 |
| app/components/ui/form-field.tsx | 业务封装 | FormField, FormSection, FormLayout | 24 | 是 |
| app/components/ui/image-preview-modal.tsx | 业务封装 | ImagePreviewModal | 0 | 否 |
| app/components/ui/import-dialog.tsx | 业务封装 | ImportField, ImportRow, ImportDialog | 2 | 否 |
| app/components/ui/info-tile.tsx | 业务封装 | InfoTile | 3 | 是 |
| app/components/ui/inventory-skeleton.tsx | 业务封装 | InventorySkeleton | 0 | 否 |
| app/components/ui/kpi-card.tsx | 业务封装 | KpiCard | 0 | 否 |
| app/components/ui/layout-wrapper.tsx | 业务封装 | LayoutWrapper | 1 | 否 |
| app/components/ui/list-toolbar.tsx | 业务封装 | ListToolbar | 15 | 否 |
| app/components/ui/loading-state.tsx | 业务封装 | LoadingState | 17 | 是 |
| app/components/ui/logo.tsx | 业务封装 | Logo | 2 | 否 |
| app/components/ui/meat-type-tag.tsx | 业务封装 | MeatTypeTag | 3 | 是 |
| app/components/ui/metric-card.tsx | 业务封装 | MetricCardTone, MetricCard | 4 | 是 |
| app/components/ui/page-header.tsx | 业务封装 | PageHeader | 21 | 是 |
| app/components/ui/page-shell.tsx | 业务封装 | PageShell | 18 | 是 |
| app/components/ui/page-tabs.tsx | 业务封装 | PageTabItem, PageTabs | 12 | 是 |
| app/components/ui/pagination.tsx | 业务封装 | Pagination | 3 | 否 |
| app/components/ui/portion-tag.tsx | 业务封装 | PortionTag | 8 | 是 |
| app/components/ui/purchase-category-tag.tsx | 业务封装 | PurchaseCategoryTag | 5 | 否 |
| app/components/ui/purchase-order-status-tag.tsx | 业务封装 | PurchaseOrderStatusTag | 4 | 否 |
| app/components/ui/record-dialog.tsx | 业务封装 | RecordDialogMode, RecordDialog, RecordViewItem, RecordView, SimpleForm, isRecordDirty | 11 | 是 |
| app/components/ui/record-sheet.tsx | 业务封装 | RecordSheetProps, RecordSheet, RecordActionsProps, RecordActions | 8 | 是 |
| app/components/ui/schedule-status-tag.tsx | 业务封装 | ScheduleStatusTag | 6 | 是 |
| app/components/ui/seasoning-type-tag.tsx | 业务封装 | SeasoningTypeTag | 7 | 是 |
| app/components/ui/section-tabs.tsx | 业务封装 | SectionTabItem, SectionTabs | 2 | 是 |
| app/components/ui/select-dialog.tsx | 业务封装 | SelectDialog | 2 | 否 |
| app/components/ui/select-field.tsx | 业务封装 | SelectField | 16 | 是 |
| app/components/ui/select-table-mode.tsx | 业务封装 | SelectTableColumn, SelectTableMode | 1 | 否 |
| app/components/ui/select-tile-mode.tsx | 业务封装 | SelectTileOption, SelectTileMode | 7 | 否 |
| app/components/ui/sidebar.tsx | 业务封装 | Sidebar | 1 | 否 |
| app/components/ui/simple-list-page.tsx | 业务封装 | SimpleListCtx, SimpleListSortable, SimpleListPageProps, SimpleListPage | 7 | 否 |
| app/components/ui/skeleton-table.tsx | 业务封装 | SkeletonTable | 1 | 否 |
| app/components/ui/skeu-button.tsx | 业务封装 | SkeuButtonVariant, SkeuButtonSize, SkeuButtonProps, SkeuButton | 68 | 是 |
| app/components/ui/skeu-chip.tsx | 业务封装 | ChipTone, ChipOption, SkeuChipTag, SkeuChipSelect | 9 | 是 |
| app/components/ui/skeu-combobox-trigger.tsx | 业务封装 | SkeuComboboxTrigger | 3 | 否 |
| app/components/ui/skeu-dot-select.tsx | 业务封装 | SkeuDotTone, SkeuDotOption, SkeuDotSelectProps, SkeuDotSelect | 6 | 是 |
| app/components/ui/skeu-list-select.tsx | 业务封装 | SkeuListDotTone, SkeuListSelectOption, SkeuListSelect | 3 | 是 |
| app/components/ui/skeu-row-action.tsx | 业务封装 | SkeuIconAction, SkeuActionTone, SkeuActionButton | 23 | 是 |
| app/components/ui/skeu-search.tsx | 业务封装 | SkeuSearchProps, SkeuSearch | 7 | 是 |
| app/components/ui/skeu-segmented.tsx | 业务封装 | SegmentedOption, SkeuSegmented | 9 | 是 |
| app/components/ui/skeu-toggle.tsx | 业务封装 | SkeuToggleProps, SkeuToggle | 1 | 是 |
| app/components/ui/status-badge.tsx | 业务封装 | StatusVariant, StatusBadge, statusToVariant | 18 | 是 |
| app/components/ui/tab-switcher.tsx | 业务封装 | TabSwitcher | 0 | 否 |
| app/components/ui/table-preview-dialog.tsx | 业务封装 | PreviewColumn, TablePreviewDialog | 0 | 否 |
| app/components/ui/tile-group.tsx | 业务封装 | TileGroupOption, TileGroup | 1 | 否 |
| app/components/ui/use-record-form.ts | 业务 Hook | RecordFormErrors, useRecordForm | 4 | 否 |
| app/components/ui/use-record-guard.ts | 业务 Hook | useRecordGuard | 2 | 否 |
| app/components/ui/user-menu.tsx | 业务封装 | UserMenu | 1 | 否 |
| app/components/ui/view-toggle.tsx | 业务封装 | ViewToggle | 0 | 否 |
| app/components/ui/workbench-dialog.tsx | 业务封装 | WorkbenchDialog | 7 | 是 |
| components/ui/alert.tsx | shadcn 原语 | — | 0 | 否 |
| components/ui/badge.tsx | shadcn 原语 | — | 0 | 否 |
| components/ui/button.tsx | shadcn 原语 | — | 9 | 是 |
| components/ui/calendar.tsx | shadcn 原语 | — | 2 | 否 |
| components/ui/card.tsx | shadcn 原语 | — | 12 | 否 |
| components/ui/dialog.tsx | shadcn 原语 | — | 45 | 是 |
| components/ui/dropdown-menu.tsx | shadcn 原语 | — | 2 | 否 |
| components/ui/input.tsx | shadcn 原语 | — | 1 | 否 |
| components/ui/label.tsx | shadcn 原语 | — | 2 | 否 |
| components/ui/popover.tsx | shadcn 原语 | — | 5 | 否 |
| components/ui/select.tsx | shadcn 原语 | — | 3 | 否 |
| components/ui/separator.tsx | shadcn 原语 | — | 0 | 否 |
| components/ui/sheet.tsx | shadcn 原语 | — | 1 | 否 |
| components/ui/skeleton.tsx | shadcn 原语 | — | 4 | 否 |
| components/ui/sonner.tsx | shadcn 原语 | — | 0 | 否 |
| components/ui/table.tsx | shadcn 原语 | — | 13 | 是 |
| components/ui/textarea.tsx | shadcn 原语 | — | 1 | 否 |
| components/ui/tooltip.tsx | shadcn 原语 | — | 4 | 否 |
