# 精益厨房 V3 — 数据模型与业务口径

> 本文描述当前业务表、关键关系与状态口径；字段、类型、索引和约束的唯一真相是 `prisma/schema.prisma`。当前 Model 与迁移数量见 `docs/current-state-v1.md`。

## 一、核心领域关系

```text
基础字典
  ├─ 菜品类别 → Dish
  ├─ 食材三级分类 → Ingredient(food)
  ├─ 调味品/香料两级分类 → Ingredient(seasoning/spice) → SeasoningProduct
  ├─ 份量档案 → Dish / NetIngredient 的份量标签
  ├─ 单位字典 → 全系统单位换算
  ├─ 门店 → Schedule / OutboundOrder / PurchaseOrder
  └─ 供应商 → Ingredient / PurchasePlan / PurchaseOrder

食材与菜品
  Ingredient(food) → NetIngredient → DishNetDetail → Dish
  Ingredient(seasoning/spice) → SeasoningProduct → DishSeasoningDetail → Dish
  SauceIngredient → DishSauceDetail（历史只读）

排程与生产
  Store → Schedule → ScheduleItem → Dish
                  ├→ CuttingOrder
                  └→ PurchasePlan
  Schedule ↔ ProductionPlanSchedule ↔ ProductionPlan
  ProductionPlan → cuttingJson / purchaseJson / sourceScheduleJson 快照
  ProductionPlan → PreppedStockBatch

净菜库存
  ProductionPlan → 完成生产 → PreppedStock + PreppedStockLedger + PreppedStockBatch
  OutboundOrder → OutboundOrderItem → 扣减 PreppedStock / PreppedStockBatch
  OutboundOrder 作废 → stock_rollback 台账与库存回滚

实际采购
  Supplier → PurchaseOrder → PurchaseOrderItem
                       └→ PurchaseOrderRevision
```

## 二、基础字典

| 表 | 作用 | 当前状态 |
|---|---|---|
| `dish_categories` | 菜品类别 | 活跃 |
| `portion_profiles` | 份量标签、场景与倍率 | 活跃；单人份基本单元锁定 |
| `ingredient_categories_l1/l2/l3` | 食材三级分类 | 活跃；仅食材域使用 |
| `ingredient_type_l1s/l2s` | 调味品/香料两级分类 | 活跃 |
| `units` | 单位与重量换算系数 | 活跃 |
| `suppliers` | 供应商 | 活跃 |
| `stores` | 门店与场景 | 活跃 |
| `net_packagings` | 净菜包装字典 | 活跃 |

### 份量口径

- `multiplier` 为正整数，业务语义为 `份量 = 单人份 × multiplier`；
- `isBase=true` 的单人份行不可编辑、停用或删除；
- 菜品与净料保存份量标签字符串，写入前必须命中份量档案；
- 调料产物无份量字段，菜品 BOM 按克使用。

### 分类口径

- 食材分类为三级，一二级必填、三级可选；
- 调味品与香料不挂食材分类树，使用独立两级分类；
- 原材料归属一级分类，转化产物归属正式二级；
- 运营数据只在空表初始化，部署不得按“缺失即插入”复活已删除分类。

## 三、食材与菜品

| 表 | 作用 | 关键说明 |
|---|---|---|
| `ingredients` | 食材、调味品、香料原料档案 | `kind` 为 food / seasoning / spice |
| `net_ingredients` | 净料档案，小料已并入 | `packageSpec` 是按份换算基准 |
| `standard_seasonings` | 调料产物，Prisma 模型 `SeasoningProduct` | 只能由调味品/香料转化生成 |
| `sauce_ingredients` | 旧酱料档案 | 历史只读 |
| `dishes` | 菜品主档 | 状态 draft / published / inactive |
| `dish_net_details` | 菜品净料明细 | role = main / support / minor |
| `dish_seasoning_details` | 菜品调料产物明细 | 新口径按克计价 |
| `dish_sauce_details` | 菜品酱料明细 | 历史只读 |
| `dish_processes` | 加工工序 | 按 stage + stepNo 排序 |

### 价格与用量

- 净料价格由来源原料实时价格与出成率派生，服务端忽略客户端传入单价；
- 净料 BOM 用量唯一真源是 `NetIngredient.packageSpec`；
- 调料产物价格由来源调味品/香料价格、出成率、加工费与毛利率派生；
- 菜品展示成本按当前食材价格重算，不信任历史 `Dish.cost` 快照；
- 已完成单据、出库单和库存流水保留历史快照。

## 四、排程与生产

| 表 | 作用 | 关键说明 |
|---|---|---|
| `schedules` | 门店排程主表 | 待生效 / 进行中 / 已完成 |
| `schedule_items` | 排程菜品与份数 | 引用已发布菜品 |
| `cutting_orders` | 门店切配工单 | 记录需求与实际完成量 |
| `purchase_plans` | 排程采购计划 | 当前建议采购量等于毛需求，不扣库存 |
| `production_plans` | 切配计划主表 | JSON 快照 + 来源关系；软删除 |
| `production_plan_schedules` | 计划与来源排程关系 | 唯一约束防止重复汇总 |
| `self_production_orders` | 旧内部生产单 | 页面与写入口已下线，历史只读 |
| `self_production_items` | 旧内部生产明细 | 历史只读 |
| `production_plan_self_orders` | 旧计划来源关系 | 历史只读 |

### 排程状态

- `待生效`：可编辑、可删除、可确认生产；
- `进行中`：可纳入切配计划，满足守卫条件时可作废回待生效；
- `已完成`：关联切配计划完成生产入库后置完成，只读。

### 生产计划

- `cuttingJson`：切配行快照，含需求份数、计划份数、实际份数、确认状态；
- `purchaseJson`：采购汇总快照；
- `sourceScheduleJson`：来源门店排程与菜单快照；
- `remark`：新建与编辑备注；
- 编号规则为 `PPL-年月日-时分`，同分钟追加序号；
- 计划单软删除，历史单据不物理删除。

### 完成生产

完成生产在同一事务内完成：

1. 锁定生产计划；
2. 按行更新确认状态；
3. 实际完成份数大于 0 时净菜入库；
4. 写入双单位库存台账；
5. 更新或创建生产批次余量；
6. 按门店需求占比回写切配工单实际量；
7. 无待确认行时计划单完成；
8. 计划完成时同步关联排程为已完成。

## 五、净菜库存与出库

| 表 | 作用 | 关键说明 |
|---|---|---|
| `prepped_stock` | 净料总库存 | 份 + 克双单位 |
| `prepped_stock_ledger` | 净料库存台账 | 入库、出库、回滚流水 |
| `prepped_stock_batches` | 生产批次余量 | 批次 = 切配计划单 |
| `outbound_orders` | 出库单主表 | 创建即扣库存，作废回滚 |
| `outbound_order_items` | 出库单明细 | 需求、可用、实出与价格快照 |
| `inventory` | 旧原料库存 | 已停用 |
| `inventory_ledger` | 旧库存台账 | 已停用 |

### 库存记账

- 库存主单位是份，克数按当时封装规格同步换算；
- 出库使用条件更新校验总库存；切配单来源同时校验批次余量，防止并发超发；
- 台账记录变动前后结存，不物理删除；
- `sourceType=minor` 仅存在于历史流水，新业务统一为 `net`。

### 出库来源

1. **排程单**：主流程，按排程切配需求回显；可用量与扣减均以净菜总库存为准；
2. **切配单**：次要流程，按收货门店在计划下的排程需求回显；可用量取生产批次余量，扣减批次与总库存；
3. **手工出库**：无来源，用户自选净料与收货门店；可用量与扣减取净菜总库存。

约束：

- 有排程需求的行不允许超需求出库；
- 同一张排程限一张有效出库单；
- 出库不回写排程状态；
- 作废通过 `stock_rollback` 恢复库存；切配单来源同时恢复批次余量。

## 六、采购域

| 表 | 作用 | 状态 |
|---|---|---|
| `purchase_orders` | 实际采购单，一供应商多食材，保存门店名称快照 | 活跃 |
| `purchase_order_items` | 采购明细，保存规格、数量、单价、金额与换算快照 | 活跃 |
| `purchase_order_revisions` | 采购单不可变修订快照 | 活跃 |
| `purchase_receipts` | 旧采购单 | 已废弃，仅历史归档 |
| `purchase_receipt_items` | 旧采购明细 | 已废弃，仅历史归档 |
| `purchase_reimbursements` | 旧报销单 | 已废弃，仅历史归档 |

实际采购单独立于排程生成的 `PurchasePlan`，本期不做计划执行关联。采购单状态为 `正常 / 已作废`，保存后即为正常记录，修改使用乐观锁，作废保留历史。创建、修改、作废在同一事务内写入修订快照。采购规格、采购单位与入库单位由食材档案锁定，服务端通过 `resolvePurchaseSpec()` 统一解析，失败时拒绝保存。采购模块不自动更新食材价格、不联动库存、不做报销结算、不做附件。

## 七、系统域

| 表 | 作用 |
|---|---|
| `users` | 用户、主角色 `role_id`、门店范围模式 `store_scope_mode`、启用状态与会话版本；旧 `role` 字段迁移期保留 |
| `roles` | 数据库驱动角色；`code` 稳定，`is_system` 角色不可删除，管理员角色锁定 |
| `permissions` | 功能权限目录，统一 `module.action` 权限码 |
| `role_permissions` | 角色与功能权限多对多 |
| `user_store_scopes` | 用户与门店数据范围多对多；`all` 模式忽略关联行 |
| `operation_logs` | 关键操作审计日志 |
| `agent_credentials` | 外部 AI Agent 机器令牌（2026-12-14）：只存 SHA-256 哈希 + 展示前缀，绑定用户复用身份注入；启用/撤销/过期三态控制；令牌仅对 `/api/agent/*` 有效；`tenant_key` 为多租户预留 |
| `agent_credential_permissions` | Agent 令牌作用域；实际权限 = 用户角色权限 ∩ 令牌权限 ∩ 用户门店范围 |

## 八、软删除与历史数据

以下业务表使用 `deletedAt` 软删除，查询时必须显式过滤：

- `ingredients`
- `net_ingredients`
- `standard_seasonings`
- `sauce_ingredients`
- `stores`
- `net_packagings`
- `production_plans`
- `purchase_orders`
- `users`

其他模型是否软删除以 Schema 为准。已完成业务单据通过状态与回滚保证追溯，不得物理删除。

## 九、迁移与部署纪律

1. Schema 变更必须通过 `prisma migrate dev` 生成迁移；
2. 禁止对生产使用 `prisma db push`；
3. 提交前执行迁移零差异校验，输出必须为空；
4. 涉及存量数据时先做生产只读盘点，再执行显式映射迁移；
5. 部署前审计迁移、seed 写操作与生产数据；
6. 分类、份量等运营数据只能空表初始化，禁止“缺失即插入”；
7. 迁移一旦应用生产，不做自动反向迁移；回滚优先使用备份或显式数据修正。

---

*当前口径校准日期：2026-12-13。字段级变更以 Schema 迁移与 `memory-bank/progress.md` 为准。*
