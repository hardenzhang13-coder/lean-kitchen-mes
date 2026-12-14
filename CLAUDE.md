# CLAUDE.md

本文件为 Claude Code (claude.ai/code) 在处理本仓库代码时提供指引。

## 项目概述

**精益厨房管理系统 V3**（精益厨房 V3）—— 基于 Next.js 的中小型餐厅后厨运营管理系统。管理菜品配方（BOM）、生产排程、采购及库存。

## 常用命令

| 命令 | 用途 |
|------|------|
| `npm run dev` | 启动开发服务器，http://localhost:3000 |
| `npm run build` | 生产构建 |
| `npm run verify` | **提交档一键校验**（tsc + ESLint + 全量 Jest）；已配 pre-push 钩子，push 时自动执行 |
| `npm run test:coverage` | 全量覆盖率（耗时较长，仅定期执行） |
| `npm run start` | 启动生产服务器（需先构建） |
| `npm run lint` | 运行 ESLint |
| `npm test` | 运行 Jest 测试 |
| `npm run db:generate` | 重新生成 Prisma Client（`prisma generate`） |
| `npx prisma migrate dev` | 生成迁移文件（**仅本地开发**，禁止对生产使用） |
| `npx prisma migrate deploy` | 应用已有迁移（生产部署由 compose 的 `migrate` 服务执行） |
| `npx prisma migrate diff --from-migrations prisma/migrations --to-schema prisma/schema.prisma --script` | **提交前必跑**：输出必须为空迁移 |
| `npx prisma db seed` | 运行种子脚本（`prisma/seed.ts`） |
| `npx prisma generate` | 重新生成 Prisma Client |

**注意：** 已配置 Jest 测试框架。核心算法测试见 `lib/server/__tests__/`、`lib/shared/__tests__/`、`lib/client/__tests__/`。如需新增，建议从核心算法和纯函数开始。

**Prisma Client 生成时机：** `dev` / `build` 不再自动前置 `prisma generate`。修改 `prisma/schema.prisma` 后需手动执行 `npm run db:generate`，并重启 dev server（否则 Client 与 schema 不一致）。

## 架构

### 技术栈
- **框架：** Next.js 16（App Router），React 19，TypeScript 5
- **数据库：** MySQL 8.4，通过 Prisma 7 及 `@prisma/adapter-mariadb` 连接
- **样式：** Tailwind CSS v4 + shadcn/ui（`style: base-rhea`）
- **认证：** 自研 JWT（jose，HS256），存储于 httpOnly cookie
- **AI/识别：** OpenAI SDK → 阿里通义千问；历史采购识别已下线，当前采购为人工录入
- **测试：** Jest 30 + @testing-library/react + supertest
- **图标：** lucide-react
- **通知：** sonner

### 关键目录

```
app/                  # Next.js App Router
  api/                # API 路由（REST，无 tRPC）
  components/         # 客户端组件（ui/ 通用业务封装层、dish-form/、dishes/、ingredients/、inventory/、production-plan/、schedule/ 业务域）
  ui-kit/             # 交互视觉基线可视验收页
lib/
  server/             # 服务端工具（prisma、api-auth、session、ai、schemas/、schedule-utils、production-plan-utils、dish-costing）
  shared/             # 前后端共用纯函数（utils、spec-parser、code-gen、name-utils、weight-format、net-price、display-format）
  client/             # 仅客户端（hooks、api、csv、use-pagination）
components/ui/        # shadcn/ui 原语（只通过 CLI 管理）
proxy.ts              # Next 16 的中间件（鉴权 / 权限 / 特性开关）
prisma/               # 数据库 Schema + 迁移 + 种子脚本
docs/                 # PRD、交互基线与专项方案
memory-bank/          # 项目长期记忆（产品 / 数据 / 路由 / 进度）
```

### 领域模型（全局视角）

系统核心为**三层食材体系**（食材侧）与**原材料层 → 调料产物**双链路（调味品 / 香料），驱动成本计算与采购；其下游是「排程 → 生产计划 → 净菜库存」闭环：

```
原料（Ingredient, kind=food） → 净料（NetIngredient） → 菜品（Dish）
                                    ↑                      ↑
                               出成率（yieldRate）      BOM 明细

调味品（Ingredient, kind=seasoning） ─┐
                                      ├→ 调料产物（SeasoningProduct）
香料（Ingredient, kind=spice）       ─┘        ↑
       ↑                                       │
  seasoningType 类型字典归档        转化（出成率+封装规格）    菜品 BOM 按克选用
```

- **原料（Ingredient）**：从供应商处采购的原始货物（如整只鸡）。`kind` 三分：食材（food）/ 调味品（seasoning）/ **香料（spice，2026-11-29 新增，完整镜像调味品模块）**——调味品与香料均为独立原材料层，**不挂分类树**（服务端对 `kind !== "food"` 强制 l2/l3 置 null），归类走各自的类型字典；`seasoningType` 建档时必选，值来自 `ingredient_type_dicts` 对应域（域与 kind 同名），是产物归档的唯一类型来源。编号前缀：食材 ING / 调味品 SEA / 香料 SPI
- **净料（NetIngredient）**：经过初加工/预处理的食材，带有 `yieldRate`（如去骨鸡肉出成率 65%）。**小料已并入净料**（2026-11-28，无独立实体/清单；MIN 一级分类已删除），同样由原料转化而来
- **分类体系**：食材 = 三级分类（`IngredientCategoryL1/L2/L3`，一二级必填、三级可选），设置页「食材分类」管理；调味品与香料 = 独立两级分类 `IngredientTypeL1/L2`，`domain` 与 kind 同名，原材料归属一级、转化产物归属正式二级；设置页「原料分类」三页签统一管理，改名事务级联档案与产物，被引用禁止删除；归属校验唯一真源 `lib/server/category-validate.ts`（仅食材域使用），类型写校验 `lib/server/ingredient-type-utils.ts`
- **净料价格体系**（唯一真源 `lib/server/net-ingredient-utils.ts` 的 `deriveNetIngredientPrices()`）：净料单价 = 原料每斤单价 ÷ (出成率/100) → 成本价 = 净料单价 + 封装加工费 → 出库价 = 成本价 ÷ (1 − 毛利率/100) → 标准规格价（元/份）= 出库价 × 封装规格 ÷ 500。净料单价**强制由来源原料实时价格派生**，服务端忽略客户端传入的 `unitPrice`
- **`package_spec`（封装规格，单位 g）** 是「按份」换算的物理基准（一个标准包装装多少克）。缺失会导致：完成生产抛错整单回滚、出库金额算成 0、标签张数为 0、标准规格价显示「—」。存量已回填，当前状态见 `docs/current-state-v1.md`
- **净料 BOM 用量 = 档案封装规格**：`DishNetDetail.amountG` 只是缓存，唯一真源是 `NetIngredient.packageSpec`。修改净料规格时，服务端在同一事务内同步 BOM 用量、重算菜品成本，并自动重建待生效/进行中的排程切配、采购计划与生产计划快照；已完成单据、出库单、库存流水保持历史快照。
- **调料产物（SeasoningProduct，物理表 `standard_seasonings`；UI 文案统一「调料」，不用「产物」）**（2026-11-25 升级，2026-11-29 并入香料产物）：**同构产物**（只是叫法，无配方）——调味品域（单品调料 / 复合调料 / 成品酱料）与香料域（东方香料 / 西方香料，均为字典初始值）同表同链路，**只能由调味品/香料「转化」生成**（出成率 + 封装规格），产物类型继承来源档案的 `seasoningType`（快照，改来源类型会级联；来源类型须命中启用字典行）。价格链路唯一真源 `lib/shared/seasoning-spec.ts` 的 `deriveSeasoningProductPrices()`：单价 = 来源每斤单价 ÷ (出成率/100)，其后与净料完全同构（成本价 → 出库价 → 标准规格价）。**菜品 BOM 选产物、按克计价**（行成本 = 产物出库价 × g ÷ 500，选料不按域过滤，香料产物自动进调料组）；存量直引原料的 `sourceId` 旧口径行只读保留。酱料配方机制（SauceIngredient 自制 + SauceRecipeDetail）业务剥离：写 API 冻结、页面下线，模型与历史数据只读
- **菜品（Dish）**：由净料（主料/辅料/小料，`DishNetDetail.role` 区分 main/support/minor——小料仅是 BOM 角色标签，无独立实体）、调料产物（DishSeasoningDetail，specId 指向 SeasoningProduct）、酱料（SauceIngredients，存量只读）及 `DishProcess` 工序组成

**排程 → 生产计划 → 净菜库存** 是当前业务主链路：
1. 用户创建 `Schedule`，选择日期、门店、菜品及份数
2. `lib/server/schedule-utils.ts` 中的 `buildCuttingOrders()` 按类别汇总净料（含小料行）；`buildPurchasePlans()` 按出成率折算毛需求生成 `PurchasePlan` 行（**库存抵扣已随 v002 下线，建议采购量 = 毛需求**），两者在同一 `$transaction` 内创建
3. `lib/server/production-plan-utils.ts` 把多店排程合并为生产计划单（切配汇总 + 采购汇总），生成时固化来源快照 v2（`stores[] + selfProduction[]`）。**新建/编辑为弹窗两视图**（复用排菜模块 workbench 弹窗，菜单名「切配」，标题「切配计划单」）：视图一选生产日期 + 备注（必填）+ 进行中排程单（可不选，搜索支持门店名 / 单号 / 菜品名）；视图二确认切配量——需求份数只读、计划切配份数可编辑（默认回显需求份数）、库存重点展示（不抵扣），行级 delta 按出成率折算并入原料毛需求后全量重算切配/采购，可右侧抽屉手工追加净菜（`origin: "manual"`）。**编号即简称**：`PPL-年月日-时分`（创建时刻，如 `PPL-20261126-1230`）
4. 「完成生产」按份逐行三态确认（完成 / 未完成 / 暂不确认），净菜入库（份 + g 双单位）→ 写台账 → 回写各店切配工单实际完成量。**实际生产份数可多可少**（多生产按实际入库，多余量留库存）；计划单完成入库时，关联「进行中」排程同步置**已完成**（2026-12-01 口径，排程完成不再等出库）
5. 出库单有三种来源（2026-12-01 口径）：**①排程单（主流程）**——行按该排程的切配需求回显（需求份数 = 工单需求量 ÷ 封装规格），可用量取净菜总库存、该排程关联切配单时压到批次余量；**②切配单（生产批次，次要）**——行按该收货门店在计划下关联排程的需求回显，无关联排程时回退整批余量；**③无来源手工出库**——行由用户自选净料，可用量为总库存。**有排程需求的行不允许超需求出库**；同一张排程限一张有效出库单；出库扣库存 + 写台账 + 标记是否按计划，**不回写排程状态**（排程完成只由切配入库驱动）。作废走事务回滚（作废 ≠ 删除）。**内部生产单页面已下线**（模型与历史数据保留只读，来源出库入口同步关闭）

**采购流程：**
- `PurchaseOrder` + `PurchaseOrderItem` 记录实际采购结果，一张单据一个供应商、多个食材
- 食材从食材、调味品、香料档案选择；缺失时在采购页复用标准表单新增
- 采购规格、采购单位与入库单位由食材档案锁定，服务端通过 `resolvePurchaseSpec()` 重新换算
- 采购台账按明细分页，顶部指标按当前筛选全量统计，默认仅正常单据
- 采购单状态为 `正常 / 已作废`；修改使用乐观锁，作废保留历史，不物理删除
- 当前不做 AI 识别、图片附件、报销结算、库存联动和食材价格自动更新

**库存（v002 净菜库存，已替代旧原料库存）：**
- `PreppedStock` 追踪每种净料的当前库存（sourceType 恒为 net，历史 minor 已合并），**双单位**（`current_portions` 份为主、`current_qty` 克为辅）
- `PreppedStockLedger` 为不可篡改的双单位流水（`stock_in` / `stock_out` / `stock_rollback`）
- 旧表 `Inventory` / `InventoryLedger` 保留但**已停用**，库存变动不再由采购单触发
- 暂无手动调整 UI；库存变动仅通过「完成生产」与出库单触发

## 认证与中间件

认证为自研 JWT（非 NextAuth）。详见根目录 `proxy.ts` 及 `lib/server/session.ts`：

> ⚠️ **Next.js 16 已把 `middleware.ts` 更名为 `proxy.ts`**（构建输出显示为 `ƒ Proxy (Middleware)`）。仓库中不存在 `middleware.ts`，改中间件逻辑请改 `proxy.ts`。

- **代理中间件**（`proxy.ts`）在所有路由上验证 `session` cookie，除 `/login`、`/api/auth/*`、`/api/health` 外
- 会话剩余不足 15 分钟时**滑动续期**并回写 cookie；`sessionVersion` 变更可强制所有会话失效
- 对于 API 路由，注入 `x-user-id` / `x-username` / `x-user-role` / `x-user-session-version` 请求头，而非重定向
- **服务端动作/组件** 使用 `lib/server/session.ts` 的 `getCurrentUser()`
- **API 路由** 使用 `lib/server/api-auth.ts` 的 `getUserFromRequest(req)` 读取注入的请求头
- 权限：`lib/shared/access-control.ts` 的 `canAccessPage` / `canAccessApi` 集中表；**未登记的 API 默认仅管理员可访问**
- 采购模块已开放；页面与 API 权限统一由 `lib/shared/access-control.ts` 控制
- 操作日志（`OperationLog` 模型）通过 `logOperation()` 辅助函数写入

**环境变量：** `SESSION_SECRET` **没有硬编码兜底**。`lib/server/env-check-node.ts` 在 Node 启动阶段强制校验 `SESSION_SECRET`（≥32 字符）与 `DATABASE_URL`，缺失直接 `process.exit(1)`。

## 关键代码模式

### 单位换算
单位换算的唯一来源是 `units` 字典表（重量类单位的 `gramsPerUnit`）：服务端经 `lib/server/unit-factors.ts` 的 `getJinFactors()` 查询、用 `lib/shared/unit-conversion.ts` 的 `buildJinFactors()` 构建「单位名 → 每斤系数」，注入 `spec-parser.ts` / `weight-format.ts` 的纯函数（第三参/第二参可选）。`DEFAULT_JIN_PER_UNIT` 与 500g/斤 仅为调用方未注入时的兜底默认值，**改换算优先改字典**。

### Prisma 使用
`lib/server/prisma.ts` 使用 Prisma 7 的 `PrismaMariaDb` 适配器（`@prisma/adapter-mariadb`）连接 MySQL 8.4，开发环境下客户端以全局单例缓存。数据库为 **MySQL 8.4**：禁止 PG 特性（数组列、`mode: "insensitive"` 等）。

### API 路由模式
大多数 API 路由遵循以下结构：
```ts
import { NextRequest } from "next/server";
import { prisma } from "@/lib/server/prisma";
import { logOperation, getUserFromRequest } from "@/lib/server/api-auth";
import { validateBody } from "@/lib/server/validate";
import { createXxxSchema } from "@/lib/server/schemas/xxx";

export async function GET(req: NextRequest) { /* ... */ }
export async function POST(req: NextRequest) { /* ... */ }
```

- **输入校验已全面接入 zod**：schema 统一放在 `lib/server/schemas/{domain}.ts`，通过 `validateBody` / `validateQuery` 使用
- **动态过滤不再使用 `any`**：`where` 一律标注为 `Prisma.XxxWhereInput`，多条件用 `where.AND` 组合
- **响应格式**统一走 `lib/server/api-response.ts`（`success` / `created` / `paginated` / `badRequest` / `notFound` / `conflict` / `internalError`）
- **列表 API 一律分页**（`page` / `pageSize` + `paginated`）

### 菜品成本口径
`lib/server/dish-costing.ts` 的 `getCurrentDishCostMap()` 按**当前**食材价格重算菜品成本（净料行（含小料）按出库价、调料产物行按产物出库价、旧口径调料行按每斤单价、酱料按配方成本 + 毛利率），**不信任 `Dish.cost` 历史快照**。菜品列表、菜品详情、排程详情均已接入。

### 客户端组件
许多页面均为 `"use client"`，通过 `fetch()` 向对应 `/api/*` 端点获取数据，而非使用服务端组件。共享组件位于 `app/components/`。

### 菜品创建向导
`app/components/dish-form/` 是菜品新建/编辑/查看的复合表单组件（页面级），在本地管理 BOM 状态，提交到：
1. `POST /api/dishes`（创建基础信息）
2. `PUT /api/dishes/[id]/bom`（保存 BOM）
3. `PUT /api/dishes/[id]/processes`（保存工序）

详见 [`app/components/dish-form/CLAUDE.md`](app/components/dish-form/CLAUDE.md)。

### 排程工具
`lib/server/schedule-utils.ts` 包含 BOM 拆解的核心业务逻辑。在排程创建时，于 Prisma `$transaction` 事务内调用。**请勿轻易修改**——它处理出成率折算、净料汇总、采购毛需求与单位换算；当前采购计划不做库存抵扣。

### CSV 处理
`lib/client/csv.ts` 提供自定义 CSV 解析/构建/下载工具。用于批量导入原料（`/api/ingredients/import`）。

## 样式约定

- Tailwind v4，在 `app/globals.css` 中使用 `@import "tailwindcss"` 语法
- 主题使用 oklch 色值及 CSS 变量
- 输入框聚焦使用 `primary` 色边框与柔和焦点环
- shadcn/ui 组件使用 `base-rhea` 风格变体
- 字体栈：系统中文无衬线字体（正文与标题）、系统等宽字体（数字与代码）
- 布局：左侧固定 80px 侧边栏，主内容区通过 `ml-20` 偏移
- 交互视觉以 `docs/interaction-visual-baseline-v1.md` 为唯一基线；工程与架构契约（枚举字典、模块形态、能力复用边界）以 `docs/system-iteration-foundation-v1.md` 为准
- 跨模块枚举必须落在 `lib/shared/`，并同时提供「枚举值数组 + 选项元数据 + 取值解析 + 合法性判断 + 渲染组件」五件套
- 跨业务域引用必须走 `app/components/ui/` 或 `lib/shared/`，禁止业务目录之间直接互相 import
- 页面骨架优先使用 `PageShell` / `PageHeader`；状态、空态、加载态和弹窗优先使用 `app/components/ui/` 下的业务封装
- 组件可视样张：`/ui-kit`

## 文档索引

| 文档 | 内容 |
|------|------|
| `CLAUDE.md`（本文件） | 项目全局概览与约定 |
| `AGENTS.md` | Kimi/Daimon 工作区安全红线与提交规范 |
| [`app/components/dish-form/CLAUDE.md`](app/components/dish-form/CLAUDE.md) | 菜品表单组件架构 |
| [`prisma/CLAUDE.md`](prisma/CLAUDE.md) | 数据库 Schema 与迁移 |
| [`app/api/dishes/CLAUDE.md`](app/api/dishes/CLAUDE.md) | 菜品 API 路由 |
| [`app/api/purchase-orders/CLAUDE.md`](app/api/purchase-orders/CLAUDE.md) | 实际采购单 API、汇总与导出 |
| [`app/api/schedules/CLAUDE.md`](app/api/schedules/CLAUDE.md) | 排程 API 与业务链路 |
| [`memory-bank/INDEX.md`](memory-bank/INDEX.md) | 项目记忆库索引 |
| `memory-bank/Product.md` | 产品定义 |
| `memory-bank/Database.md` | 数据模型详情 |
| `memory-bank/Router.md` | 页面路由树 |
| `memory-bank/Design.md` | UI 设计规范 |
| `docs/interaction-visual-baseline-v1.md` | **当前交互视觉唯一基线** |
| `docs/system-iteration-foundation-v1.md` | **全系统迭代升级基础**：六条通用契约、通用件清单、模块骨架、批次路线 |
| `docs/current-state-v1.md` | **当前事实正本**：模块状态、验证基线、债务优先级 |
| `docs/development-workflow-v1.md` | **开发流程正本**：Ready/Done、开发通道、WIP 与文档规则 |
| `docs/templates/requirement-card-v1.md` | 需求卡模板 |
| `docs/ingredient-library-iteration-review-2026-11.md` | 食材库最近一轮迭代总结（通用化的经验来源） |
| `docs/interaction-visual-baseline-v1-rollout-plan.md` | 交互基线落地批次计划 + 62 条 lint 清理专项 |
| `docs/production-data-package-spec-plan.md` | 生产数据「封装规格」补齐方案（分阶段、含回滚） |
| `docs/协作错误清单.md` | **重大协作错误清单**：记录协作中的重大失误与改正动作 |
| `memory-bank/progress.md` | 项目推进日志 |
| `docs/` | 产品需求文档（PRD） |
| `design/` | 设计文档 |

## Agent Skills

共享 Skill 的正本在 `.agents/skills/`（已纳入 git，所有 Agent 共用）；`.claude/skills/<name>` 是指向它的目录链接，仅为 Claude Code 发现而存在，**不要在那里改内容**。

**开始相关任务前先加载对应 Skill**：

| Skill | 触发场景 |
|---|---|
| `verify-change` | 代码改完、提交前、回答「是否通过」 |
| `prisma-migration-guard` | 改 `prisma/schema.prisma`、新增迁移、部署涉库 |
| `api-endpoint` | 新增或修改 `app/api/**` 路由 |
| `ui-baseline` | 任何页面 / 组件 / 弹窗 / 表格改动 |
| `module-iteration` | 新建或改造一个业务模块（主数据 CRUD 清单 / 详情 / 表单 / API） |
| `domain-pricing` | 价格、成本、出成率、单位、份量、库存份数 |
| `commit-hygiene` | `git add` / 提交 / 推送 / PR / 合并 |
| `requirement-intake` | 新需求、模糊改动、跨模块任务进入开发前 |
| `browser-test` | 新增、修改或排查关键用户路径的浏览器测试 |
| `release-deploy` | 推送、发布、生产部署与健康检查收口 |
| `cross-module-refactor` | 状态、请求入口、共享类型等横向治理 |
| `docs-curator` | 文档冲突、膨胀、过期方案或原型污染 |

维护规则见 [`.agents/skills/README.md`](.agents/skills/README.md)：只写仓库真实约定、引用而不复制、约定变更与 Skill 同提交。新增 Skill 时同时创建 `.claude/skills` 下的目录链接。

## 命名约定

- **API 路由文件**：统一为 `route.ts`
- **动态路由目录**：`[id]/` 用于数字 ID
- **组件/工具文件**：kebab-case（如 `dish-sheet-detail.tsx`、`schedule-utils.ts`）
- **Schema 文件**：`lib/server/schemas/{domain}.ts`（如 `dish.ts`、`purchase.ts`、`schedule.ts`）
- **类型文件**：与业务模块同名，优先放在 `lib/server/schemas/` 或 `app/components/{feature}/types.ts`

## 开发工作流

### 提交前强制检查

GitHub Actions `CI` 是最终质量来源：PR 必须通过 `static`、`test`、`prisma`、`browser`，`main` 推送额外执行全量 Jest 与生产构建。部署工作流会复用同一份 CI，禁止绕过。

分三档执行（与 `verify-change` Skill 口径一致，**不再要求每次提交前全量 build**）：

- **快速档（每次修改后）**：`npx tsc --noEmit`（约 13 秒）
- **提交档（git commit 前）**：`npm run verify`（tsc + ESLint + 全量 Jest，全量测试约 100 秒）；pre-push 钩子已自动执行，提交前可只跑定向 Jest
- **发布档（以下任一情况时追加）**：`npm run build` + Prisma 零差异校验
  - 修改 `prisma/schema.prisma` 或新增迁移
  - 修改 `next.config.ts`、`package.json`、构建 / Docker 配置
  - 新增依赖
  - 准备部署生产

提交约定：进度 / 备忘类 `docs:` 记录**不单独开提交**，随对应功能提交或批次收尾合并提交；临时脚本用完即删，或放入 `scripts/tmp/`（已 gitignore）。

### 新增 API 必选清单

1. 输入校验（zod schema 或严格手动校验）
2. 操作日志（`logOperation`）
3. 错误处理（标准响应格式）
4. 类型安全（禁止新增 `any`）
5. 分页（列表 API）
6. 权限检查（必要时按角色控制）

详见 `AGENTS.md` 完整规范。

### 数据库变更流程

1. 修改 `prisma/schema.prisma`
2. 执行 `npx prisma migrate dev` 生成迁移文件（**禁止对生产 `db push`**）
3. 更新 [`prisma/CLAUDE.md`](prisma/CLAUDE.md) 与 `memory-bank/Database.md`
4. 同步更新 `lib/server/schemas/` 下的 zod schema 与对应 API 路由
5. 提交前执行**零差异校验**：`npx prisma migrate diff --from-migrations prisma/migrations --to-schema prisma/schema.prisma --script` 必须输出空迁移

## 当前技术债

- **交互基线落地**：lint 告警已清零（0 error / 0 warning，含设置模块）；剩余工作是逐页目视回归，批次计划见 `docs/interaction-visual-baseline-v1-rollout-plan.md`
- **生产数据待办（已复核关闭）**：存量净料/小料 `package_spec` 已全部回填 —— 2026-11-15 生产库只读复核 70 条全部有效（5g~2000g，0 NULL / 0 负值），原方案文档 `docs/production-data-package-spec-plan.md` 保留为备查
- **旧库存表并存**：`inventory` / `inventory_ledger` 已停用但未清理，待定下线时点
- **采购模块回归**：实际采购单已上线，仍需补浏览器三档宽度目视与一线现场验收
- **测试覆盖**：测试集中在纯函数、工具层与通用组件（当前规模以 `npm test` 输出为准）；API 路由与业务组件覆盖仍薄，建议从 `lib/server/schedule-utils.ts`、`lib/server/production-plan-utils.ts` 和净菜库存链路补起
- **客户端组件化**：大量 `"use client"` + `fetch()`，服务端组件化可逐步推进

## 重要说明

- **Next.js 破坏性变更：** 这是 Next.js 16 配合 React 19。API 和约定可能与旧版本不同。不确定时，请查阅 `node_modules/next/dist/docs/`。详见 `AGENTS.md`。
- **菜品状态生命周期：** `draft` 草稿 → `published` 已发布 → `inactive` 已停用（`pending` 已废弃）。只有草稿可编辑；发布与恢复发布必须通过 `POST /api/dishes/[id]/status` 的服务端校验；停用只影响新建排程，历史排程与生产计划保留。
- **测试已配置：** Jest 30 + @testing-library/react + supertest，当前全绿（规模以 `npm test` 输出为准，不在文档中写死）。新增测试优先覆盖纯函数与核心算法（`lib/server/__tests__/`、`lib/shared/__tests__/`、`lib/client/__tests__/`）。
- **部署：** `next.config.ts` 设置 `output: "standalone"`。构建需要 `DATABASE_URL` 环境变量。
