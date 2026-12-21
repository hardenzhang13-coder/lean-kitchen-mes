# 精益厨房 V3 — 功能与页面路由设计

> 基于 V3 产品定义和 Database.md，梳理所有页面路由、功能、交互。
> 本文件于 2026-11-14 按当前代码实现全量校正，与 `app/` 目录下的 `page.tsx` 一一对应。

---

## 一、路由树总览

```
/                                  工作台
│
├── /schedules                     菜品排程单（一级菜单「排程」）
│   ├── /schedules                 按状态三列看板；新建走弹窗（无独立新建页）
│   ├── /schedules/[id]            排程详情
│   ├── /schedules/[id]/edit       排程编辑
│   └── /schedules/[id]/print      排程打印
│
├── /production-plans              切配计划单（一级菜单「切配」）
│   ├── /production-plans          按状态三列看板；新建/编辑均为弹窗（URL 参数 ?create=1&date= / ?scheduleId= / ?editId= 驱动）
│   ├── /production-plans/[id]     计划单详情（含完成生产；待效「修改」就地开编辑弹窗）
│   ├── /production-plans/[id]/print     计划单打印
│   └── /production-plans/[id]/labels    切配标签打印
│
├── /self-production-orders        ~~内部生产单~~ 已下线（2026-11-22）：页面删除，模型与历史数据保留只读
│
├── /inventory                     库存管理（v002 净菜库存，三 Tab）
│   ├── /inventory                 当前库存 / 出库单 / 出入库流水
│   ├── /inventory/outbound/new    创建出库单（两步向导）
│   ├── /inventory/outbound/[id]   出库单详情（打印 / 作废回滚）
│   └── /inventory/outbound/[id]/print   出库单打印
│
├── /dishes                        菜品库
│   ├── /dishes                    菜品列表
│   ├── /dishes/new                新建菜品
│   ├── /dishes/[id]               菜品详情
│   └── /dishes/[id]/edit          菜品编辑
│
├── /ingredients                   食材库
│   ├── /ingredients               食材库总览（转化流程图）
│   ├── /ingredients/raw           原料清单
│   ├── /ingredients/raw/[id]      原料详情
│   ├── /ingredients/net           净料清单
│   ├── /ingredients/net/[id]/labels    净料标签打印
│   ├── /ingredients/food           食材清单（食材/净料两 Tab，标题「食材库」；小料已并入净料）
│   ├── /ingredients/seasoning     调味品（页签：调味品 / 调料清单 / 酱料清单）
│   ├── /ingredients/spice         香料（页签：香料 / 香料清单）
│                                  （/ingredients/sauce 酱料清单已于 2026-11-25 随酱料机制业务剥离下线）
│
├── /purchases                     采购管理
│   ├── /purchases                 采购台账 / 采购单 / 采购汇总
│   ├── /purchases/new             新增实际采购单（独立页面）
│   └── /purchases/[id]/edit       编辑实际采购单
│
├── /settings                      系统设置
│   ├── /settings                  设置总览（固定四列）
│   ├── /settings/classes          原料分类（三页签；统一展示自动编号）
│   ├── /settings/categories       菜品类别
│   ├── /settings/net-packagings   净菜包装
│   ├── /settings/portions         份量档案
│   ├── /settings/units            单位
│   ├── /settings/stores           门店管理
│   ├── /settings/suppliers        供应商
│   ├── /settings/users            用户管理（user.view；账号启停、绑定角色与门店范围）
│   ├── /settings/roles            角色权限（role.view；双栏工作台：左角色卡 + 右权限矩阵，吸底保存条）
│   ├── /settings/profile          个人资料
│   └── /settings/agent            Agent 接入（agent_credential.view；令牌签发、启停与作用域）
│
├── /ui-kit                        交互视觉基线可视验收页
├── /forbidden                     无权限页
└── /login                         登录页
```

页面数量以 `app/**/page.tsx` 为准，当前快照见 `docs/current-state-v1.md`。

---

## 二、侧边栏导航

紧凑图标式侧边栏，`fixed left-0 top-0 h-full w-20`（80px），内容区留出 `ml-20`。

```
┌──────────┐
│   🍳     │  ← 品牌区（Logo + 「精益厨房」）
├──────────┤
│  ⊞ 工作台 │   /
│  📅 排程  │   /schedules          菜品排程单
│  📋 切配  │   /production-plans   切配计划单（新建/编辑为弹窗两视图）
│  🛒 采购  │   /purchases      采购台账 / 采购单 / 采购汇总
│  📦 库存  │   /inventory
│  🍽️ 菜品  │   /dishes
│  🥬 食材  │   /ingredients
│  📖 设置  │   /settings
├──────────┤
│   👤 退出 │   个人资料 / 退出登录
└──────────┘
```

样式规则：
- nav-btn: `flex flex-col items-center justify-center w-16 h-16 rounded-md gap-1`
- active: `bg-primary/10 text-primary` + 左侧 `before:` 竖条指示器
- default: `text-muted-foreground hover:text-foreground hover:bg-muted`
- 导航项按当前用户角色过滤（`canAccessPage`），无权限项不渲染

---

## 三、页面详细设计

### 3.0 工作台 `/`

**功能：** 一周经营概览（`GET /api/dashboard/weekly`）。

**内容：**
- 顶部：问候 + 个人菜单（个人信息 / 退出登录）；侧边栏不再承载用户区
- 周切换：上一周 / 本周 / 下一周，`?week=<周一日期>` 写回 URL，刷新可回到同一周；窄屏横向滚动
- 表格式周历：左列为「菜品排程单」「生产计划单」两行，7 个日期列贯穿两行；每格列出该日单据，空态给出「新增排程 / 新增计划」，按权限直接打开对应创建弹窗并预填该日期
- 状态：加载中 / 空状态 / 正常

---

### 3.1 菜品排程单 `/schedules`

**功能：** 一级菜单「排程」。内容区按状态分成**三列看板**（待生效 / 进行中 / 已完成），单据以扁平卡片放在对应列里，卡片上直接推进流程，不必先进入详情。卡片上不再重复展示状态（由所在列表达）。

- 列头用状态色图标与文字 + 一句话说明（待生效=待确认可改可删 / 进行中=已确认等待切配入库 / 已完成=已切配入库，可继续出库）区分三列，**列容器不带状态底色**；列头显示该状态总张数，单列超过 100 张时提示用搜索或日期缩小范围。
- **筛选（固定顺序）：** 搜索框 → 日期（单日）→ 门店。状态筛选已下线——状态由列直接表达。
- 卡片底部左侧显示制单人，右侧**只有主操作**；复制、编辑等次级动作不放卡片，收敛到详情页。

**卡片主操作（按状态唯一）：**

| 状态 | 主操作 |
|---|---|
| 待生效 | 确认生产 |
| 进行中 · 已纳入生产计划 | 查看生产计划 |
| 进行中 · 未纳入生产计划 | 等待排产（禁用，不可点击） |
| 已完成 | 查看详情 |

只读角色（业务运营）只看到「查看详情」，写操作按钮不渲染；写操作仍由 API 层限制为管理员 / 厨师长。

**点击卡片**直接打开预览弹窗（`AppDialogContent size="workbench"`，尺寸与创建净料/小料表单一致），内含排程菜单 / 切配工单 / 采购计划三个 Tab 与「查看完整详情」入口。

#### 新建菜品排程（弹窗，无独立页面）
点页面右上角「菜品排程」打开弹窗：

1. 第一行：**选择门店**（占 4 列）、**售卖日期**（即 `scheduleDate`，默认明天，日期控件带星期）。
2. 下方左右分区 **4:6**：左「已选菜品」（带标题栏与「N 道 · M 份」，一行一个菜），右「菜品库」（带标题栏、搜索与分类筛选）。
3. **标题没有输入项**：服务端按 `门店名称 · 周二（11月21日）·菜单` 生成（`lib/shared/schedule-title.ts`），创建与修改接口都忽略客户端传入的 `title`。
4. 点「完成」→ `POST /api/schedules`（服务端同一事务生成切配工单与采购计划行）→ 关闭弹窗并跳转该排程详情页。
5. `?create=1` 直接打开空弹窗；`?copyFrom=<排程ID>` 打开并回填门店与菜品（标题按新门店/日期生成）。

#### 排程详情 `/schedules/[id]`
- `PageHeader`：返回、状态、打印点菜单 / 复制；按状态给 修改 / 删除 / 确认生产 / 纳入生产计划单
- 摘要信息（`InfoTile`）：日期、门店、菜品与份数、制单信息
- 生产计划关联条；未回录售出份数提醒
- `SectionTabs` 分区：排程菜单 / 切配工单 / 采购计划 / 销售回录（待生效时不显示销售回录）
- 切配工单：净料名称、规格、需要量、单位、状态；**缺封装规格时顶部警示**，避免到完成生产才整单回滚
- 采购计划：原料名称、毛需求量、建议采购量、单位、金额、状态
- 销售数据回录：按实际售出份数回写，用于复盘

#### 排程打印 `/schedules/[id]/print`
菜单 + 切配工单 + 采购计划三段式打印视图：`?doc=menu`（门店点菜单）、`?doc=cutting`（切配工单）、`?doc=purchase`（采购计划，`&mode=supplier` 按供应商拆单）。


---

### 3.2 切配计划单 `/production-plans`

**功能：** 一级菜单「切配」。切配中心的汇总单据，把多店排程合并为一份切配 + 采购任务。

**列表** 与菜品排程单同构：按状态三列看板（待生效 / 进行中 / 已完成），列头带状态色与说明；**筛选固定为搜索框 → 日期（单日）**，无状态筛选与门店筛选（计划单本身跨店汇总，没有门店维度）。

**卡片主操作（按状态唯一）：**

| 状态 | 主操作 |
|---|---|
| 待生效 | 编辑（就地开弹窗）+ 确认生产 |
| 进行中 | **完成切配**：列表内直接打开确认弹窗 |
| 已完成 | 查看详情 |

卡片复用排菜模块拟物索引卡（`skeu-index-card`，`data-status` 三态换肤）：头部 label「切配中心」、名称位 = 编号（编号即简称，mono），日期盒 = 生产日期（与排菜模块同构：日 + 月·周几）；明细区 = 备注（无「查看更多」），无备注回退「汇总 N 张门店排程单」；卡高用 compact 变体收窄；底部统计「N 类 / M 份」（大类 = cuttingJson 行 l1Name 去重，份 = 计划切配份数合计）。点击卡片打开 workbench 预览弹窗。

**数据口径（`lib/server/production-plan-utils.ts`）：**
- 来源：门店排程（`scheduleIds`），**可以为空**（纯手工切配计划，schema 要求此时 adjustments 至少一行份数 > 0）
- 切配按 `(sourceType, sourceId)` 跨来源合并，净料用量相加；份数 = 合并量 ÷ 封装规格重算
- 行级调整（`adjustments: { sourceId, portions }[]`）：命中排程基线行则覆盖份数（基线保留在 `originalPortions`），delta 按 `份数差 × 封装规格 × 100 / 出成率` 折算原料毛需求并入采购；未命中则校验净料有效后追加 `origin: "manual"` 行并同口径并入采购
- 采购按 `(sourceType, sourceId)` 合并毛需求（克）；**不做库存抵扣**；`grossNeed` 不足时 clamp 到 0、行保留
- 生成时固化来源快照 v2（`lib/shared/production-plan.ts`：`stores[] + selfProduction[]`，兼容只读 v1；内部生产单下线后新单 `selfProduction: []`）
- 规格变更自动重算（incomplete-document-recalc / seasoning-spec-recalc）经 `planAdjustmentsFromCuttingJson()` 把 `cuttingJson` 行份数还原为 adjustments，保留用户调整

#### 新建/编辑切配计划（弹窗两视图，无步进条）

弹窗复用排菜模块骨架（`AppDialogContent size="workbench"` + skeu-panel 双栏 picking），内部 `view: "pick" | "confirm"` 切换。

1. **视图一「选择排程单」**：生产日期（DatePicker）+ **备注（必填，≤200 字）** + 选择进行中排程单。不按生产日期过滤；搜索支持门店名 / 单号 / 菜品名（`/api/schedules?q=` OR）；右栏候选卡片一行两列（门店 / 单号 / 份数 / 日期），左栏已选。底部主操作「**确认切配量**」，未选任何排程也可直接进入（纯手工切配计划）。
2. **视图二「确认切配量」**：表格列 = 分类 / 名称 / 封装规格 / **需求份数（只读高亮）** / **计划切配份数（skeu-input 可编辑，默认回显需求份数，手工行默认 0）** / 切配量 / **当前库存（份 + g，重点展示，仅参考不抵扣）** / 来源（排程/手工）/ 操作。库存 ≥ 需求份数的排程行给绿色系「可以移除」标识 + 移除按钮；移除语义 = 排程行提交 portions=0（行从视图消失、服务端行保留 0），手工行直接剔除。「**添加切配净菜**」走右侧抽屉（RecordSheet）：搜索 + 一级分类筛选 + 候选卡片 picking（`/api/net-ingredients`，缺封装规格不可纳入）。底部主操作「**确认切配计划**」→ POST `/api/production-plans`（编辑态 PUT）。客户端校验至少一行计划切配份数 > 0。
3. 无标题输入项：服务端按 `切配中心·周X（M月d日）切配计划` 生成标题；**编号即卡片简称**，规则 `PPL-年月日-时分`（创建时刻，如 `PPL-20261126-1230`，同分钟第 N 张追加 `-N` 后缀），编辑不变更。
4. `?scheduleId=<排程ID>` 预选单张（排程详情「纳入切配计划单」入口）；`?editId=<计划ID>` 编辑（待生效才可改，GET 详情回填 planDate/备注/排程/行份数）。
5. 预览端点 `GET /api/production-plans/preview?scheduleIds=1,2`（可空）：返回合并 cutting/purchase 行并附当前库存（行内 availablePortions/availableQtyG + 全量 stockMap/stockById），供视图二手工行库存展示。

#### 详情 `/production-plans/[id]`
- 摘要信息：编号、状态、来源排程、汇总份数、制单人（SkeuButton 操作区、PageTabs 页签、skeu 提示条，与排菜详情同构）
- Tab：切配汇总 / 采购汇总 / 来源排程
- **完成生产**（核心动作）：
  - 按份逐行确认，三态：完成 / 未完成 / 暂不确认（hold）
  - 「完成」行必须填实际完成份数，且该净料必须有封装规格，否则整单事务回滚
  - 提交后：净菜入库（份 + g 双单位）→ 写台账 → 回写各店切配工单 `actualQty` → 计划单终态
- 打印：计划单打印 + 切配标签打印（标签张数 = 用量 ÷ 封装规格）

#### 内部生产单 `/self-production-orders`（已下线，2026-11-22）

页面与写入口全部下线（列表/详情页、新建/编辑/激活/删除路由均删除）；模型 `SelfProductionOrder` / `SelfProductionItem` / `ProductionPlanSelfOrder` 与历史数据保留，API 仅留 GET 只读（生产计划单「内部生产」页签的历史快照展示依赖），出库新建入口同步移除。其「按日期指定净料/小料份数」能力并入生产计划单新建向导第二步的手工行（`origin: "manual"`）。

---

### 3.3 库存管理 `/inventory`

**功能：** v002 净菜库存，三个 Tab。

| Tab | 内容 |
|---|---|
| 当前库存 | 每个净料的当前份数与克数（双单位），按来源分组 |
| 出库单 | 出库单列表（11 列）：单号、日期、出库主体、来源单据、出库份数、合计金额、是否按计划、状态、库管、出库时间、操作 |
| 出入库流水 | 台账（双单位）：时间、品类、类型、份数、g、结存、来源单据、操作人 |

#### 创建出库单 `/inventory/outbound/new`
两视图工作台，顶部固定「出库时间 + 备注」：
1. 选择视图：左侧收货门店；右侧默认「排程单」，可切「切配单」或「无来源手工出库」。
2. 明细视图：全宽明细按份编辑实际出库份数 → 行金额实时计算 → 提交。排程来源按需求份数回显，可用量取净菜总库存；切配单来源按收货门店在计划下的排程需求回显，可用量取批次余量；手工来源由用户自选净料。所有来源统一扣总库存、写台账，切配单来源同时扣批次余量；出库不回写排程状态。

> 切配中心（内部生产单）来源出库已下线：`createOutboundSchema` 拒绝 `selfOrderId` 并给明确文案；历史单据的渲染逻辑保留。

#### 出库单详情 `/inventory/outbound/[id]`
- 打印 + **作废**（作废 ≠ 删除，走事务回滚总库存、批次余量与台账；不回写排程状态）
- 合计金额 = 出库价（元/斤快照）× 出库 g ÷ 500

---

### 3.4 菜品库 `/dishes`

#### 列表 `/dishes`
- 搜索 + 状态筛选
- 列表含成本列（**按当前食材价格实时重算**，不是历史快照）
- 点击行进入详情

#### 详情 / 编辑 `/dishes/[id]`、`/dishes/[id]/edit`
- 基础信息：名称、编号、类别、菜系、工艺、口味、份量、季节、荤素类型
- 配方构成 4 类：
  - 主料/辅料（`dish_net_details`）：净料、用量(g)
  - 小料（`dish_net_details` role=minor，2026-11-28 并入）：净料、用量(g)
  - 调料（`dish_seasoning_details`）：选**调料产物**（`SeasoningProduct`，单品/复合/成品酱料三类型混合）+ **手填克数**，成本 = 产物出库价 × 克数 ÷ 500（无份量）；存量直引调味品的旧口径行只读保留
  - 酱料（`dish_sauce_details`）：**写入口已下线**（2026-11-25 酱料机制业务剥离），存量行只读渲染
- 加工流程：4 阶段（初加工 → 预处理 → 上灶加工 → 出锅成品），每阶段有序步骤
- 状态生命周期：`draft` → `published` → `inactive`；已发布/已停用菜品需先恢复为草稿才能编辑
- 保存分三步提交：`POST /api/dishes` → `PUT /api/dishes/[id]/bom` → `PUT /api/dishes/[id]/processes`

---

### 3.5 食材库 `/ingredients`

#### 总览 `/ingredients`
流向看板：食材、调味品、香料三类节点流向菜品库；调味品/香料卡片明细指标由两级分类动态驱动：基础档案计数 + 各一级分类产物汇总（产物按来源 kind 归域）；统一计价规则面板。**「酱料」节点与页面已随酱料机制业务剥离移除**（模型/历史数据只读保留）。

#### 清单页
`/ingredients/food`（食材清单两 Tab：食材清单/净料）| `/ingredients/seasoning`（调味品）| `/ingredients/spice`（香料，2026-11-29 新增）

| 清单 | 突出字段 | 操作顺序 |
|---|---|---|
| 食材 | 名称、每斤单价 | 编辑（默认动作按钮）→ 转化（转净料，主操作最右）；入库单位隐藏 |
| 净料 | 名称、标准规格价 | 编辑 → 删除 |
| 调味品 | 名称、每斤单价 | 查看 → 编辑 → 转化（转调料，主操作最右） |
| 香料 | 名称、每斤单价（同调味品列结构，「香料分类」胶囊列） | 查看 → 编辑 → 转化 |
| 调料 | 名称、标准规格价（列对照净料清单：来源/包装规格/出成率/调料单价/毛利率） | 编辑 → 删除 |

通用交互（按交互视觉基线 v1）：
- 表头统一加粗，字段单行完整显示，不使用省略号截断
- 表头不携带单位，单位由数值行表达（如 `¥3.56/斤`）
- 详情通过**点击整行**进入半屏抽屉（50vw），按「基础信息 / 采购与计量 / 包装与规格 / 价格与成本」分组
- 操作列直接展示当前行可执行的全部业务动作图标，不折叠进「更多」菜单

#### 调味品 `/ingredients/seasoning`（2026-11-30 两级分类改造）
- 页面结构对齐食材库：顶部 `PageTabs` 只承载数据实体——「调味品 / 调料清单 / 酱料清单」；分类使用工具栏 `CategoryFilter` 级联筛选，不做分类页签。
- 原料列表 = `/api/ingredients?kind=seasoning&typeL1Id=`，原材料只展示「一级分类」一列；工具栏分类筛选器只选择一级。
- 行操作对齐食材库：原料 = 编辑 / 转化；调料 = 使用概况 / 编辑，删除下沉到原料详情抽屉或调料编辑弹窗。
- 「调料清单」= 全部调味品产物；「酱料清单」= 固定筛选一级分类「成品酱料」的产物，作为复合酱料后续专项入口。
- URL 使用 `?tab=ingredients|products|sauces`；旧 `?tab=<类型名称>` 与 `?view=` 自动兼容。
- 调味品不挂食材分类体系；原材料档案只归属一级分类 ID，二级分类在转化调料时选择。
- 「转化」= 创建调料：模型 `SeasoningProduct`；转化弹窗在来源档案一级分类下选择正式二级，产物保存该二级分类 ID。
- 调味品详情抽屉底部功能区：左侧「删除」，中间「复制 / 编辑」（与基线 §6.2.4 一致）
- 行操作：编辑、删除（被菜品引用时拒绝删除）
- 菜品 BOM **选调料、按克计价**（行成本 = 调料出库价 × g ÷ 500）；存量直引调味品的旧口径行只读保留

#### 香料 `/ingredients/spice`（完整镜像调味品两级分类）
- 顶部页签为「香料 / 香料清单」；香料原材料只展示一级分类，转化产物才选择二级。数据域固定 `kind=spice` / `sourceKind=spice`。
- 建档编号前缀 `SPI-`；一二级香料分类均必填，不挂食材分类树（服务端强制 l2/l3 置 null）。
- 转化产物与调味品**同表同链路**（`SeasoningProduct`，SP 编号沿用），BOM 选料不按域过滤，香料产物自动进菜品 BOM 调料组

#### 原料详情 `/ingredients/raw/[id]`
#### 净料标签 `/ingredients/net/[id]/labels`
净料/小料的包装标签打印，标签张数按 `用量 ÷ 封装规格` 计算。

---

### 3.6 采购管理 `/purchases`

- **采购台账**：按日期、门店、供应商、类别、状态、关键词筛选实际采购流水；明细级分页，顶部指标按当前筛选全量统计，默认仅正常单据。
- **采购单**：按供应商单据维度管理，一张单据一个供应商、多个食材；支持详情、修改、作废。
- **采购汇总**：按经营类别和供应商汇总采购金额与数量。
- **新增/编辑采购单** `/purchases/new`、`/purchases/[id]/edit`：独立页面，支持食材选择、当前页新增食材、类别固定标签、规格换算；已作废单不可编辑。
- **常供填充**：新增页提供“载入常供原料”，按供应商历史供应记录多选，加入后自动去重，数量和金额由业务人员填写。
- **修订追溯**：采购详情采用“采购明细 / 修订记录”分区，可查看创建、修改、作废的版本快照。
- **导出**：按内容类型、时间、门店、供应商、类别、状态、关键词、字段范围导出 CSV，可沿用当前列表筛选并实时预览。
- **附件**：不做上传与展示；`purchase_attachments` 已通过迁移删除。
- **Demo**：`/demo/purchase` 已下线，正式采购模块为唯一入口。
- **业务边界**：不关联采购计划、不更新食材价格、不联动库存、不做报销结算。

---

### 3.7 系统设置 `/settings`

**设置总览 `/settings`**：固定四列展示（仅适配 Web 桌面端），入口为原料分类、菜品类别、净菜包装、份量、单位、门店管理、供应商、用户管理。

**列表页（结构相同，CRUD）**：
`/settings/classes` | `/settings/categories` | `/settings/net-packagings` | `/settings/portions` | `/settings/units` | `/settings/stores` | `/settings/suppliers` | `/settings/users`

| 页面 | 说明 |
|---|---|
| 原料分类 | 食材分类树 / 调味品两级分类 / 香料两级分类；均展示编号。食材新建可留空自动生成，调味品/香料编号完全自动生成 |
| 菜品类别 | 菜品分类字典 |
| 净菜包装 | 包装名称 + 包装尺寸；同名可配多个尺寸；被净料引用时禁止改名/改尺寸，只能停用 |
| 份量 | 场景、份量标签与倍率；单人份为锁定基本单元 |
| 单位 | 单位字典与换算系数（重量类单位维护 `gramsPerUnit`） |
| 门店管理 | 门店档案与营业价 |
| 供应商 | 供应商字典 |
| 用户管理 | 仅管理员可见，用户 CRUD 与角色分配 |

**个人资料 `/settings/profile`**：所有角色可见。

---

### 3.8 辅助页面

- **`/ui-kit`**：交互视觉基线的可视验收页，组件改动必须同步样张
- **`/forbidden`**：无权限访问时由 `proxy.ts` 重写到此页
- **`/login`**：登录页，已登录访问会重定向回工作台

---

---

### 3.9 调料产物 API（2026-11-25 调味品模块整体升级）

> 由 `/api/standard-seasonings` 改名扩展而来（旧目录已删除）；产物层全面启用，菜品 BOM 选产物按克计价。

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/seasoning-products` | 调料产物列表（分页；`q` 只搜名称；支持 `productType` / `sourceIngredientId` 过滤；每行附派生价格） |
| POST | `/api/seasoning-products` | 新建产物（纯转化口径：来源须 `kind∈{seasoning,spice}`（2026-11-29 放宽）且已设类型、类型命中启用字典行，产物类型继承来源；出成率 0.01-500；单价服务端派生忽略客户端传入；编号 `SP-xxxx`） |
| GET | `/api/seasoning-products/[id]` | 产物详情（含派生价格） |
| PUT | `/api/seasoning-products/[id]` | 更新；封装规格/出成率/加工费/毛利率变化时联动 BOM 行、重算菜品成本并重建未完成的排程与生产计划（有执行进度返回 409）；换来源时类型跟随新来源 |
| DELETE | `/api/seasoning-products/[id]` | 软删除；被菜品 BOM 引用时拒绝 |

**权限**：已登记到 `lib/shared/access-control.ts` 的主数据前缀，读 admin/operations，写 admin/operations（与 `/api/net-ingredients` 同级）。

### 3.10 调味品/香料两级分类 API（2026-11-30）

> 一级是业务大类，二级是档案与产物的实际归属；domain 与 kind 同名。

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/ingredient-types` | 返回一级分类树；设置页默认分页、`includeInactive=1` 查全量；业务端 `all=1&domain=` 返回完整启用树 |
| POST | `/api/ingredient-types` | 无 `parentId` 新增一级并自动生成系统「未细分」；有 `parentId` 新增二级；同级重名 409 |
| PUT | `/api/ingredient-types/[id]` | 更新一级/二级；一级停用级联停用二级；二级可同域换上级；系统「未细分」不可编辑 |
| PUT | `/api/ingredient-types/reorder` | 一级或同父级二级批量排序，系统分类不参与 |
| DELETE | `/api/ingredient-types/[id]` | 一级整树或二级无业务引用时删除；被引用返回 409 并引导停用 |

**权限**：已登记主数据前缀（`/api/ingredient-types`）。写校验真源 `lib/server/ingredient-type-utils.ts`（create 严格 / update 放行现值）。

## 四、页面状态约定

| 状态 | 说明 | 组件 |
|---|---|---|
| 加载中 | 结构稳定的骨架屏 | `LoadingState`（table / list / card-grid / page / inline） |
| 空数据 | 说明原因 + 给出下一步动作 | `EmptyState` |
| 错误 | 错误原因 + 重试或修改路径 | Toast + 内联提示 |
| 正常 | 正常展示数据 | — |

---

## 五、交互原则

1. **交互视觉以 `docs/interaction-visual-baseline-v1.md` 为唯一基线**，页面骨架优先用 `PageShell` / `PageHeader`，状态、空态、加载态和弹窗优先用 `app/components/ui/` 下的业务封装。
2. **弹窗只走 `AppDialogContent` 语义尺寸**（compact / form / wide / workbench），业务页面不写像素宽度。
3. **简单 CRUD 用弹窗**（`FormDialog`），超过 8 个字段、多步骤或需横向对照时用独立页面（`PageShell variant="workspace"`）。
4. **表单提交中禁用重复提交**；失败保留用户输入；成功后明确跳转或关闭。
5. **删除操作二次确认**，破坏性操作说明影响范围与是否可恢复，默认焦点不落在危险按钮。
6. **列表页统一搜索 / 筛选 / 重置**（`ListToolbar`）+ 分页（`Pagination`，只保留上一页 / 当前页 / 下一页）。
7. **操作日志**：所有增删改通过 `logOperation` 写入 `operation_logs`。

---

*版本：v2.1 | 2026-12-07 | 采购模块升级为实际采购单、明细分页台账、汇总与范围导出；移除采购锁定、AI 识别、报销与附件口径*
