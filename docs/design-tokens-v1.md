# 设计 Token 契约 v1

> 状态：当前目录已建立；全站收敛未完成。
> 首个强制范围：`app/settings/units/**`。
> 完整现状清单见 `docs/contracts/design-token-inventory-v1.md`。

## 1. 使用原则

- 业务页面和业务组件不得新增原始 hex、rgb/rgba 色值。
- 颜色必须表达语义，不用颜色承担装饰、层级或分类以外的信息。
- 状态色、分类色、胶囊色和轻拟物表面色不能互相替代。
- 打印页使用独立平面样式，不套用屏幕阴影和渐变。

## 2. 语义家族

| 家族 | 当前来源 | 用途 |
|---|---|---|
| 表面与文字 | `--background`、`--foreground`、`--card`、`--muted`、`--border` | 页面、容器、正文和分隔 |
| 主操作 | `--primary`、`--primary-foreground`、`--sk-primary-*` | 主按钮、选中态和品牌强调 |
| 状态 | `--status-{success,warning,danger,neutral,info}` 及 `-bg/-text/-dot` | 状态标签、反馈和风险 |
| 分类 | `--tag-*` | 食材、菜品分类识别 |
| 胶囊 | `--portion-*`、`--meat-*`、`--veg-*`、`--capsule-ink` | 份量、荤素等短枚举 |
| 控件与焦点 | `--sk-control-*`、`--sk-focus` | 输入、搜索、开关和键盘焦点 |
| 阴影与圆角 | `--sk-shadow-*`、`--sk-radius-*` | 轻拟物层级和形状 |
| 动效 | `--transition-*`、`--ease-*` | 时长与缓动 |

## 3. 强制规则

- 单位页禁止硬编码颜色，ESLint 为 error。
- 新增组件优先复用上表家族；确需新 Token 时，先更新本文和 CSS 变量，再在组件中使用。
- 不在页面级覆盖 `.skeu-*` 组件类；差异通过组件 variant 或语义 Token 表达。
- 分类色不得用于表达成功、失败或操作状态。

## 4. 后续推广

单位样板验证后，按设置页 → 业务列表 → 业务弹窗 → 打印页分批扩大强制范围。历史硬编码颜色先登记，再随模块改造清理，不做一次性的全站颜色替换。
