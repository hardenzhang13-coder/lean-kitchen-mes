# 数据库层（prisma）

本目录包含 Prisma Schema、迁移历史与种子数据，是系统数据模型的唯一真相源。

## 文件说明

| 文件 | 用途 |
|------|------|
| `schema.prisma` | 全量数据模型定义（字段级唯一真相；数量见 `docs/current-state-v1.md`） |
| `seed.ts` | 初始化种子数据（分类、单位、默认用户等） |
| `migrations/` | Prisma 迁移文件 |
| `scripts/migrate-soy-sauce-to-seasoning.js` | 一次性历史数据迁移脚本 |

## 核心领域模型

### 三层食材体系

```
Ingredient（原料，kind=food）
   │
   ├── 直接采购入库，库存单位通常为斤/件
   ├── yieldRate：出成率建档默认值（%，可空）——转化净料/调料时预填可改（2026-11-26，迁移 20261126022318）
   │
   ├── NetIngredient（净料）
          │
          ├── yieldRate：出成率（如 0.65 表示 100g 原料出 65g 净料）
          ├── packageSpec：封装规格（g），净料必填；单位固定 g
          ├── processingFeePerJin：封装加工费（元/斤），空 = 0
          ├── 价格体系：成本价(元/斤) = 原料每斤单价 ÷ 出成率；出库价 = 成本价 + 加工费；
          │   标准规格价格(元/份) = 出库价 × 封装规格 ÷ 500（纯计算，见 lib/shared/net-price.ts）
          └── Dish（菜品）
                 └── DishNetDetail（主料/辅料/小料，role 区分 main/support/minor；
                     2026-11-28 小料并入净料，dish_minor_details 表已删除，迁移 20261128120000）

Ingredient（原材料层，kind 三分：food=食材 / seasoning=调味品 / spice=香料；调味品与香料不挂食材分类树（l2/l3 强制置 null），原材料只归属一级分类 ingredient_type_l1_id）
   │
   └── SeasoningProduct（调料产物，物理表 standard_seasonings；StandardSeasoning 已改名）
          │
          ├── productTypeId：转化时在来源一级分类下选择的正式二级；productType 仅保留旧名称快照
          ├── 纯转化口径（2026-11-25 收敛）：只能由调味品/香料「转化」生成，无独立新增入口、无外购建档
          ├── sourceIngredientId + yieldRate（出成率 %）：来源必为 kind∈{seasoning,spice} 且已设类型的档案（2026-11-29 放宽，迁移内无 schema 变更）
          ├── packageSpec：封装规格（g）；无份量字段
          ├── 价格体系（纯计算，见 lib/shared/seasoning-spec.ts）：单价 = 来源档案每斤单价 ÷ 出成率；
          │   成本价 = 单价 + 封装加工费；出库价 = 成本价 ÷ (1 − 毛利率/100)；
          │   标准规格价(元/份) = 出库价 × 封装规格 ÷ 500
          └── DishSeasoningDetail（调料）
                 ├── spec_id：指向 SeasoningProduct（新口径行，source_id 置 0 哨兵）；香料产物同表同链路，BOM 选料不按域过滤
                 └── source_id + spec_id 空：存量旧口径行（直引调味品原料），只读保留

SauceIngredient / SauceRecipeDetail / DishSauceDetail（酱料配方机制，业务剥离）：
写 API 冻结、页面下线，模型与历史数据只读保留（先例同 SelfProductionOrder）。
```

### 食材分类字典

| 模型 | 说明 |
|------|------|
| `IngredientCategoryL1` | 一级分类，`description` 可填；`isActive` 停用后业务端树形接口不再返回（无启用二级分类的一级分类也一并隐藏） |
| `IngredientCategoryL2` | 二级分类，编号约定 `L1前缀-后缀`（如 `VEG-LEF`）；`parentCode` 外键关联 L1.code（级联删除）；`isActive` 同 L1 |
| `IngredientCategoryL3` | 三级分类（2026-11-28，迁移 20261128140000），编号约定 `L2前缀-后缀`；`parentCode` 外键关联 L2.code（级联删除）；**可选层不做强限制** |

- 三张分类表均带 `domain` 列（`food` / `seasoning`，2026-11-28）：分类体系当前只有食材域在用；L2/L3 创建强制继承父级 domain。
- ✅ **SEA 前缀跨域撞语义（已解决）**：调味品曾建的 SEA 分类树已删除；2026-11-30 起调味品/香料使用独立两级分类表，不占用食材分类 code 命名空间。
- ✅ **seed 的食材分类基线已收敛（2026-12-01 落地）**：`prisma/seed.ts` 的菜品类别 / 食材一二级分类三段改为**「仅空表初始化」**（表非空则一行不写），`scripts/dictionary-baseline.sql` 与其导出器同步移除分类段。此前 `createMany skipDuplicates` + `INSERT IGNORE` 的「缺失就插入」语义会在业务删除分类后**每次部署把已删分类原样建回**——这是「分类删了又冒出来」的根因，现已根治。注：seed 的初始分类仍是老口径（VEG 蔬菜 / MEA 畜肉 / BEA 豆制品…），仅用于**全新空库**初始化；生产实际分类以运营维护为准。
- 业务表中的 `l2Code` / `l3Code` 均为**字符串引用（非外键）**：删除/改编号分类前必须经 `lib/server/category-references.ts` 引用检查（L2/L1 删除会汇总其下三级子级引用），被引用时禁止并引导停用。
- 归属校验唯一真源 `lib/server/category-validate.ts` 的 `validateCategoryAssignment(l2Code, l3Code, domain)`：三级非空必须有二级、分类存在且 domain 匹配、三级须为所选二级子级。原料路由仅对 `kind=food` 调校验；`kind !== "food"` 的 l2/l3 服务端强制置 null（2026-11-29）。
- 设置页查全量传 `?includeInactive=1`，业务端默认只返回启用中的分类；分类树按 `?domain=` 过滤（默认 food）。

### 调味品/香料两级分类

| 模型 | 说明 |
|------|------|
| `IngredientTypeL1` | 一级业务大类；`code` 自动生成 `SEA-01` / `SPI-01`，`(domain,name)` 唯一 |
| `IngredientTypeL2` | 二级分类；`code` 自动生成 `父级-NNN`，`(parentId,name)` 唯一；转化产物的实际归属 |
| `LegacyIngredientTypeDict` | 旧单层表，仅保留一个发布周期用于回滚，新代码不读写 |

- 每个一级自动生成系统「未细分」二级，`isSystem=true`，只承载迁移存量，业务不可主动选择。
- 一级停用同事务停用全部二级；重新启用不会恢复二级状态。
- 写校验真源 `lib/server/ingredient-type-utils.ts` 的 `resolveAssignableType`：必须同域、一级与二级均启用且非系统分类。
- 管理入口：设置 › 原料分类；API `/api/ingredient-types`（树查询/一级二级 CRUD）与 `/reorder`。
- 产物转化校验：来源档案必须有启用一级；产物必须在其中选择启用正式二级。来源已有产物时禁止直接更换一级分类。

### 包装字典

| 模型 | 说明 |
|------|------|
| `NetPackaging` | 净菜包装字典（`name` + `size` 唯一）；`sortOrder` 展示顺序（2026-11-24，迁移 20261124120000），设置页可上下移，列表按 `(sort_order, id)` 排序；软删除，被净料引用时禁止改名称/尺寸 |

### 份量档案

| 模型 | 说明 |
|------|------|
| `PortionProfile` | 份量档案（设置模块「份量」，迁移 20261123083624）。每行 = 一个具体份量选项；`portion` 标签全表唯一；`scenario` 同场景允许多行；`multiplier` 为正整数倍率（份量 = 单人份 × 倍率）；`isBase` = 单人份基本单元锁定，API 拒绝编辑/停用/删除（zod 不接受 isBase 字段）；无业务表引用，物理删除 |

- **打通状态（2026-11-24，迁移 20261124100000）**：`Dish` / `NetIngredient` 的 `portion` 字段统一落本表标签（存量「小碗菜」已迁为「单人份」）；`SeasoningProduct` 自 2026-11-25 起无份量字段。写校验 `lib/server/portion-profile-utils.ts`，客户端选项 `lib/client/use-portion-profiles.ts`；转化倍率 = 目标 multiplier ÷ 源 multiplier
- **菜品库表头分组（2026-11-24）**：菜品库份量分组 Tab 按本表 `scenario` 动态生成（`app/dishes/page.tsx` + `GET /api/dishes?portionGroup=<scenario>`，服务端按场景档案行做 IN 过滤）；原硬编码 single/community/canteen 三档已下线

### 建档时间（createdAt）

- `Ingredient`（原料 + 调料）、`NetIngredient`（净料，2026-11-28 起小料并入）、`SauceIngredient`（酱料）三张表都有 `createdAt`，默认 `now()`。
- 展示口径：只在**详情页顶部（关闭按钮下方）**显示「建档 YYYY-MM-DD HH:mm」，**列表页不展示**。
- 枚举新加同口径列时：先加可空列 → 存量回填为初始建库日 → 再改为 `NOT NULL DEFAULT CURRENT_TIMESTAMP`，避免存量行拿到假的建档时间。

### 菜品域

| 模型 | 说明 |
|------|------|
| `DishCategory` | 菜品分类，编码唯一；`sortOrder` 展示顺序（设置页可上下移，列表按 `(sort_order, id)` 排序）；`isActive` 停用后业务端不再可选（设置页用 `?includeInactive=1` 查全量） |
| `Dish` | 菜品主表，含 `status`（draft / published / inactive）、`categoryId`（可空，未分类编号用 `DSH-GEN-*`）、自动计算的 `cost`；`portion` 默认「单人份」（2026-11-24 起，迁移 20261124100000） |
| `DishNetDetail` | 主料/辅料/小料明细，`role` 区分 main/support/minor（2026-11-28 起小料并入，原 `DishMinorDetail` 表已删除）；`amountG` 是冗余缓存，必须等于 `NetIngredient.packageSpec` |
| `DishSeasoningDetail` | 调料明细，`type` 为 seasoning；`spec_id` 关联 `SeasoningProduct`（新口径行，`source_id` 置 0 哨兵）；`source_id` 直引 `Ingredient`（kind=seasoning）为存量旧口径行，只读保留 |
| `DishSauceDetail` | 酱料明细，关联 `SauceIngredient`；酱料机制业务剥离，存量行只读 |
| `DishProcess` | 加工工序，按 `stage` + `stepNo` 排序 |

### 排程域

| 模型 | 说明 |
|------|------|
| `Schedule` | 生产排程主表，`status`：待生效 / 进行中 / 已完成；**切配计划单完成生产入库即置已完成**（2026-12-01 口径，不再等出库批次清零） |
| `ScheduleItem` | 排程菜品及份数 |
| `CuttingOrder` | 切配工单，由 `buildCuttingOrders()` 自动生成 |
| `PurchasePlan` | 采购计划，由 `buildPurchasePlans()` 自动生成 |
| `Store` | 门店（排程组织单位），`scenario` 场景打通份量档案 `portion_profiles.scenario`（2026-11-24，新建必填、服务端查表校验）；`isSystem` 系统店不可删/停用；被排程引用禁删 |

### 生产计划域

| 模型 | 说明 |
|------|------|
| `ProductionPlan` | 生产计划单，`cuttingJson` / `purchaseJson` / `sourceScheduleJson` 为生成时快照（v2 含 `selfProduction[]`），`remark` 为新建/编辑备注（可空），软删除 |
| `ProductionPlanSchedule` | 计划 ↔ 来源门店排程 |
| `SelfProductionOrder` | 内部生产单（**2026-11 页面已下线，停止新写入**，模型与历史数据保留只读），`status`：待生效 / 进行中 / 已完成；不做软删除 |
| `SelfProductionItem` | 明细：`sourceType`（net；minor 为历史值——原由二级分类 MIN 派生，小料并入净料后不再产生新值）、`sourceId` 弱引用 `net_ingredients.id`、`portions` |
| `ProductionPlanSelfOrder` | 计划 ↔ 来源内部生产单（历史关联，停止新写入） |

### 采购域

| 模型 | 说明 |
|------|------|
| `Supplier` | 供应商 |
| `PurchaseOrder` | 实际采购单，一供应商多食材；保存 `storeName` 快照；`status`：正常 / 已作废；`version` 乐观锁；软删除 |
| `PurchaseOrderItem` | 采购明细，保存食材快照、经营类别、采购规格、数量、单价、金额与换算快照 |
| `PurchaseOrderRevision` | 采购单修订快照，记录 CREATE / UPDATE / VOID、版本、操作人和原因 |
| `PurchaseReceipt` | 旧采购单，已废弃，仅历史归档 |
| `PurchaseReceiptItem` | 旧采购明细，已废弃，仅历史归档 |
| `PurchaseReimbursement` | 旧报销单，已废弃，仅历史归档 |

### 库存域

| 模型 | 说明 |
|------|------|
| `PreppedStock` | 净菜当前库存（份 + g 双单位），唯一键 `(sourceType, sourceId)` |
| `PreppedStockLedger` | 净菜库存流水，不可删除，记录 `changeType`（stock_in / stock_out / stock_rollback） |
| `PreppedStockBatch` | 生产批次库存：批次 = 切配计划单（PPL），按净菜行追踪生产量与批次余量；总库存仍以 `PreppedStock` 为准 |
| `OutboundOrder` | 净菜出库单：`outbound_at` 是业务出库时间。**三种来源（2026-12-01 口径）**：①**排程单（主流程）**——行按该排程切配工单需求回显（需求份数 = requiredQty ÷ 封装规格），可用量取净菜总库存，若该排程关联未删除的切配单则压到该批次余量；②**切配单（生产批次，次要）**——行按该收货门店在计划下关联排程的需求回显，门店无关联排程时回退整批余量；③**无来源手工出库**——行由用户自选净料，可用量为总库存、需求为 0。**有排程需求的行不允许超需求出库**（服务端 `prepareOutboundLineData` 校验）；批次可拆多店多单，出库同步扣批次余量与总库存；**出库不回写排程状态**（排程完成只由切配入库驱动） |
| `OutboundOrderItem` | 出库单明细快照（含出库价与金额） |
| `Inventory` | 旧原料库存，已停用 |
| `InventoryLedger` | 旧库存流水，已停用 |

### 系统域

| 模型 | 说明 |
|------|------|
| `User` | 用户，自研 JWT 认证；`roleId` 主角色、`storeScopeMode` 门店范围，旧 `role` 迁移期保留 |
| `Role` | 数据库驱动角色；系统预置角色不可删除，`admin` 角色权限锁定 |
| `Permission` | 功能权限目录，`code` 唯一 |
| `RolePermission` | 角色与权限多对多 |
| `UserStoreScope` | 用户门店数据范围 |
| `OperationLog` | 操作日志，由 `logOperation()` 写入 |
| `Unit` | 计量单位字典；重量类带 `gramsPerUnit`（1 单位合多少克），驱动全系统斤/克换算；`isActive` 停用后业务端下拉不再出现（设置页用 `?includeInactive=1` 查全量） |
| `AgentCredential` | 外部 AI Agent 机器令牌（2026-12-14，迁移 20261214103000）；只存 SHA-256 哈希（`tokenHash` 唯一）+ 展示前缀；绑定 `userId` 复用身份注入管道；`isActive`/`revokedAt`/`expiresAt` 三态控制；`lastUsedAt` 节流回写（每分钟至多 1 次）；`tenantKey` 为 SaaS 多租户预留；令牌仅对 `/api/agent/*` 有效（proxy.ts 机器令牌通道） |
| `AgentCredentialPermission` | Agent 令牌作用域；与绑定用户角色权限取交集，空作用域拒绝所有调用 |

## 软删除约定

以下模型使用 `deletedAt` 字段实现软删除，查询业务数据时需显式过滤 `deletedAt: null`：

- `Ingredient`
- `NetIngredient`
- `SeasoningProduct`（物理表 `standard_seasonings`）

其他模型（如 `Dish`、`PurchaseReceipt`）目前使用状态字段控制生命周期，未实现软删除。

## 关键索引

- `NetIngredient.sourceIngredientId` — 原料→净料关联
- `NetIngredient.deletedAt` / `NetIngredient.l2Code` — 列表过滤常用
- 各明细表均建立外键关系，并配置 `onDelete: Cascade`

## 编码生成规则

菜品编码由 API 层在事务中生成，格式为：

```
DSH-{categoryCode}-{0001}
```

按前缀取当前最大序号 +1，失败时带重试机制（Serializable 隔离级别）。

## 常用命令

```bash
# 生成本地迁移文件（禁止对生产使用 db push）
npx prisma migrate dev

# 应用已有迁移（生产部署使用）
npx prisma migrate deploy

# 重新生成 Prisma Client
npm run db:generate

# 运行种子脚本
npx prisma db seed

# 提交前零差异校验：输出必须为空迁移
npx prisma migrate diff --from-migrations prisma/migrations --to-schema prisma/schema.prisma --script
```

## 变更注意事项

1. Schema 变更必须使用 `prisma migrate dev` 生成迁移文件，禁止对生产使用 `db push`。
2. 新增实体时同步更新 `lib/schemas/` 下的 zod schema 与对应 API 路由。
3. 涉及库存、采购单、排程的字段变更，必须同步检查 `schedule-utils.ts`、`lib/spec-parser.ts`、采购单 API 中的事务逻辑。
4.  Decimal 字段在 TypeScript 中返回为 `Decimal` 对象，计算前通常需要 `Number()` 转换。
5. **改完 schema 必须手动执行 `npm run db:generate` 并重启 dev server**：`dev` / `build` 不再自动前置 Prisma Client 生成，运行中的进程不会自动换掉 Client。
