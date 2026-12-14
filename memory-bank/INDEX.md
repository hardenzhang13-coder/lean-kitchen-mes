# Memory Bank 索引

本目录记录项目级长期记忆，用于在会话上下文丢失时快速恢复项目背景。

## 文件清单

| 文件 | 内容 | 维护频率 |
|------|------|----------|
| `Product.md` | 产品定义、核心功能边界、目标用户 | 需求变更时 |
| `Database.md` | 当前数据模型、业务口径与迁移纪律；字段真相在 Prisma Schema | Schema 变更时 |
| `Router.md` | 页面路由树与交互设计 | 新增/调整页面时 |
| `Design.md` | UI 设计规范、组件样式约定 | 设计规范变更时 |
| `progress.md` | 项目推进日志、技术决策、已知问题与 TODO（仅近期，旧段见 `archive/`） | 每日/每次迭代 |
| `archive/progress-2026-11-05_14.md` | 推进日志历史归档（2026-11-05 ~ 11-15 续 3，只读） | 不再维护 |
| `Units.md` | 单位体系与供货关系设计（采购/库存重构地基） | 单位/采购/库存模型变更前 |

## 协作规范

| 文件 | 内容 | 维护频率 |
|------|------|----------|
| `AGENTS.md` | 工作区安全红线与代码检查流程 | 规则变更时 |
| `docs/协作错误清单.md` | **重大协作错误清单**（记录事实 + 改正动作，避免重犯） | 出现重大协作错误即追加 |
| `docs/system-iteration-foundation-v1.md` | **全系统迭代升级基础**：通用契约、通用件清单、模块骨架、批次路线 | 契约变更时 |
| `docs/current-state-v1.md` | **当前事实正本**：模块状态、验证基线、债务优先级 | 每次阶段收口 |
| `docs/development-workflow-v1.md` | **开发流程正本**：Ready/Done、开发通道、WIP 与文档规则 | 流程变更时 |
| `docs/templates/requirement-card-v1.md` | 需求进入开发的统一模板 | 模板变更时 |

## 使用方式

当进入新会话或上下文丢失时，优先按以下顺序恢复背景：

1. 阅读本索引文件
2. 根据当前任务选择对应的记忆文件深入阅读
3. 同时参考根目录 `CLAUDE.md` 和 `AGENTS.md`

## 相关文档

- 项目全局指南：`../CLAUDE.md`
- AI Agent 工作区指令：`../AGENTS.md`
- 子系统局部指南：`../app/components/dish-form/CLAUDE.md`、`../app/lib/CLAUDE.md`、`../prisma/CLAUDE.md`、`../app/api/*/CLAUDE.md`
- 交互视觉基线：`../docs/interaction-visual-baseline-v1.md`
- 全系统迭代基础：`../docs/system-iteration-foundation-v1.md`
- 当前状态：`../docs/current-state-v1.md`
- 开发工作流：`../docs/development-workflow-v1.md`
- 需求卡模板：`../docs/templates/requirement-card-v1.md`
- 食材库迭代总结：`../docs/ingredient-library-iteration-review-2026-11.md`

