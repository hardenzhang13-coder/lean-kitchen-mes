"use client";

import { useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Boxes,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  History,
  Inbox,
  Layers3,
  Lock,
  Minus,
  PackageOpen,
  Pencil,
  Plus,
  PlusCircle,
  Power,
  PowerOff,
  RotateCcw,
  Save,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  BusinessFieldInput,
  BusinessNumberInput,
  BusinessNumberInputWithSuffix,
  Input,
  ReadOnlyValue,
  Textarea,
} from "@/app/components/ui/form-controls";
import { AppDialogContent } from "@/app/components/ui/app-dialog";
import { WorkbenchDialog } from "@/app/components/ui/workbench-dialog";
import { EmptyState } from "@/app/components/ui/empty-state";
import { DataTable } from "@/app/components/ui/data-table";
import {
  FormField,
  FormLayout,
  FormSection,
} from "@/app/components/ui/form-field";
import { InfoTile } from "@/app/components/ui/info-tile";
import { DetailSection, InfoCell } from "@/app/components/ui/detail-section";
import { DiscardChangesDialog } from "@/app/components/ui/discard-changes-dialog";
import {
  RecordDialog,
  RecordView,
  SimpleForm,
  isRecordDirty,
} from "@/app/components/ui/record-dialog";
import { PortionTag } from "@/app/components/ui/portion-tag";
import { MeatTypeTag } from "@/app/components/ui/meat-type-tag";
import {
  SkeuChipSelect,
  SkeuChipTag,
  type ChipOption,
} from "@/app/components/ui/skeu-chip";
import { ROLE_OPTIONS } from "@/lib/shared/roles";
import { LoadingState } from "@/app/components/ui/loading-state";
import { PageHeader } from "@/app/components/ui/page-header";
import { PageShell } from "@/app/components/ui/page-shell";
import {
  RecordActions,
  RecordSheet,
} from "@/app/components/ui/record-sheet";
import { SectionTabs } from "@/app/components/ui/section-tabs";
import { StatusBadge } from "@/app/components/ui/status-badge";
import { DishStatusTag } from "@/app/components/ui/dish-status-tag";
import { CategoryTag } from "@/app/components/ui/category-tag";
import { ScheduleStatusTag } from "@/app/components/ui/schedule-status-tag";
import { SeasoningTypeTag } from "@/app/components/ui/seasoning-type-tag";
import { SelectField } from "@/app/components/ui/select-field";
import { DatePicker } from "@/app/components/ui/date-picker";
import { DateRangePicker, type DateRangeValue } from "@/app/components/ui/date-range-picker";
import { PURCHASE_DATE_RANGE_PRESETS } from "@/app/components/purchase/purchase-date-range";
import { MetricCard } from "@/app/components/ui/metric-card";
import { SkeuButton } from "@/app/components/ui/skeu-button";
import { SkeuSearch } from "@/app/components/ui/skeu-search";
import { SkeuDotSelect, type SkeuDotOption } from "@/app/components/ui/skeu-dot-select";
import {
  SkeuListSelect,
  type SkeuListSelectOption,
} from "@/app/components/ui/skeu-list-select";
import { SkeuToggle } from "@/app/components/ui/skeu-toggle";
import { PageTabs } from "@/app/components/ui/page-tabs";
import { SkeuSegmented } from "@/app/components/ui/skeu-segmented";
import {
  SkeuActionButton,
  SkeuIconAction,
} from "@/app/components/ui/skeu-row-action";
import {
  CategoryCascadeSelect,
  type CascadeCategory,
} from "@/app/components/ui/category-cascade-select";
import {
  PermissionMatrix,
  countPermissionsByDomain,
  type PermissionItem,
} from "@/app/components/ui/permission-matrix";

type KitTab = "patterns" | "forms" | "feedback" | "materials";

const semanticColors = [
  { label: "主操作", className: "bg-primary" },
  { label: "成功", className: "bg-[var(--status-success)]" },
  { label: "警告", className: "bg-[var(--status-warning)]" },
  { label: "危险", className: "bg-[var(--status-danger)]" },
  { label: "信息", className: "bg-[var(--status-info)]" },
  { label: "中性", className: "bg-secondary" },
];

const MATERIAL_INDUSTRY_OPTIONS = [
  { value: "veg", label: "蔬菜" },
  { value: "meat", label: "畜肉" },
  { value: "aquatic", label: "水产" },
];

const MATERIAL_STATUS_OPTIONS: SkeuDotOption[] = [
  { value: "all", label: "全部", tone: "all" },
  { value: "active", label: "启用中", tone: "success" },
  { value: "inactive", label: "已停用", tone: "warning" },
];

const MEAT_FILTER_OPTIONS: SkeuDotOption[] = [
  { value: "", label: "全部", tone: "all" },
  { value: "荤菜", label: "荤菜", tone: "danger" },
  { value: "小荤菜", label: "小荤菜", tone: "rose" },
  { value: "素菜", label: "素菜", tone: "green" },
];

const DISH_CATEGORY_OPTIONS: SkeuListSelectOption[] = [
  { value: "1", label: "猪肉类" },
  { value: "2", label: "牛肉类" },
  { value: "3", label: "禽蛋类" },
  { value: "4", label: "水产类" },
  { value: "5", label: "蔬菜类" },
  { value: "6", label: "豆制品类" },
  { value: "7", label: "菌菇类" },
  { value: "8", label: "汤品类" },
];

const UNIT_CHIP_OPTIONS: ChipOption[] = [
  { value: "weight", label: "重量", tone: "orange" },
  { value: "volume", label: "体积", tone: "blue" },
  { value: "count", label: "计数", tone: "violet" },
  { value: "other", label: "其他", tone: "slate" },
];

const MATERIAL_SHADOWS = [
  { label: "1 级 · 贴合", className: "shadow-sk-1" },
  { label: "2 级 · 面板", className: "shadow-sk-2" },
  { label: "3 级 · 浮层", className: "shadow-sk-3" },
];

function MaterialKit() {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [meatFilter, setMeatFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [expanded, setExpanded] = useState(false);
  const [unitCategory, setUnitCategory] = useState("weight");
  const [industry, setIndustry] = useState("veg");
  const [date, setDate] = useState("2026-11-21");
  const [dateRange, setDateRange] = useState<DateRangeValue>({ startDate: "2026-11-21", endDate: "2026-11-21" });
  const [text, setText] = useState("");
  const [pageTab, setPageTab] = useState("stock");
  const [segment, setSegment] = useState("all");

  return (
    <div className="space-y-6">
      <section className="space-y-4">
        <div>
          <h2 className="text-lg font-semibold">三种表面</h2>
          <p className="text-sm text-muted-foreground">
            结构材质只做薄纸 + 压边；实体材质才允许投影；表格、表单字段和正文保持平面。
          </p>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          <div className="rounded-xl border border-skeu-border bg-card p-4">
            <div className="text-sm font-semibold">平面</div>
            <p className="mt-1 text-xs text-muted-foreground">表格、表单字段、正文</p>
          </div>
          <div className="skeu-panel p-4">
            <div className="text-sm font-semibold">纸面</div>
            <p className="mt-1 text-xs text-muted-foreground">面板、工具条、分页条</p>
          </div>
          <div className="skeu-input p-4">
            <div className="text-sm font-semibold">内凹</div>
            <p className="mt-1 text-xs text-muted-foreground">输入框、搜索、轨道</p>
          </div>
        </div>
      </section>

      <section className="space-y-4">
        <div>
          <h2 className="text-lg font-semibold">阴影阶梯</h2>
          <p className="text-sm text-muted-foreground">
            一屏三影：每屏最多三个带投影的实体，浮层与弹窗不计。
          </p>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {MATERIAL_SHADOWS.map((item) => (
            <div
              key={item.label}
              className={`rounded-xl border border-skeu-border bg-card p-4 ${item.className}`}
            >
              <div className="text-sm font-semibold">{item.label}</div>
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="text-lg font-semibold">按钮族</h2>
        <div className="flex flex-wrap gap-2 rounded-xl border bg-card p-4">
          <SkeuButton>主操作</SkeuButton>
          <SkeuButton variant="outline">描边</SkeuButton>
          <SkeuButton variant="secondary">次级</SkeuButton>
          <SkeuButton variant="ghost">幽灵</SkeuButton>
          <SkeuButton variant="danger">危险</SkeuButton>
          <SkeuButton variant="warn">警示</SkeuButton>
          <SkeuButton disabled>禁用</SkeuButton>
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="text-lg font-semibold">指标卡</h2>
        <div className="grid gap-3 rounded-xl border bg-card p-4 sm:grid-cols-2 xl:grid-cols-4">
          <MetricCard icon={Boxes} label="采购金额" value="¥563.00" tone="orange" />
          <MetricCard icon={ClipboardList} label="采购单" value={3} tone="blue" />
          <MetricCard icon={PackageOpen} label="食材明细" value={4} tone="green" />
          <MetricCard icon={Layers3} label="供应商" value={3} tone="violet" />
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="text-lg font-semibold">输入族</h2>
        <div className="grid gap-4 rounded-xl border bg-card p-4 md:grid-cols-2">
          <Input placeholder="单行输入" />
          <Textarea
            placeholder="多行输入"
            rows={3}
            value={text}
            onChange={(event) => setText(event.target.value)}
          />
          <SelectField
            value={industry}
            onChange={setIndustry}
            options={MATERIAL_INDUSTRY_OPTIONS}
          />
          <DatePicker value={date} onChange={setDate} showWeekday />
          <DateRangePicker value={dateRange} onChange={setDateRange} referenceDate="2026-11-21" presets={PURCHASE_DATE_RANGE_PRESETS} />
          <SkeuSearch
            value={search}
            onChange={setSearch}
            placeholder="搜索编号或名称..."
          />
          <SkeuDotSelect
            value={status}
            onChange={setStatus}
            options={MATERIAL_STATUS_OPTIONS}
          />
          <SkeuListSelect
            value={categoryFilter}
            onChange={setCategoryFilter}
            options={DISH_CATEGORY_OPTIONS}
            ariaLabel="类别筛选"
            allLabel="全部类别"
            searchable
            searchPlaceholder="搜索类别..."
            className="w-[160px]"
          />
          <SkeuDotSelect
            value={meatFilter}
            onChange={setMeatFilter}
            options={MEAT_FILTER_OPTIONS}
            aria-label="荤素筛选"
          />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <SkeuToggle
            checked={expanded}
            onCheckedChange={setExpanded}
            label={expanded ? "全部收起" : "全部展开"}
          />
          <span className="text-sm text-muted-foreground">
            用于列表的展开/收起，不用于业务状态。
          </span>
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="text-lg font-semibold">标签族</h2>
        <div className="flex flex-wrap items-center gap-2 rounded-xl border bg-card p-4">
          <StatusBadge status="进行中" />
          <StatusBadge status="已完成" />
          <StatusBadge status="待生效" />
          <StatusBadge status="已作废" />
          <StatusBadge status="草稿" />
          <CategoryTag l1Code="VEG" name="蔬菜" />
          <PortionTag portion="社区·2份" />
          <MeatTypeTag type="荤菜" />
          <MeatTypeTag type="小荤菜" />
          <MeatTypeTag type="素菜" />
          <ScheduleStatusTag status="进行中" />
          <DishStatusTag status="published" />
          <SeasoningTypeTag type="单品调料" />
          <SeasoningTypeTag type="复合调料" />
          <SeasoningTypeTag type="成品酱料" />
          <SeasoningTypeTag type="东方香料" />
          <SeasoningTypeTag type="西方香料" />
          <SeasoningTypeTag type="自定义类型" />
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="text-lg font-semibold">有色枚举</h2>
        <p className="text-sm text-muted-foreground">
          取值自带识别色时（单位分类等）：列表只读用 `SkeuChipTag`，表单选择用
          `SkeuChipSelect`，两者共用同一色板。
        </p>
        <div className="space-y-3 rounded-xl border bg-card p-4">
          <div className="flex flex-wrap items-center gap-2">
            {UNIT_CHIP_OPTIONS.map((option) => (
              <SkeuChipTag key={option.value} tone={option.tone}>
                {option.label}
              </SkeuChipTag>
            ))}
            {ROLE_OPTIONS.map((role) => (
              <SkeuChipTag key={role.value} tone={role.tone}>
                {role.label}
              </SkeuChipTag>
            ))}
          </div>
          <SkeuChipSelect
            ariaLabel="有色枚举示例"
            value={unitCategory}
            onChange={setUnitCategory}
            options={UNIT_CHIP_OPTIONS}
          />
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="text-lg font-semibold">行操作</h2>
        <div className="flex flex-wrap items-center gap-2 rounded-xl border bg-card p-4">
          <SkeuIconAction
            label="上移"
            tip="上移"
            icon={<ArrowUp className="h-4 w-4" />}
          />
          <SkeuIconAction
            label="下移"
            tip="下移"
            icon={<ArrowDown className="h-4 w-4" />}
          />
          <SkeuActionButton
            label="删除"
            tone="danger"
            icon={<Trash2 className="h-3.5 w-3.5" />}
          />
          <SkeuActionButton
            label="停用"
            tone="warn"
            icon={<Power className="h-3.5 w-3.5" />}
          />
          <SkeuActionButton
            label="编辑"
            icon={<Pencil className="h-3.5 w-3.5" />}
          />
          <SkeuActionButton
            label="添加二级"
            tone="primary"
            icon={<PlusCircle className="h-3.5 w-3.5" />}
          />
        </div>
      </section>

      <section className="space-y-4">
        <div>
          <h2 className="text-lg font-semibold">一级页签 / 二级分段</h2>
          <p className="text-sm text-muted-foreground">
            一级页签切换整份列表；二级分段只做状态 / 类型 / 范围筛选，放在工具条内。
          </p>
        </div>
        <PageTabs
          tabs={[
            { value: "stock", label: "当前库存", icon: Boxes },
            { value: "outbound", label: "出库单", icon: ClipboardList },
            { value: "ledger", label: "出入库流水", icon: History },
          ]}
          value={pageTab}
          onChange={setPageTab}
        />
        <SkeuSegmented
          value={segment}
          onChange={setSegment}
          options={[
            { value: "all", label: "全部" },
            { value: "pending", label: "待生效" },
            { value: "active", label: "进行中" },
          ]}
          ariaLabel="状态筛选"
        />
      </section>

      <section className="space-y-4">
        <div>
          <h2 className="text-lg font-semibold">缺省态</h2>
          <p className="text-sm text-muted-foreground">
            浮雕图标盘 + 同心环 + 说明 + 主操作；列表空态直接占满列表区。
          </p>
        </div>
        <div className="rounded-xl border border-skeu-border bg-card">
          <EmptyState
            title="暂无原料"
            description="录入第一条原料后，它会出现在这里；也可以先批量导入。"
            action={<SkeuButton variant="primary">新增原料</SkeuButton>}
          />
        </div>
      </section>

      <section className="space-y-4">
        <div>
          <h2 className="text-lg font-semibold">标准简单表（SimpleListPage）</h2>
          <p className="text-sm text-muted-foreground">
            设置类简单 CRUD 清单的唯一模板：搜索 + 状态圆点筛选；设置模块主字段只加粗
            （业务列表才上主题色），空值统一 <code className="text-xs">EmptyValue</code>；行操作统一
            带文字幽灵态，从左到右 排序（纯图标）→ 删除（红）→ 启停（琥珀/绿）→ 编辑，
            主操作最右；删除确认走 DeleteConfirmDialog。开 <code className="text-xs">sortable</code>{" "}
            即在操作列最左插入上移 / 下移纯图标按钮，首行禁用上移、末行禁用下移，
            搜索或状态筛选生效时整体禁用并提示「搜索时不可排序」。新页面直接复用
            <code className="mx-1 text-xs">SimpleListPage</code>，不再手工拼骨架。
          </p>
        </div>
        <div className="skeu-panel overflow-hidden">
          <div className="skeu-panel-toolbar flex flex-wrap items-center gap-2 px-5 py-4">
            <SkeuSearch
              value={search}
              onChange={setSearch}
              placeholder="搜索名称或分类..."
            />
            <SkeuDotSelect
              value={status}
              onChange={setStatus}
              options={MATERIAL_STATUS_OPTIONS}
            />
          </div>
          <div className="skeu-table-scroll skeu-scroll overflow-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-[48px]">序号</TableHead>
                  <TableHead>名称</TableHead>
                  <TableHead>说明</TableHead>
                  <TableHead>状态</TableHead>
                  <TableHead className="text-right">操作</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                <TableRow>
                  <TableCell className="text-muted-foreground">1</TableCell>
                  <TableCell className="font-semibold">斤</TableCell>
                  <TableCell className="text-muted-foreground">重量类基准单位</TableCell>
                  <TableCell>
                    <StatusBadge status="启用中" />
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center justify-end gap-0.5">
                      <SkeuIconAction
                        label="上移 斤"
                        tip="上移"
                        disabled
                        icon={<ChevronUp className="h-4 w-4" />}
                      />
                      <SkeuIconAction
                        label="下移 斤"
                        tip="下移"
                        icon={<ChevronDown className="h-4 w-4" />}
                      />
                      <SkeuActionButton
                        label="删除"
                        tone="danger"
                        icon={<Trash2 className="h-3.5 w-3.5" />}
                      />
                      <SkeuActionButton
                        label="停用"
                        tone="warn"
                        icon={<PowerOff className="h-3.5 w-3.5" />}
                      />
                      <SkeuActionButton
                        label="编辑"
                        icon={<Pencil className="h-3.5 w-3.5" />}
                      />
                    </div>
                  </TableCell>
                </TableRow>
                <TableRow>
                  <TableCell className="text-muted-foreground">2</TableCell>
                  <TableCell className="font-semibold">克</TableCell>
                  <TableCell className="text-muted-foreground">—</TableCell>
                  <TableCell>
                    <StatusBadge status="已停用" />
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center justify-end gap-0.5">
                      <SkeuIconAction
                        label="上移 克"
                        tip="上移"
                        icon={<ChevronUp className="h-4 w-4" />}
                      />
                      <SkeuIconAction
                        label="下移 克"
                        tip="下移"
                        disabled
                        icon={<ChevronDown className="h-4 w-4" />}
                      />
                      <SkeuActionButton
                        label="删除"
                        tone="danger"
                        icon={<Trash2 className="h-3.5 w-3.5" />}
                      />
                      <SkeuActionButton
                        label="启用"
                        tone="ok"
                        icon={<Power className="h-3.5 w-3.5" />}
                      />
                      <SkeuActionButton
                        label="编辑"
                        icon={<Pencil className="h-3.5 w-3.5" />}
                      />
                    </div>
                  </TableCell>
                </TableRow>
              </TableBody>
            </Table>
          </div>
          <div className="skeu-panel-foot flex items-center justify-between">
            <span className="text-[13px] font-semibold text-primary">共 2 条</span>
            <span className="text-[13px] text-muted-foreground">
              上一页 · 1 · 下一页
            </span>
          </div>
        </div>
      </section>

      <section className="space-y-4">
        <div>
          <h2 className="text-lg font-semibold">排程拟物件（2026-11-22）</h2>
          <p className="text-sm text-muted-foreground">
            去排菜弹窗与排程看板卡片的专用件：菜品选择卡、已选卡、筛选片、索引卡。
            三态着色只落在索引卡舌片与头部，卡身保持中性纸面；
            待生效带活页本装订条（.skeu-index-binding），已完成带撕边便签底（.skeu-index-tear）。
            卡中部明细区左右与头部框内文字对齐（.skeu-index-list）；「查看更多」唤起弹窗看全量清单。
          </p>
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="space-y-3 rounded-xl border bg-card p-4">
            <div className="text-sm font-semibold">菜品选择卡 · skeu-dish-card</div>
            <div className="grid grid-cols-2 gap-2.5">
              <button type="button" data-on="true" className="skeu-dish-card p-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex h-[22px] items-center rounded-full bg-[#f4f1eb] px-1.5 text-xs font-bold text-[#6d675f]">
                    猪肉类
                  </span>
                  <span className="skeu-pick-dot">
                    <Check strokeWidth={3} />
                  </span>
                </div>
                <div className="mt-2 truncate pr-5 text-sm font-bold text-[#36312a]">红烧肉</div>
                <div className="mt-0.5 font-mono text-xs text-muted-foreground">DSH-PORK-0001</div>
                <div className="mt-2 flex items-center justify-between gap-2">
                  <PortionTag portion="单人份" className="h-[22px] px-1.5 text-xs" />
                  <span className="font-mono text-[13px] font-bold text-[#7a4a2a] tabular-nums">
                    ¥16.00
                  </span>
                </div>
              </button>
              <button type="button" data-on="false" className="skeu-dish-card p-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex h-[22px] items-center rounded-full bg-[#f4f1eb] px-1.5 text-xs font-bold text-[#6d675f]">
                    蔬菜类
                  </span>
                  <span className="skeu-pick-dot">
                    <Check strokeWidth={3} />
                  </span>
                </div>
                <div className="mt-2 truncate pr-5 text-sm font-bold text-[#36312a]">清炒时蔬</div>
                <div className="mt-0.5 font-mono text-xs text-muted-foreground">DSH-VEG-0003</div>
                <div className="mt-2 flex items-center justify-between gap-2">
                  <PortionTag portion="社区·2份" className="h-[22px] px-1.5 text-xs" />
                  <span className="font-mono text-[13px] font-bold text-[#7a4a2a] tabular-nums">
                    ¥8.00
                  </span>
                </div>
              </button>
            </div>
            <div className="text-sm font-semibold">已选卡 · skeu-picked-card（最新选中在前）</div>
            <div className="skeu-picked-card grid grid-cols-[minmax(0,1fr)_auto] gap-2.5 px-3 py-2.5 pl-4">
              <div className="min-w-0">
                <div className="truncate text-sm font-bold text-[#2f4237]">红烧肉</div>
                <div className="mt-1 flex flex-wrap items-center gap-1 text-xs text-[#687a70]">
                  <span className="inline-flex h-5 items-center rounded-full border border-[#d4e3d9] bg-white/75 px-1.5 text-xs font-bold text-[#5d7265]">
                    猪肉类
                  </span>
                  <PortionTag portion="单人份" className="h-5 text-xs" />
                  <span className="font-mono font-bold">¥16.00</span>
                </div>
              </div>
              <button
                type="button"
                aria-label="移除示例"
                className="skeu-icon-btn size-7 shrink-0 text-muted-foreground"
              >
                <X className="h-3.5 w-3.5" />
              </button>
              <div className="col-span-2 mt-1.5 flex items-center justify-end gap-1.5">
                <SkeuButton size="icon-sm" variant="outline" aria-label="减少份数">
                  <Minus className="h-3 w-3" />
                </SkeuButton>
                <span className="skeu-input grid h-7 w-14 place-items-center font-mono text-sm font-bold">
                  12
                </span>
                <SkeuButton size="icon-sm" variant="outline" aria-label="增加份数">
                  <Plus className="h-3 w-3" />
                </SkeuButton>
                <span className="ml-1 text-xs text-muted-foreground">份</span>
              </div>
            </div>
            <div className="text-sm font-semibold">筛选片 · skeu-fchip</div>
            <div className="flex flex-wrap gap-1.5">
              <button type="button" data-on="true" className="skeu-fchip">全部</button>
              <button type="button" data-on="false" className="skeu-fchip">猪肉类</button>
              <button type="button" data-on="false" className="skeu-fchip">¥10 - ¥20</button>
            </div>
          </div>
          <div className="space-y-3 rounded-xl border bg-card p-4">
            <div className="text-sm font-semibold">排程索引卡 · skeu-index-card</div>
            {(["待生效", "进行中", "已完成"] as const).map((status) => (
              <article key={status} className="skeu-index-card" data-status={status}>
                <span className="skeu-index-tab" aria-hidden />
                <span className="skeu-index-binding" aria-hidden>
                  <span className="skeu-index-rings">
                    {[0, 1, 2, 3, 4].map((ring) => (
                      <span key={ring} className="skeu-index-ring" />
                    ))}
                  </span>
                </span>
                <div className="skeu-index-body flex min-h-0 flex-1 flex-col">
                  <div className="skeu-index-head">
                    <div className="grid grid-cols-[minmax(0,1fr)_68px] items-center gap-3">
                      <div className="min-w-0">
                        <span className="block text-xs font-bold tracking-[0.12em] text-muted-foreground">
                          门店
                        </span>
                        <h3 className="mt-0.5 truncate text-xl leading-tight font-bold text-[color:var(--ic-head)]">
                          新金食堂
                        </h3>
                      </div>
                      <div className="skeu-datebox">
                        <b className="text-[22px] leading-none font-bold tabular-nums">24</b>
                        <span className="mt-1 text-xs font-bold">11月 · 周二</span>
                      </div>
                    </div>
                  </div>
                  <div className="skeu-index-list mt-2.5">
                    <div className="grid h-[31px] grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-b border-[color:var(--ic-row)]">
                      <span className="truncate text-[13px] font-semibold text-[color:var(--ic-body)]">
                        红烧肉
                      </span>
                      <span className="text-[13px] font-bold text-[color:var(--ic-head)] tabular-nums">
                        20<small className="ml-0.5 text-xs font-normal text-muted-foreground">份</small>
                      </span>
                    </div>
                    <div className="grid h-[31px] grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-b border-[color:var(--ic-row)]">
                      <span className="truncate text-[13px] font-semibold text-[color:var(--ic-body)]">
                        番茄炒蛋
                      </span>
                      <span className="text-[13px] font-bold text-[color:var(--ic-head)] tabular-nums">
                        16<small className="ml-0.5 text-xs font-normal text-muted-foreground">份</small>
                      </span>
                    </div>
                    <div className="grid h-[31px] grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-b border-[color:var(--ic-row)]">
                      <span className="truncate text-[13px] font-semibold text-[color:var(--ic-body)]">
                        清炒时蔬
                      </span>
                      <span className="text-[13px] font-bold text-[color:var(--ic-head)] tabular-nums">
                        12<small className="ml-0.5 text-xs font-normal text-muted-foreground">份</small>
                      </span>
                    </div>
                    <div className="flex h-[30px] items-center justify-between">
                      <span className="text-xs font-semibold text-muted-foreground">
                        还有 5 道
                      </span>
                      <span className="h-6 rounded-md px-1.5 text-xs font-bold text-[#77695a]">
                        查看更多
                      </span>
                    </div>
                  </div>
                </div>
                <footer className="skeu-index-foot mt-2 flex min-h-[52px] items-center justify-between gap-2 border-t border-[color:var(--ic-row)] bg-white/55 py-2">
                  <span className="text-xs font-bold text-muted-foreground tabular-nums">
                    <b className="text-base text-[color:var(--ic-head)]">8</b> 菜 /{" "}
                    <b className="text-base text-[color:var(--ic-head)]">56</b> 份
                  </span>
                  <span className="flex items-center gap-1.5">
                    <SkeuButton variant="outline" size="sm">
                      {status === "待生效" ? "改菜单" : "查看详情"}
                    </SkeuButton>
                    {status === "待生效" && <SkeuButton size="sm">确认生产</SkeuButton>}
                  </span>
                </footer>
                <span className="skeu-index-tear" aria-hidden />
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">材质原则</h2>
        <ol className="list-decimal space-y-1 pl-5 text-sm text-muted-foreground">
          <li>一屏三影：每屏最多三个带投影的元素，浮层与弹窗不计。</li>
          <li>表里无材质：表格、表单字段、正文不放阴影或渐变。</li>
          <li>光只从上：凸起 = 顶部高光 + 底部投影；凹陷 = 顶部内阴影；同一元素不可既凹又凸。</li>
          <li>色温一体：所有表面来自同一条暖中性 ramp，组件内不直写 hex。</li>
          <li>动效只做触感：只动 transform / shadow / opacity，80ms 按压、120ms hover、180ms 展开。</li>
        </ol>
      </section>
    </div>
  );
}

export default function UiKitPage() {
  const [tab, setTab] = useState<KitTab>("patterns");
  const [moneyValue, setMoneyValue] = useState(0);
  const [recordSheetOpen, setRecordSheetOpen] = useState(false);
  const [discardOpen, setDiscardOpen] = useState(false);
  const [recordDemoOpen, setRecordDemoOpen] = useState(false);
  const [workbenchDemoOpen, setWorkbenchDemoOpen] = useState(false);
  const [recordDemoMode, setRecordDemoMode] = useState<
    "view" | "create" | "edit"
  >("view");
  const [recordDemoName, setRecordDemoName] = useState("斤");
  const [recordDemoBaseline, setRecordDemoBaseline] = useState("斤");

  return (
    <PageShell>
      <PageHeader
        title="交互视觉基线"
        description="页面骨架、组件状态和反馈方式的唯一可视样张。业务页面应优先复用这里的组合。"
        actions={
          <Button>
            <Plus className="mr-2 h-4 w-4" />
            主操作示例
          </Button>
        }
      />

      <section className="space-y-3">
        <div>
          <h2 className="text-lg font-semibold">语义颜色</h2>
          <p className="text-sm text-muted-foreground">
            颜色表达状态，不表达装饰。分类色与状态色分开使用。
          </p>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {semanticColors.map((color) => (
            <div key={color.label} className="overflow-hidden rounded-lg border bg-card">
              <div className={`h-12 ${color.className}`} />
              <div className="px-3 py-2 text-sm">{color.label}</div>
            </div>
          ))}
        </div>
      </section>

      <SectionTabs
        ariaLabel="组件样张分类"
        value={tab}
        onChange={setTab}
        tabs={[
          { value: "patterns", label: "页面模式" },
          { value: "forms", label: "表单与操作" },
          { value: "feedback", label: "状态与反馈" },
          { value: "materials", label: "v2 材质" },
        ]}
      />

      {tab === "patterns" && (
        <div className="space-y-6">
          <section className="space-y-4">
            <div>
              <h2 className="text-lg font-semibold">详情摘要</h2>
              <p className="text-sm text-muted-foreground">
                使用 1—4 个固定信息位承载日期、制单人、来源和汇总数据。
              </p>
            </div>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
              <InfoTile
                icon={ClipboardList}
                label="生产日期"
                value="2026年11月14日"
                helper="星期六"
              />
              <InfoTile
                icon={Layers3}
                label="汇总排程单"
                value="3 张"
                helper="SCH-001、SCH-002、SCH-003"
              />
              <InfoTile
                icon={CheckCircle2}
                label="完成进度"
                value="8 / 12 项"
                helper="4 项待确认"
              />
              <InfoTile
                icon={PackageOpen}
                label="计划份数"
                value="126 份"
                helper="切配 12 项 / 采购 8 项"
              />
            </div>
          </section>

          <section className="space-y-4">
            <div>
              <h2 className="text-lg font-semibold">双栏权限工作台（2026-12-20）</h2>
              <p className="text-sm text-muted-foreground">
                设置域页面模式（当前用例：角色权限 <code className="text-xs">/settings/roles</code>）。
                左栏为选择卡列（名称 + 状态徽章 + 绑定人数），不承载管理操作；右栏信息头只放身份与
                低频管理动作，保存收敛为矩阵底部的吸底保存条；勾选写权限自动带上「查看」、
                取消「查看」连带移除写权限；锁定角色（系统管理员）显示摘要卡，不渲染只读矩阵。
                样张可交互：切换左侧角色、勾选矩阵、观察底部保存条。
              </p>
            </div>
            <WorkbenchSample />
            <div>
              <h3 className="text-sm font-semibold">Agent 作用域用法（highlight 标注）</h3>
              <p className="text-sm text-muted-foreground">
                Agent 接入页复用同一矩阵，用 <code className="text-xs">highlightCodes</code>{" "}
                标出当前已接入 MCP 工具的权限。
              </p>
            </div>
            <AgentScopeSample />
          </section>

        </div>
      )}

      {tab === "forms" && (
        <div className="space-y-6">
          <section className="space-y-4">
            <div>
              <h2 className="text-lg font-semibold">操作层级</h2>
              <p className="text-sm text-muted-foreground">
                一个页面只保留一个主操作，危险操作与主操作分离。
              </p>
            </div>
            <div className="rounded-lg border bg-card p-4">
              <RecordActions
                destructive={
                  <Button
                    variant="ghost"
                    className="text-destructive hover:text-destructive"
                  >
                    删除
                  </Button>
                }
                secondary={<Button variant="outline">编辑</Button>}
                primary={<Button>确认录入</Button>}
              />
            </div>
          </section>

          <section className="space-y-4">
            <div>
              <h2 className="text-lg font-semibold">通用输入与只读值</h2>
              <p className="text-sm text-muted-foreground">
                数字字段禁止步进；业务输入可聚焦隐藏占位；只读值不复用禁用控件。
              </p>
            </div>
            <div className="grid grid-cols-1 gap-5 rounded-lg border bg-card p-4 md:grid-cols-4">
              <FormField label="示例输入">
                <BusinessFieldInput
                  placeholder="聚焦后隐藏此提示"
                  hidePlaceholderOnFocus
                />
              </FormField>
              <FormField label="数字输入">
                <BusinessNumberInput
                  defaultValue="12.50"
                  step="0.01"
                />
              </FormField>
              <FormField label="金额输入">
                <BusinessNumberInputWithSuffix
                  value={moneyValue}
                  onValueChange={setMoneyValue}
                  suffix="元"
                  step="0.01"
                />
              </FormField>
              <FormField label="只读值">
                <ReadOnlyValue value="18.50" numeric emphasis />
              </FormField>
            </div>
          </section>

          <section className="space-y-4">
            <div>
              <h2 className="text-lg font-semibold">三列分组表单</h2>
              <p className="text-sm text-muted-foreground">
                工作台横向排列分组；抽屉场景可切换为纵向分组，组内仍保持三列。
              </p>
            </div>
            <FormLayout variant="workbench">
              <FormSection title="核心信息" cols={1}>
                <FormField label="采购日期" required>
                  <Input defaultValue="2026-11-14" />
                </FormField>
              </FormSection>
              <FormSection title="采购信息" cols={1}>
                <FormField label="供应商" required>
                  <Input defaultValue="示例供应商" />
                </FormField>
              </FormSection>
              <FormSection title="补充信息" cols={1}>
                <FormField label="实际采购人">
                  <Input placeholder="填写采购人..." />
                </FormField>
              </FormSection>
            </FormLayout>
          </section>

          <section className="space-y-4">
            <div>
              <h2 className="text-lg font-semibold">三级分类级联</h2>
              <p className="text-sm text-muted-foreground">
                左栏一级、中栏二级、右栏三级磁贴；三级可选（不限三级 =
                只选到二级），一二级必选才能确定，取消不改动已选值。
              </p>
            </div>
            <div className="grid grid-cols-1 gap-5 rounded-lg border bg-card p-4 md:grid-cols-2">
              <FormField label="空值起步">
                <CascadeSelectSample />
              </FormField>
              <FormField label="带默认值">
                <CascadeSelectSample
                  defaultL1="VEG"
                  defaultL2="VEG-LEF"
                  defaultL3="VEG-LEF-SHQ"
                />
              </FormField>
            </div>
          </section>

          <section className="space-y-4">
            <h2 className="text-lg font-semibold">语义化弹窗</h2>
            <div className="flex flex-wrap gap-3 rounded-lg border bg-card p-4">
              {(["compact", "form", "wide", "workbench"] as const).map(
                (size) => (
                  <Dialog key={size}>
                    <DialogTrigger
                      render={<Button variant="outline">{size}</Button>}
                    />
                    <AppDialogContent size={size}>
                      <DialogHeader>
                        <DialogTitle>弹窗尺寸：{size}</DialogTitle>
                        <DialogDescription>
                          业务页面选择语义尺寸，不直接声明像素宽度。
                        </DialogDescription>
                      </DialogHeader>
                      <DialogFooter>
                        <DialogClose render={<Button variant="outline">取消</Button>} />
                        <Button>确认</Button>
                      </DialogFooter>
                    </AppDialogContent>
                  </Dialog>
                )
              )}
            </div>
          </section>

          <section className="space-y-4">
            <div>
              <h2 className="text-lg font-semibold">工作台弹窗</h2>
              <p className="text-sm text-muted-foreground">
                头部摘要、右侧重点指标、中部内容和底部操作区由统一外壳承载。
              </p>
            </div>
            <div className="flex flex-wrap gap-3 rounded-lg border bg-card p-4">
              <Button variant="outline" onClick={() => setWorkbenchDemoOpen(true)}>
                打开工作台弹窗
              </Button>
            </div>
            <WorkbenchDialog
              open={workbenchDemoOpen}
              onOpenChange={setWorkbenchDemoOpen}
              disablePointerDismissal
              title="采购单 PO-0001"
              description={<span>正常 · 2026-12-08 · 总店 · 示例供应商 · v2</span>}
              headerAside={
                <div>
                  <div className="text-xs text-muted-foreground">总金额</div>
                  <div className="text-2xl font-bold tabular-nums">¥1,280.00</div>
                  <div className="text-xs text-muted-foreground">共 4 项</div>
                </div>
              }
              footer={
                <RecordActions
                  destructive={<Button variant="ghost" className="text-destructive">作废</Button>}
                  secondary={<Button variant="outline">编辑</Button>}
                  primary={<Button>关闭</Button>}
                />
              }
            >
              <DetailSection title="单据信息" cols={3} variant="inline">
                <InfoCell label="实际采购人" value="张师傅" layout="inline" pill pillTone="orange" />
                <InfoCell label="付款人" value="李师傅" layout="inline" pill pillTone="blue" />
                <InfoCell label="录入人" value="张浩" layout="inline" pill pillTone="violet" />
                <InfoCell label="创建时间" value="2026-12-08 09:30" layout="inline" />
              </DetailSection>
            </WorkbenchDialog>
          </section>

          <section className="space-y-4">
            <div>
              <h2 className="text-lg font-semibold">简单记录三态弹窗</h2>
              <p className="text-sm text-muted-foreground">
                查看 / 新增 / 编辑共用一个外壳；删除放在列表操作列并二次确认，编辑态只保留取消与保存。
              </p>
            </div>
            <div className="flex flex-wrap gap-3 rounded-lg border bg-card p-4">
              <Button
                variant="outline"
                onClick={() => {
                  setRecordDemoName("斤");
                  setRecordDemoBaseline("斤");
                  setRecordDemoMode("view");
                  setRecordDemoOpen(true);
                }}
              >
                查看示例
              </Button>
              <Button
                variant="outline"
                onClick={() => {
                  setRecordDemoName("");
                  setRecordDemoBaseline("");
                  setRecordDemoMode("create");
                  setRecordDemoOpen(true);
                }}
              >
                新增示例
              </Button>
              <Button
                variant="outline"
                onClick={() => {
                  setRecordDemoName("斤");
                  setRecordDemoBaseline("斤");
                  setRecordDemoMode("edit");
                  setRecordDemoOpen(true);
                }}
              >
                编辑示例
              </Button>
            </div>
            <RecordDialog
              open={recordDemoOpen}
              onOpenChange={setRecordDemoOpen}
              mode={recordDemoMode}
              title={
                recordDemoMode === "view"
                  ? recordDemoName
                  : recordDemoMode === "create"
                    ? "新增单位"
                    : "编辑单位"
              }
              meta={
                recordDemoMode === "view" ? (
                  <StatusBadge status="启用中" variant="success" />
                ) : undefined
              }
              onEdit={() => setRecordDemoMode("edit")}
              onCancel={() => {
                if (recordDemoMode === "create") setRecordDemoOpen(false);
                else {
                  setRecordDemoMode("view");
                  setRecordDemoName(recordDemoBaseline);
                }
              }}
              onSubmit={() => setRecordDemoOpen(false)}
              dirty={isRecordDirty(
                { name: recordDemoName },
                { name: recordDemoBaseline }
              )}
              entityLabel="单位"
            >
              {recordDemoMode === "view" ? (
                <RecordView
                  items={[
                    { label: "名称", value: recordDemoName, emphasis: true },
                    { label: "分类", value: "重量" },
                    { label: "换算值", value: "500 g/单位" },
                  ]}
                />
              ) : (
                <SimpleForm>
                  <FormField id="record-demo-name" label="名称" required>
                    <Input
                      value={recordDemoName}
                      onChange={(e) => setRecordDemoName(e.target.value)}
                      placeholder="如 斤"
                      className="h-11 text-base px-4"
                    />
                  </FormField>
                </SimpleForm>
              )}
            </RecordDialog>
          </section>

          <section className="space-y-4">
            <div>
              <h2 className="text-lg font-semibold">详情抽屉</h2>
              <p className="text-sm text-muted-foreground">
                标题、摘要、内容与操作槽位由统一外壳承载。
              </p>
            </div>
            <Button
              variant="outline"
              onClick={() => setRecordSheetOpen(true)}
            >
              打开详情抽屉
            </Button>
            <RecordSheet
              open={recordSheetOpen}
              onOpenChange={setRecordSheetOpen}
              title="原料详情"
              meta={<span>ING-0011 · 肉类 · 猪肉</span>}
              footer={
                <RecordActions
                  destructive={
                    <Button
                      variant="ghost"
                      className="text-destructive hover:text-destructive"
                    >
                      删除
                    </Button>
                  }
                  secondary={<Button variant="outline">编辑</Button>}
                  primary={<Button>转净料</Button>}
                />
              }
            >
              <DetailSection title="价格信息">
                <InfoCell label="每斤单价" value="¥18.50/斤" emphasis />
                <InfoCell label="份量" value={<PortionTag portion="社区·2份" />} />
              </DetailSection>
            </RecordSheet>
          </section>
        </div>
      )}

      {tab === "feedback" && (
        <div className="space-y-6">
          <section className="space-y-4">
            <div>
              <h2 className="text-lg font-semibold">状态标签</h2>
              <p className="text-sm text-muted-foreground">
                状态文字与语义色始终由同一个组件映射。
              </p>
            </div>
            <div className="flex flex-wrap gap-2 rounded-lg border bg-card p-4">
              <StatusBadge status="进行中" />
              <StatusBadge status="已完成" />
              <StatusBadge status="待生效" />
              <StatusBadge status="已作废" />
              <StatusBadge status="未匹配" />
              <StatusBadge status="正常" />
            </div>
          </section>

          <section className="space-y-4">
            <div>
              <h2 className="text-lg font-semibold">菜品状态标签</h2>
              <p className="text-sm text-muted-foreground">
                菜品状态枚举的唯一渲染入口，取值与配色来自 lib/shared/dish-status.ts。
              </p>
            </div>
            <div className="flex flex-wrap gap-2 rounded-lg border bg-card p-4">
              <DishStatusTag status="draft" />
              <DishStatusTag status="published" />
              <DishStatusTag status="inactive" />
            </div>
          </section>

          <section className="space-y-4">
            <div>
              <h2 className="text-lg font-semibold">键盘焦点</h2>
              <p className="text-sm text-muted-foreground">
                全系统焦点指示只有两族，颜色统一取 --sk-focus（灰）：输入族只加深边框不加光环，
                按钮族 2px 描边 + 2px 外偏移。下方为焦点态示意（真实交互按 Tab 键触发，
                规则写在 app/globals.css 的「焦点统一」段落）。
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-4 rounded-lg border bg-card p-4">
              <input
                readOnly
                aria-label="输入族焦点示意"
                placeholder="输入族"
                className="skeu-input h-11 w-40 border-[var(--sk-focus)] shadow-[var(--sk-inset)] outline-none"
              />
              <button
                type="button"
                className="rounded-md border border-input px-3 py-2 text-sm outline outline-2 outline-offset-2 outline-[var(--sk-focus)]"
              >
                按钮族
              </button>
              <button
                type="button"
                data-focus="field"
                className="skeu-trigger h-11 rounded-md border border-[var(--sk-focus)] px-3 text-sm outline-none"
              >
                字段型按钮（下拉）
              </button>
              <input
                readOnly
                aria-label="低置信度焦点示意"
                placeholder="低置信度字段"
                data-low-confidence=""
                className="skeu-input h-11 w-44 outline-none"
              />
            </div>
          </section>

          <section className="space-y-4">
            <h2 className="text-lg font-semibold">空状态</h2>
            <EmptyState
              icon={Inbox}
              title="暂无采购单"
              description="录入第一张实际采购单后，采购流水会显示在这里。"
              action={{ label: "录入采购单" }}
              className="rounded-lg border bg-card"
            />
          </section>

          <section className="space-y-4">
            <div>
              <h2 className="text-lg font-semibold">空态表格</h2>
              <p className="text-sm text-muted-foreground">
                表格空数据保留表头，空态收进表体单元格（DataTable 内置，与
                loading 态同构）。
              </p>
            </div>
            <DataTable
              data={[]}
              columns={[
                { header: "编号", className: "w-[120px]" },
                { header: "名称", className: "w-[200px]" },
                { header: "规格", className: "w-[120px]" },
              ]}
              emptyState={{
                title: "暂无调料",
                description: "在「调味品」页签的原料行点「转化」生成调料档案",
              }}
            />
          </section>

          <section className="space-y-4">
            <h2 className="text-lg font-semibold">加载状态</h2>
            <LoadingState type="list" rows={2} />
          </section>

          <section className="space-y-4">
            <div>
              <h2 className="text-lg font-semibold">份量标签</h2>
              <p className="text-sm text-muted-foreground">
                份量的唯一渲染入口，取值来自份量档案（设置模块「份量」）。
                色板按档案场景映射：单人份 / 社区 / 团餐食堂，未知场景 muted 兜底。
                文字统一深墨（--capsule-ink），色相识别靠底色 + 圆点，避免与主色橙冲突。
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-card p-4">
              <PortionTag portion="单人份" />
              <PortionTag portion="社区·2份" />
              <PortionTag portion="小碗菜·10份" />
              <PortionTag portion="未知场景·5份" />
              <PortionTag portion={null} />
            </div>
          </section>

          <section className="space-y-4">
            <div>
              <h2 className="text-lg font-semibold">放弃未保存修改</h2>
              <p className="text-sm text-muted-foreground">
                关闭有未保存改动的详情时统一走这个确认弹窗。
              </p>
            </div>
            <Button
              variant="outline"
              onClick={() => setDiscardOpen(true)}
            >
              打开确认弹窗
            </Button>
            <DiscardChangesDialog
              open={discardOpen}
              onOpenChange={setDiscardOpen}
              entityLabel="净料"
              onDiscard={() => setDiscardOpen(false)}
            />
          </section>
        </div>
      )}

      {tab === "materials" && <MaterialKit />}
    </PageShell>
  );
}

// 三级分类级联样张数据：与业务无关的演示树
const CASCADE_SAMPLE_TREE: CascadeCategory[] = [
  {
    code: "VEG",
    name: "蔬菜",
    children: [
      {
        code: "VEG-LEF",
        name: "叶菜",
        children: [
          { code: "VEG-LEF-SHQ", name: "上海青" },
          { code: "VEG-LEF-YMC", name: "油麦菜" },
          { code: "VEG-LEF-SC", name: "生菜" },
          { code: "VEG-LEF-BOC", name: "菠菜" },
        ],
      },
      {
        code: "VEG-ROT",
        name: "根茎",
        children: [
          { code: "VEG-ROT-TAT", name: "土豆" },
          { code: "VEG-ROT-RAD", name: "萝卜" },
          { code: "VEG-ROT-LOT", name: "莲藕" },
        ],
      },
      { code: "VEG-MEL", name: "瓜果", children: [] },
    ],
  },
  {
    code: "MEA",
    name: "畜肉",
    children: [
      {
        code: "MEA-POR",
        name: "猪肉",
        children: [
          { code: "MEA-POR-BEL", name: "五花肉" },
          { code: "MEA-POR-LOI", name: "里脊肉" },
          { code: "MEA-POR-RIB", name: "排骨" },
        ],
      },
      {
        code: "MEA-BEF",
        name: "牛肉",
        children: [
          { code: "MEA-BEF-BRS", name: "牛腩" },
          { code: "MEA-BEF-FIL", name: "牛里脊" },
        ],
      },
    ],
  },
  {
    code: "AQU",
    name: "水产",
    children: [
      {
        code: "AQU-FIS",
        name: "鱼类",
        children: [
          { code: "AQU-FIS-CRU", name: "鲫鱼" },
          { code: "AQU-FIS-BAS", name: "鲈鱼" },
        ],
      },
      { code: "AQU-SHF", name: "虾蟹", children: [] },
    ],
  },
];

function CascadeSelectSample({
  defaultL1 = "",
  defaultL2 = "",
  defaultL3 = "",
}: {
  defaultL1?: string;
  defaultL2?: string;
  defaultL3?: string;
}) {
  const [value, setValue] = useState({
    l1: defaultL1,
    l2: defaultL2,
    l3: defaultL3,
  });
  return (
    <CategoryCascadeSelect
      categories={CASCADE_SAMPLE_TREE}
      l1Code={value.l1}
      l2Code={value.l2}
      l3Code={value.l3}
      onChange={(l1, l2, l3) => setValue({ l1, l2, l3 })}
      placeholder="请选择分类"
    />
  );
}

// ── 双栏权限工作台样张（与 app/settings/roles 同构，改版需两处同步）──────────────

const RBAC_SAMPLE_PERMISSIONS: PermissionItem[] = [
  { code: "dashboard.view", module: "工作台", action: "查看", description: "查看工作台与周计划" },
  { code: "schedule.view", module: "菜品排程", action: "查看", description: "查看排程" },
  { code: "schedule.create", module: "菜品排程", action: "新增", description: "新增排程" },
  { code: "schedule.confirm", module: "菜品排程", action: "确认", description: "确认或作废排程" },
  { code: "inventory.view", module: "净菜库存", action: "查看", description: "查看库存与台账" },
  { code: "dish.view", module: "菜品档案", action: "查看", description: "查看菜品" },
  { code: "dish.update", module: "菜品档案", action: "编辑", description: "编辑菜品" },
  { code: "dish.publish", module: "菜品档案", action: "发布", description: "发布、停用菜品" },
  { code: "ingredient.view", module: "原料档案", action: "查看", description: "查看食材" },
  { code: "store.view", module: "门店", action: "查看", description: "查看门店" },
  { code: "user.view", module: "用户管理", action: "查看", description: "查看用户" },
  { code: "role.view", module: "角色权限", action: "查看", description: "查看角色与权限矩阵" },
  { code: "system.admin", module: "系统", action: "管理", description: "未登记路由与系统级能力" },
];

const RBAC_SAMPLE_ALL_CODES = RBAC_SAMPLE_PERMISSIONS.map((item) => item.code);

const RBAC_SAMPLE_ROLES = [
  {
    id: 1,
    code: "admin",
    name: "系统管理员",
    description: "系统最高权限，角色锁定不可降权",
    isSystem: true,
    isActive: true,
    users: 1,
    codes: RBAC_SAMPLE_ALL_CODES,
  },
  {
    id: 2,
    code: "purchase",
    name: "采购",
    description: "采购录入、食材与供应商补全",
    isSystem: true,
    isActive: true,
    users: 2,
    codes: ["dashboard.view", "ingredient.view", "store.view"],
  },
  {
    id: 3,
    code: "store_manager",
    name: "店长",
    description: "门店排程与销售查看",
    isSystem: false,
    isActive: false,
    users: 0,
    codes: ["dashboard.view", "dish.view", "schedule.view"],
  },
];

function WorkbenchSample() {
  const [selectedId, setSelectedId] = useState(2);
  const [draft, setDraft] = useState<string[] | null>(null);
  const selected = RBAC_SAMPLE_ROLES.find((role) => role.id === selectedId) ?? RBAC_SAMPLE_ROLES[0];
  const isAdmin = selected.code === "admin";
  const draftCodes = draft ?? selected.codes;
  const dirty =
    !isAdmin &&
    draft !== null &&
    [...new Set(draftCodes)].sort().join(",") !== [...new Set(selected.codes)].sort().join(",");
  const domainCounts = countPermissionsByDomain(RBAC_SAMPLE_PERMISSIONS);

  const handleSelect = (id: number) => {
    // 样张简化：切换角色直接放弃未保存改动（真实页面经 DiscardChangesDialog 确认）
    setSelectedId(id);
    setDraft(null);
  };

  return (
    <div className="flex h-[520px] min-h-0 flex-col gap-4 lg:flex-row">
      <aside className="flex w-full shrink-0 flex-col overflow-hidden rounded-[14px] border border-skeu-border skeu-surface shadow-sk-raised lg:w-[280px]">
        <div className="flex items-center justify-between border-b border-skeu-border px-4 py-3">
          <span className="text-sm font-semibold text-foreground">岗位角色</span>
          <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium tabular-nums text-muted-foreground">
            {RBAC_SAMPLE_ROLES.length} 个
          </span>
        </div>
        <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-3 skeu-scroll">
          {RBAC_SAMPLE_ROLES.map((role) => {
            const active = role.id === selectedId;
            return (
              <button
                key={role.id}
                type="button"
                onClick={() => handleSelect(role.id)}
                aria-pressed={active}
                className={`w-full rounded-[10px] border p-3 text-left transition-all duration-150 ${
                  active
                    ? "border-primary/50 bg-[var(--sk-primary-soft-solid)] shadow-sk-inset"
                    : "border-border/70 skeu-surface hover:border-skeu-border-strong"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <span className="truncate text-sm font-semibold text-foreground">{role.name}</span>
                    {role.code === "admin" && <Lock className="h-3.5 w-3.5 shrink-0 text-primary" aria-label="系统预置" />}
                  </div>
                  <StatusBadge size="sm" status={role.isActive ? "启用" : "停用"} variant={role.isActive ? "success" : "neutral"} />
                </div>
                <div className="mt-1.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                  <span>{role.isSystem ? "预置" : "自定义"}</span>
                  <span aria-hidden>·</span>
                  <span className="inline-flex items-center gap-1 tabular-nums">
                    <Users className="h-3 w-3" />
                    {role.users} 人
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </aside>

      <section className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-[14px] border border-skeu-border skeu-surface shadow-sk-raised">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-skeu-border px-5 py-4">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="truncate text-lg font-bold text-foreground">{selected.name}</h3>
              <StatusBadge size="sm" status={selected.isActive ? "启用" : "停用"} variant={selected.isActive ? "success" : "neutral"} />
              <span className="rounded-md bg-muted px-2 py-0.5 font-mono text-xs text-muted-foreground">{selected.code}</span>
              <span className="inline-flex items-center gap-1 text-xs tabular-nums text-muted-foreground">
                <Users className="h-3.5 w-3.5" />
                绑定 {selected.users} 人
              </span>
            </div>
            <p className="mt-1 truncate text-sm text-muted-foreground">{selected.description}</p>
          </div>
          {!isAdmin && (
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <SkeuButton type="button" variant="outline" size="sm">
                <Pencil className="h-3.5 w-3.5" />
                编辑信息
              </SkeuButton>
              <SkeuButton type="button" variant="outline" size="sm">
                <PowerOff className="h-3.5 w-3.5" />
                停用
              </SkeuButton>
              {!selected.isSystem && (
                <SkeuButton type="button" variant="ghost" size="sm" className="text-destructive hover:bg-destructive/10 hover:text-destructive">
                  <Trash2 className="h-3.5 w-3.5" />
                  删除
                </SkeuButton>
              )}
            </div>
          )}
        </div>

        {isAdmin ? (
          <div className="flex min-h-0 flex-1 items-center justify-center p-5">
            <div className="w-full max-w-[560px] rounded-[14px] border border-skeu-border skeu-surface p-6 shadow-sk-inset">
              <div className="flex items-center gap-2.5">
                <Lock className="h-5 w-5 shrink-0 text-primary" />
                <h4 className="text-lg font-bold text-foreground">系统管理员</h4>
              </div>
              <p className="mt-2.5 text-sm text-muted-foreground">
                拥有全部 {RBAC_SAMPLE_PERMISSIONS.length} 项功能权限，已锁定。
              </p>
              <p className="mt-1 text-sm text-muted-foreground">为防止误操作锁死后台，该角色不可改名、停用或删减权限。</p>
              <div className="mt-4 flex flex-wrap gap-1.5">
                {domainCounts.map((domain) => (
                  <span key={domain.key} className="inline-flex items-center gap-1.5 rounded-full bg-muted px-2.5 py-1 text-xs text-muted-foreground">
                    {domain.label}
                    <span className="font-medium tabular-nums text-foreground">{domain.count}</span>
                  </span>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <>
            <div className="flex min-h-0 flex-1 flex-col p-4 pt-3">
              <PermissionMatrix
                permissions={RBAC_SAMPLE_PERMISSIONS}
                selectedCodes={draftCodes}
                onChange={(next) => setDraft(next)}
              />
            </div>
            {dirty && (
              <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-skeu-border bg-[var(--sk-primary-soft-solid)] px-5 py-3">
                <span className="inline-flex items-center gap-2 text-sm font-medium text-foreground">
                  <span className="size-2 rounded-full bg-primary" aria-hidden />
                  权限改动未保存（样张不落库）
                </span>
                <div className="flex items-center gap-2">
                  <SkeuButton type="button" variant="outline" size="sm" onClick={() => setDraft(null)}>
                    <RotateCcw className="h-3.5 w-3.5" />
                    还原
                  </SkeuButton>
                  <SkeuButton type="button" size="sm" onClick={() => setDraft(null)}>
                    <Save className="h-3.5 w-3.5" />
                    保存权限
                  </SkeuButton>
                </div>
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}

function AgentScopeSample() {
  const [codes, setCodes] = useState<string[]>([
    "ingredient.view",
    "ingredient.create",
    "ingredient.update",
    "ingredient_category.view",
  ]);
  return (
    <div className="flex h-[420px] min-h-0 flex-col rounded-[12px] border border-skeu-border bg-white p-4 pt-3">
      <PermissionMatrix
        compact
        permissions={RBAC_SAMPLE_PERMISSIONS}
        selectedCodes={codes}
        onChange={setCodes}
        highlightCodes={new Set([
          "ingredient.view",
          "ingredient.create",
          "ingredient.update",
          "ingredient_category.view",
        ])}
        highlightLabel="当前 MCP 工具可用"
      />
    </div>
  );
}
