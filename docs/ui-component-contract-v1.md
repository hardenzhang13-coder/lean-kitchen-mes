# 公共组件契约 v1

> 状态：当前契约；首个强制范围为设置 → 单位。
> 视觉与交互基线：`docs/interaction-visual-baseline-v1.md`。
> 工程复用边界：`docs/system-iteration-foundation-v1.md`。

## 1. 分层职责

| 层 | 位置 | 职责 |
|---|---|---|
| 原语层 | `components/ui/` | shadcn/base-ui 基础组件，只通过 CLI 或既有原语维护 |
| 业务封装层 | `app/components/ui/` | 全系统业务组件、页面模板和客户端 Hook |
| 业务域层 | `app/components/<domain>/` | 只服务单一业务域的编排 |

业务页面默认导入业务封装层，不直接拼装原语。UI-Kit、打印页和确有需要的复杂复合组件可以有限使用原语，但必须说明原因。

## 2. 唯一入口

| 能力 | 唯一入口 | 单位页要求 |
|---|---|---|
| 按钮 | `SkeuButton` | 禁止直接导入 shadcn `Button` |
| 列表 | `SimpleListPage` / `DataTable` | 禁止直接导入 `Table` |
| 弹窗 | `RecordDialog` / `DeleteConfirmDialog` / `AppDialogContent` | 禁止直接导入 `Dialog` |
| 表单字段 | `FormField` / `SimpleForm` | 必须使用 |
| 单日期选择 | `DatePicker` | 禁止使用原生 `input[type=date]` |
| 状态 | `StatusBadge` | 必须使用 |
| 删除确认 | `DeleteConfirmDialog` | 必须使用 |

## 3. 组件验收

- 每个公共组件必须有可访问名称、键盘焦点和禁用态。
- 变体通过组件 Props 管理，不在页面复制样式。
- UI-Kit 必须渲染真实组件，并用 Playwright 验证角色、标签、弹窗尺寸和三档宽度。
- 截图只用于失败诊断，不作为组件契约证据。

## 4. 强制范围

单位页已启用：

- 禁止直接 `fetch()`。
- 禁止硬编码颜色。
- 禁止直接导入 `Button`、`Table`、`Dialog` 原语。
- 禁止在业务页声明弹窗像素宽度和小于 12px 的文字。

其他模块暂不强制，待样板验证后按批次扩大。
