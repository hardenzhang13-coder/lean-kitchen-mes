# 精益厨房 V3 — 数据库设计

> 数据是所有业务功能的基础。每个字段都有它存在的理由。

---

## 总表清单（25张）

| 分组 | 表名 | 说明 | 状态 |
|------|------|------|------|
| **基础字典** | `dish_categories` | 菜品类别 | ✅ |
| | `portion_profiles` | 份量档案 | ✅ 2026-11（迁移 20261123083624） |
| | `ingredient_categories_l1` | 食材一级分类 | ✅ |
| | `ingredient_categories_l2` | 食材二级分类 | ✅ |
| | `ingredient_categories_l3` | 食材三级分类（2026-11-28，可选层） | ✅ |
| | `ingredient_type_l1s` / `ingredient_type_l2s` | 调味品/香料一级、二级分类（2026-11-30） | ✅ |
| | `units` | 单位字典 | ✅ |
| | `suppliers` | 供应商 | ✅ |
| | `stores` | 门店 | ✅ |
| | `net_packagings` | 净菜包装字典 | ✅ |
| **食材库** | `ingredients` | 原料表 | ✅ |
| | `net_ingredients` | 净料表 | ✅ |
| | ~~`minor_ingredients`~~ | 小料表（已废弃；2026-11-28 小料并入净料，MIN 分类删除） | ❌ |
| | `seasoning_ingredients` | 调料表 | ✅ |
| | `sauce_ingredients` | 酱料表 | ✅ |
| **菜品档案** | `dishes` | 菜品主表 | ✅ |
| | `dish_net_details` | 菜品净料明细（主料+辅料+小料，role=main/support/minor） | ✅ |
| | `dish_seasoning_details` | 菜品小料调料明细 | ✅ |
| | `dish_sauce_details` | 菜品酱料明细 | ✅ |
| | `dish_processes` | 加工流程 | ✅ |
| **排程** | `schedules` | 排程主表 | ✅ |
| | `schedule_items` | 排程明细 | ✅ |
| | `purchase_plans` | 采购计划表 | ✅ |
| | `cutting_orders` | 切配工单 | ✅ |
| **采购库存** | `purchase_receipts` | 采购入库单主表 | ✅ |
| | `purchase_receipt_items` | 采购入库单明细 | ✅ |
| | ~~`inventory`~~ | 旧原料库存表 | ⚠️ 已停用，**代码引用已全部移除，待删表**（2026-11-15） |
| | ~~`inventory_ledger`~~ | 旧原料库存台账 | ⚠️ 已停用，**代码引用已全部移除，待删表**（2026-11-15） |
| | `prepped_stock` | 净菜库存表（份+g 双单位） | ✅ v002 |
| | `prepped_stock_ledger` | 净菜库存台账（双单位流水） | ✅ v002 |
| | `prepped_stock_batches` | 生产批次库存（批次 = PPL，按净菜行追踪余量） | ✅ 2026-11 |
| `outbound_orders` | 净菜出库单主表（`outbound_at` 业务出库时间；支持生产批次或门店排程来源，必选收货门店） | ✅ v002 |
| | `outbound_order_items` | 净菜出库单明细 | ✅ v002 |
| **生产计划（切配计划单）** | `production_plans` | 切配计划单（汇总快照；一级菜单「切配」） | ✅ |
| | `production_plan_schedules` | 计划 ↔ 来源门店排程 | ✅ |
| | `self_production_orders` | 内部生产单主表 | ✅ 2026-11 |
| | `self_production_items` | 内部生产单明细 | ✅ 2026-11 |
| | `production_plan_self_orders` | 计划 ↔ 来源内部生产单 | ✅ 2026-11 |

---

## 一、基础字典

### 1.1 `dish_categories` — 菜品类别

| 字段 | 类型 | 说明 |
|------|------|------|
| id | serial PK | 自增序号 |
| code | varchar(20) UNIQUE | 编号，如 PORK、BEEF |
| name | varchar(50) | 名称，如 猪肉类、牛肉类 |
| description | text | 说明 |
| sort_order | int | 展示顺序（2026-11-24，迁移 20261106090000），设置页可上下移；列表按 `(sort_order, id)` 排序 |

数据：19条（PORK/BEEF/MUTTON/CHICKEN/DUCK/EGG/PERCH/GRASS/CRUCIAN/WUCHANG/BLACK/HAIRTAIL/YELLOW/SHRIMP/SPECIAL/TOFU/MUSHROOM/VEGETABLE/SOUP）

---

### 1.2 `ingredient_categories_l1` — 食材一级分类

| 字段 | 类型 | 说明 |
|------|------|------|
| id | serial PK | |
| code | varchar(20) UNIQUE | 如 VEG、MEA |
| name | varchar(50) | 如 蔬菜、畜肉 |
| domain | varchar(10) | 分类域（2026-11-28，迁移 20261128140000）：food=食材 / seasoning=调味品；两域共用三表，code 命名空间共享 |

数据：8条（VEG蔬菜 / MEA畜肉 / POU禽蛋 / AQU水产 / DRY干货 / BEA豆制品 / PRC加工制品 / GRA米面粮油）。调味品域 SEA 树已删除；调味品/香料自 2026-11-30 起走独立两级分类表。

---

### 1.3 `ingredient_categories_l2` — 食材二级分类

| 字段 | 类型 | 说明 |
|------|------|------|
| id | serial PK | |
| code | varchar(20) UNIQUE | 如 VEG-LEF |
| name | varchar(50) | 如 叶菜 |
| parent_code | varchar(20) | 关联 l1.code |
| domain | varchar(10) | 同 L1；创建强制继承父级 domain |
| description | text | 说明 |

数据：40条，逐条导入现有 JSON。调味品域 SEA-SPC / SEA-SAU / SEA-OIL 已删除（2026-11-29）。

- **调味品/香料分类 = 独立两级分类树（2026-11-30）**：旧单层 `ingredient_type_dicts` 只保留一个发布周期用于回滚；新表 `ingredient_type_l1s` / `ingredient_type_l2s` 承载一级、二级。现有五类迁为一级，每个一级自动带系统「未细分」二级。
- **调味品/香料独立体系（2026-11-25 起，香料 2026-11-29 新增）**：均不挂食材分类体系，`ingredients.kind` 是边界唯一真源；原材料档案只归属一级分类 `ingredients.ingredient_type_l1_id`，二级分类仅在转化产物时选择并写入 `standard_seasonings.product_type_id`。旧 `seasoning_type` / `product_type` 只保留名称快照用于回滚兼容。

---

### 1.3.1 `ingredient_categories_l3` — 食材三级分类（2026-11-28，迁移 20261128140000）

| 字段 | 类型 | 说明 |
|------|------|------|
| id | serial PK | |
| code | varchar(20) UNIQUE | 如 VEG-LEF-SHQ |
| name | varchar(50) | 如 上海青 |
| parent_code | varchar(20) | 关联 l2.code（级联删除） |
| domain | varchar(10) | 同 L1；创建强制继承父级 domain |
| description | text | 说明 |
| is_active / sort_order | | 同 L1/L2 |

- **可选层不做强限制**：食材建档一二级必填、三级可选；净料转化可改三级；调味品/香料不挂分类树（服务端强制 l2/l3 置 null）
- 业务表 `l3_code` 为字符串弱引用（非外键）；删除/改编号前经 `lib/server/category-references.ts` 引用检查（L2/L1 删除汇总其下三级子级引用）
- 归属校验唯一真源 `lib/server/category-validate.ts` 的 `validateCategoryAssignment(l2Code, l3Code, domain)`

---

### 1.3.2 调味品/香料两级分类（2026-11-30，迁移 20261130150000）

本体系从旧单层 `ingredient_type_dicts` 演进而来；旧表保留一个发布周期，不再作为权威来源。

#### `ingredient_type_l1s` — 一级分类（原材料档案归属）

| 字段 | 类型 | 说明 |
|------|------|------|
| id | serial PK | |
| code | varchar(30) UNIQUE | 自动编号：调味品 `SEA-01` / 香料 `SPI-01` |
| domain | varchar(10) | 字典域：seasoning=调味品分类 / spice=香料分类（与 `ingredients.kind` 同名） |
| name | varchar(50) | 一级业务大类；`(domain,name)` 唯一 |
| description | text 可空 | 说明 |
| is_active | boolean | 停用后新单据不可选（建档/转化拦截），存量档案与产物保留 |
| sort_order | int | 展示顺序 |

#### `ingredient_type_l2s` — 二级分类（仅转化产物选择）

| 字段 | 类型 | 说明 |
|------|------|------|
| id | serial PK | 转化产物引用的稳定 ID |
| code | varchar(40) UNIQUE | 自动编号：父级编号 + 三位序号，如 `SEA-01-001` |
| parent_id | int | 关联一级分类，FK 级联删除 |
| name | varchar(50) | 二级分类名；`(parent_id,name)` 唯一 |
| description | text 可空 | 说明 |
| is_active | boolean | 一级停用时同事务级联停用 |
| is_system | boolean | 每级自动生成的「未细分」，只承载迁移存量 |
| sort_order | int | 同父级排序；系统「未细分」固定最后 |

- 原料档案只使用 `ingredients.ingredient_type_l1_id`；转化产物使用 `standard_seasonings.product_type_id`，且二级必须属于来源档案的一级。
- 一级编号由服务端按域顺序自动生成，二级编号按父级自动递增；设置页只读展示，不接受手工填写。
- 新建及再次保存调味品/香料原材料时只需选择一级；转化调料时必须选择该一级下的正式二级，系统「未细分」不可主动选择。
- 一级删除仅在整棵分类树无原料/产物引用时允许；二级被引用时禁止删除，可停用。
- seed 仅当一级分类表为空时初始化五个一级 + 系统二级，不预置任何业务二级。
- 管理入口：设置 › 原料分类 三页签；客户端 `lib/client/use-ingredient-types.ts` 不做跨页面 TTL 缓存。
- 食材分类编号保留手工语义编码；新建时留空可由服务端自动生成 `CAT-xxxx`，二三级按父级前缀自动递增。

---

### 1.4 `units` — 单位字典

| 字段 | 类型 | 说明 |
|------|------|------|
| id | serial PK | |
| name | varchar(20) UNIQUE | 如 斤、克、个、包、瓶 |
| category | varchar(20) | 分类：weight / volume / count |

数据示例：

| name | category |
|------|----------|
| 斤 | weight |
| 公斤 | weight |
| 克 | weight |
| 升 | volume |
| 毫升 | volume |
| 个 | count |
| 包 | count |
| 瓶 | count |
| 袋 | count |
| 箱 | count |
| 件 | count |
| 条 | count |
| 根 | count |
| 只 | count |
| 把 | count |

---

### 1.5 `suppliers` — 供应商

| 字段 | 类型 | 说明 |
|------|------|------|
| id | serial PK | |
| name | varchar(100) | 供应商名称 |
| contact | varchar(50) | 联系人 |
| phone | varchar(20) | 联系电话 |
| remark | text | 备注 |

---

### 1.6 `stores` — 门店

排程的组织单位：每份排程归属一个门店。编号从 ST-0001 起。

| 字段 | 类型 | 说明 |
|------|------|------|
| id | serial PK | |
| code | varchar(20) UNIQUE | 编号 ST-0001 |
| name | varchar(50) UNIQUE | 门店名称 |
| manager | varchar(50) | 负责人 |
| phone | varchar(20) | 联系电话 |
| address | varchar(200) | 地址 |
| scenario | varchar(191) NULL | 门店场景（2026-11-24 起）：打通份量档案 `portion_profiles.scenario`，取值必须命中档案场景（含停用行）；新建必填，存量可空 |
| is_system | bool | 系统内置门店（不可删除/停用） |
| is_active | bool | 启用状态，停用后不出现在排程下拉 |
| created_at / updated_at / deleted_at | timestamp | 软删除 |

---

### 1.7 `net_packagings` — 净菜包装字典

净料/小料录入、编辑、转化时使用的包装选项。同一包装名称可配置多个尺寸。

| 字段 | 类型 | 说明 |
|------|------|------|
| id | serial PK | |
| name | varchar(50) | 包装名称，如 密封袋 |
| size | varchar(100) | 包装尺寸，如 50cm×40cm |
| is_active | bool | 启用状态，停用后新增净料不可选 |
| sort_order | int | 展示顺序（2026-11-24，迁移 20261124120000），设置页可上下移；存量默认 0，列表按 `(sort_order, id)` 排序 |
| created_at / updated_at / deleted_at | timestamp | 软删除 |

唯一约束：`(name, size)`。被净料/小料引用时不可删除或修改名称/尺寸，只能停用。

---

### 1.8 `portion_profiles` — 份量档案（2026-11，迁移 20261123083624；2026-11-24 起为全系统份量唯一真源）

设置模块「份量」主数据。每行 = 一个具体份量选项；业务语义 **份量 = 单人份 × 倍率**。

| 字段 | 类型 | 说明 |
|------|------|------|
| id | serial PK | |
| portion | varchar(191) | 份量标签，**全表唯一**（如 单人份、社区·2份、小碗菜·10份） |
| scenario | varchar(191) | 场景（单人份/社区/团餐食堂），同一场景允许多行（不同倍率） |
| multiplier | int | 倍率，正整数 |
| is_base | bool | 单人份基本单元锁定（seed 置 true）；API 拒绝编辑/停用/删除 |
| is_active | bool | 启用状态 |
| sort_order | int | 展示顺序，单人份固定 0 |

- 唯一约束：`portion`；索引：`(scenario, sort_order)`
- 种子（仅缺失时创建，不覆盖运营修改）：单人份/单人份/×1（锁定）、社区·2份/社区/×2、小碗菜·10份/团餐食堂/×10
- **打通状态（2026-11-24，迁移 20261124100000）**：`dishes` / `net_ingredients` / `standard_seasonings` 的 `portion` 字段统一落本表标签；写校验走 `lib/server/portion-profile-utils.ts`；客户端选项走 `lib/client/use-portion-profiles.ts`；转化倍率 = 目标 multiplier ÷ 源 multiplier（旧 bowlEquivalent 口径作废，存量已迁移：基本单元「小碗菜」→「单人份」）
- **菜品库表头分组（2026-11-24）**：菜品库份量分组 Tab 按 `scenario` 动态生成（`app/dishes/page.tsx` 用 `usePortionProfiles` 去重场景 + `GET /api/dishes?portionGroup=<scenario>`，服务端按该场景启用中的档案行取 portion 集合做 IN 过滤，无档案行返回空集）；原硬编码 single/community/canteen 三档及 `portion-scale.ts` 的 DISH_PORTION_GROUPS 系列常量已删除
- 无业务表外键引用（业务表为字符串标签弱引用），删除为物理删除（单人份行除外，服务端拒绝）

---

## 二、食材库

### 2.1 `ingredients` — 原料表

食材采购入库、库存管理的基本单位。编号从 ING-0001 起。

| 字段 | 类型 | 说明 |
|------|------|------|
| id | serial PK | |
| code | varchar(20) UNIQUE | 编号 ING-0001 |
| name | varchar(100) | 名称，如 带皮五花肉 |
| alias | varchar(100) | 常用别名 |
| kind | varchar(20) | 大类边界：food=食材（挂食材域分类）/ seasoning=调味品 / spice=香料；后两者为独立体系，不挂食材分类树，原材料只走 ingredient_type_l1_id；**边界唯一真源** |
| ingredient_type_l1_id | int 可空 | 调味品/香料原材料归属的一级分类 ID（`ingredient_type_l1s`）；kind=seasoning/spice 新建和再次保存必填 |
| seasoning_type | varchar(20) 可空 | 旧二级名称快照，仅保留一个发布周期用于回滚；新代码不以其为权威 |
| l2_code | varchar(20) 可空 | 所属二级分类，关联 l2.code；仅 kind=food 使用（必填，domain=food），kind≠food 服务端强制置 null（2026-11-29） |
| l3_code | varchar(20) 可空 | 所属三级分类，关联 l3.code（2026-11-28，迁移 20261128140000）；可选层不做强限制，须为 l2_code 子级 |
| 计量单位 | varchar(20) | 库存管理的基准单位，如 斤、瓶、个 |
| 计价单位 | varchar(20) | 采购算钱用的单位，如 斤、件、板 |
| 采购规格 | varchar(100) | 市场包装形式，如 散称、1.9L*6、30个/板 |
| 季节限定 | varchar(10) | 默认"四季"，选项：春、夏、秋、冬、四季 |
| 储存方式 | varchar(10) | 冷藏、常温、冷冻 |
| yield_rate | decimal(5,2) 可空 | 出成率（%）建档默认值（2026-11-26，迁移 20261126022318）：转化净料/调料时预填可改；空 = 未设置，不影响存量价格体系 |
| created_at | datetime | 建档时间，默认当前时间（2026-11-15 新增，迁移 20261115213000）；存量原料/调料回填为初始建库日 2026-10-26 |

> 原料表同时承载调味品与香料（`kind` 判定；香料 2026-11-29 新增，编号前缀 SPI）。建档时间只在详情页顶部展示，不进列表。

---

### 2.2 `net_ingredients` — 净料表

原料经初加工后的规格化半成品。编号从 PRD-0001 起。

| 字段 | 类型 | 说明 |
|------|------|------|
| id | serial PK | |
| code | varchar(20) UNIQUE | 编号 PRD-0001 |
| name | varchar(100) | 名称，如 去皮五花肉片 |
| source_ingredient_id | int | 关联原料 ID（由哪种原料加工而来） |
| spec | varchar(100) | 规格描述，如 0.2cm厚片 |
| yield_rate | decimal(5,2) | 出成率（%），如 85.00 |
| unit_price | decimal(10,2) | 净料单价（元/斤）= 原料每斤单价 ÷ 出成率 |
| processing_fee_per_jin | decimal(10,2) | 封装加工费（元/斤），空 = 0 |
| gross_margin_rate | decimal(5,2) | 毛利率（%），空 = 0；真毛利率口径（2026-11-04 新增，迁移 20261104151627） |
| package_spec | decimal(10,2) 可空 | 封装规格（g），标准封装单位克数；支持小数克数（如 1.5g，2026-12-10 迁移 20261210130000，INT → DECIMAL(10,2)） |
| package_material | varchar(100) | 包装名称快照，如 密封袋 |
| package_size | varchar(100) | 包装尺寸快照，如 50cm×40cm |
| portion | varchar(50) | 份量（小碗菜 / 社区口径），与菜品份量共用同一套枚举；新建必填、存量留空（2026-11-15 新增，迁移 20261115100000） |
| unit | varchar(20) | 计量单位，统一 g |
| l2_code | varchar(20) | 所属二级分类，关联 l2.code |
| l3_code | varchar(20) 可空 | 所属三级分类，关联 l3.code（2026-11-28，迁移 20261128140000）；转化时默认继承来源食材，可改可空 |
| storage | varchar(10) | 储存方式：冷藏、常温、冷冻 |

**价格体系**（计算字段不落库，唯一真源 lib/shared/net-price.ts，2026-11-04 会议定稿）：

```
成本价（元/斤）     = 净料单价 + 封装加工费
出库价（元/斤）     = 成本价 ÷ (1 - 毛利率/100)      ← 菜品 BOM 成本口径
标准规格价格（元/份）= 出库价 × 封装规格(g) ÷ 500
```

毛利率逐条维护，留空 = 0（历史数据无感知）；出库价/标准规格价由 API 序列化实时计算。
原料、调味品原料不参与本价格体系；**调料产物（SeasoningProduct）2026-11-25 起并入同构价格体系**（唯一真源 `lib/shared/seasoning-spec.ts`：单价 = 来源调味品每斤单价 ÷ 出成率；成本价 = 单价 + 加工费 → 出库价 → 标准规格价）；酱料 2026-11-05 起已并入统一价格体系（成本价 → 毛利 → 出库价，元/斤）。

---

### 2.3 `minor_ingredients` — 小料表

> **已废弃（2026-11-03）**：小料不再独立建表，统一存储于 `net_ingredients`。
> **2026-11-28 起小料实体彻底移除**：MIN 一级分类删除，`dish_minor_details` 表随迁移 `20261128120000_merge_minor_into_net` DROP，
> 菜品 BOM 小料行并入 `dish_net_details`（`role='minor'`，仅作角色标签）；库存/切配的 minor sourceType 归一为 net。
> 以下字段说明仅作历史存档。

用量极小、起增香/去腥/提味作用的食材。备货制管理。编号从 SML-0001 起。

| 字段 | 类型 | 说明 |
|------|------|------|
| id | serial PK | |
| code | varchar(20) UNIQUE | 编号 SML-0001 |
| name | varchar(100) | 名称，如 蒜末、姜片 |
| 规格形态描述 | varchar(100) | 如 切末、切片、整粒 |
| 小料单价 | decimal(10,2) | 旧口径 元/10g，已废弃 |
| 计量单位 | varchar(20) | 旧口径默认 10g，新数据统一 g |
| 产地/品牌 | varchar(100) | |
| 储存方式 | varchar(10) | 冷藏、常温、冷冻 |

---

### 2.4 `seasoning_ingredients` — 调料表

> **历史存档（表已不存在于当前 schema）**：该表从未进入本仓库 Prisma 迁移历史，以下为早期设计存档。当前调味品的承载方式见 §2.1（`ingredients.kind="seasoning"`）与 §2.5（调料产物）。

| 字段 | 类型 | 说明 | 示例 |
|------|------|------|------|
| id | serial PK | | |
| code | varchar(20) UNIQUE | 编号 | SEA-0001 |
| **name** | varchar(100) | **调料品类名称** | 生抽 |
| **brand** | varchar(100) | **品牌完整商品名** | 海天金标生抽 |
| 产品规格 | varchar(100) | | 1.9L*6 |
| 产品单位 | varchar(20) | 瓶装、袋装、桶装 | 瓶装 |
| 零售参照价 | decimal(10,2) | | 20.00 |
| 采购单价 | decimal(10,2) | | 100.00 |
| 采购单位 | varchar(20) | 件、箱、袋 | 件 |
| 储存方式 | varchar(10) | 冷藏、常温、冷冻 | 常温 |
| created_at | timestamp | 创建时间 | 2026-06-19 10:00:00 |
| updated_at | timestamp | 更新时间 | 2026-06-19 10:00:00 |

> **默认排序**：所有食材清单（原料/净料/小料/调料/酱料）按 `created_at` 倒序排列（最新创建在前端）。API 层或前端实现：`ORDER BY created_at DESC`。

---

### 2.5 `standard_seasonings` — 调料产物表（Prisma 模型 `SeasoningProduct`；2026-11-25 升级，迁移 20261125110000 + 20261125173000）

> **2026-11-25 调味品模块整体升级**：`StandardSeasoning` 改名 `SeasoningProduct`（物理表名不动，存量 `dish_seasoning_details.spec_id` 外键零触碰）；**菜品 BOM 选产物、按克计价**（行成本 = 产物出库价 × g ÷ 500）。
> 同日复核后收敛为**纯转化口径**（迁移 `20261125173000_seasoning_type_on_ingredient`）：分类回到调味品档案，产物只能由「转化」生成、分类继承来源；`source_mode` 与全部外购字段、份量字段一并移除。
> 三种产物（单品调料 / 复合调料 / 成品酱料）**同构**——只是叫法，无配方；酱料配方机制（SauceIngredient 自制 + SauceRecipeDetail）业务剥离，模型与历史数据只读保留。
> **2026-11-29 香料产物并入**：转化来源放宽至 `kind∈{seasoning,spice}`，香料产物与调味品产物**同表同链路**；2026-11-30 起转化时在来源一级下选择产物二级。

调味品/香料（`ingredients.kind∈{seasoning,spice}`，建档时只选一级分类）经「转化」（选择该一级下的二级分类 + 出成率 + 封装规格）形成的标准化规格产物。来源已有产物时不得直接更换一级分类。新编号从 SP-0001 起（存量 SEA-SP-xxxx 编号保留）。

| 字段 | 类型 | 说明 |
|------|------|------|
| id | int PK | |
| code | varchar(191) UNIQUE | 编号 SP-0001（存量 SEA-SP-xxxx 为历史编号） |
| name | varchar(191) | **产物名称**：默认沿用来源调味品名，可改 |
| product_type_id | int 可空 | 转化时选择的产物二级分类 ID；必须属于来源档案一级 |
| product_type | varchar(20) | 旧二级名称快照，仅保留一个发布周期用于回滚 |
| source_ingredient_id | int FK→ingredients.id 可空 | **来源档案**（kind=seasoning/spice，业务必填） |
| yield_rate | decimal(5,2) 可空 | 出成率 %：转化单价 = 来源每斤单价 ÷ (出成率/100) |
| package_spec | decimal(10,2) | **封装规格（g）**：统一以 g 计；新建默认 500g；支持小数克数（如 1.5g 单品调料，2026-12-10 迁移 20261210120000，INT → DECIMAL(10,2)） |
| unit_price | decimal(10,2) | 单价（元/斤）= 来源每斤单价 ÷ (出成率/100)；**服务端派生，忽略客户端传入** |
| processing_fee_per_jin | decimal(10,2) | 封装加工费（元/斤），空 = 0 |
| gross_margin_rate | decimal(5,2) | 毛利率 %，空 = 0；出库价 = 成本价 ÷ (1 - 毛利率/100) |
| storage | varchar(191) | 默认「常温」 |
| created_at / updated_at / deleted_at | datetime | 软删除 |

**派生字段（不落库，唯一真源 `lib/shared/seasoning-spec.ts` 的 `deriveSeasoningProductPrices()`）**：成本价（元/斤）= 单价 + 封装加工费；出库价（元/斤）= 成本价 ÷ (1 − 毛利率/100)；标准规格价（元/份）= 出库价 × 封装规格(g) ÷ 500。

**口径边界**：

- 菜品 BOM 调料行选产物（`spec_id` 指向本表），**按克计价**（行成本 = 产物出库价 × g ÷ 500）；存量 `source_id` 直引调味品的旧口径行只读保留（新行 `source_id` 写 0 哨兵）。
- `l2_code` 已随 2026-11-25 迁移移除（调味品独立体系，不挂食材分类）。
- 产物**无份量字段**（2026-11-25 复核移除）：产物按克进 BOM，份量只属于净料/小料/菜品口径。
- 采购毛需求（`lib/server/schedule-utils.ts` 的 `buildPurchasePlans()`）：产物按出成率折算（g ÷ yieldRate × 100）并入来源调味品行（`sourceType:"seasoning"`）。
- 产物**不进净菜库存**（无 PreppedStock 联动）。

---

### 2.6 `sauce_ingredients` — 酱料表（2026-11-05 BOM 化重构，迁移 20261105092428）

复合调味半成品，决定菜品味型方向。**抽象模型：酱料 = 特殊菜品 BOM**（自制酱料由配方明细自动核算成本）。编号从 SAU-0001 起。

| 字段 | 类型 | 说明 |
|------|------|------|
| id | serial PK | |
| code | varchar(20) UNIQUE | 编号 SAU-0001 |
| name | varchar(100) | 酱料名称（如 宫保汁） |
| type | varchar(10) | 自制 / 外购 |
| brand | varchar(100) 可空 | 外购品牌 |
| purchase_spec | varchar(200) 可空 | 外购采购规格（如 1.9L*6瓶、2斤/瓶） |
| purchase_unit | varchar(20) 可空 | 外购采购单位（瓶/袋/桶/斤） |
| latest_ref_price | decimal(10,2) 可空 | 零售参考价（元/采购单位） |
| price_per_jin | decimal(10,4) 可空 | 每斤单价（元/斤）：服务端按规格自动换算，可手填；外购成本价口径 |
| gross_margin_rate | decimal(5,2) 可空 | 毛利率（%），空 = 0，真毛利率口径 |
| processing_fee_per_jin | decimal(10,2) 可空 | 加工费（元/斤），自制酱料加工环节每斤成本，计入成本价；迁移 20261105150052 |
| package_spec | decimal(10,2) 可空 | 封装规格（g）：标准规格价 = 出库价 × 封装规格 ÷ 500；支持小数克数（2026-12-10 迁移 20261210130000）；迁移 20261105 add_package_spec_to_sauce |
| storage | varchar(10) | 储存方式，默认常温 |
| remark | text 可空 | 备注（延伸用途，如「还可烹制虾仁、鱼类」） |
| deleted_at | datetime 可空 | 软删除 |

**价格体系**（与净料同链，唯一真源 lib/shared/sauce-price.ts + lib/server/sauce-utils.ts）：

```
成本价（元/斤）：自制 = 配方总成本 ÷ 投入总克重 × 500 + 加工费（与净料「单价+加工费」同语义）
             外购 = 每斤单价（采购规格自动换算，同调料逻辑）
出库价（元/斤）= 成本价 ÷ (1 - 毛利率/100)      ← 菜品 BOM 成本口径
标准规格价（元/份）= 出库价 × 封装规格(g) ÷ 500（封装规格留空 = 不启用）
```

配方行成本（元）= 行单价（元/斤）× 用量g ÷ 500；净料/小料行单价 = 出库价，调料行单价 = 每斤单价。
酱料不嵌套（配方不可引用其他酱料）；菜品 BOM 酱料成本 = 出库价 × g ÷ 500（已废弃元/kg 旧口径）。

### 2.7 `sauce_recipe_details` — 酱料配方明细（新表）

自制酱料的成本来源，镜像菜品 BOM 行。

| 字段 | 类型 | 说明 |
|------|------|------|
| id | serial PK | |
| sauce_id | int | 关联酱料表（级联删除） |
| line_type | varchar(20) | net（净料/小料→net_ingredients）/ seasoning（调料→ingredients 中 SEA 子树） |
| ref_id | int | 引用食材 ID |
| amount_g | decimal(10,2) | 用量（g） |
| cost | decimal(10,2) 可空 | 行成本（元），保存时按当时价格体系计算 |

UNIQUE(sauce_id, line_type, ref_id)

---

## 三、菜品档案

### 3.1 `dishes` — 菜品主表

| 字段 | 类型 | 说明 |
|------|------|------|
| id | serial PK | |
| code | varchar(20) UNIQUE | 编号 DSH-PORK-0001 |
| name | varchar(100) | 菜品名称 |
| intro | text | 菜品介绍（参照来源或做法说明） |
| category_id | int 可空 | 关联 dish_categories.id；未分类菜品编号使用 DSH-GEN-xxxx（2026-11-18 改为可空） |
| cuisine | varchar(20) | 菜系做法，可空 |
| technique | varchar(20) | 加工工艺，可空 |
| taste | varchar(20) | 口味，可空 |
| portion | varchar(20) | 规格份量，默认「小碗菜」（菜品；2026-11-22 迁移 20261122123000）；枚举见 `lib/shared/portion-scale.ts` |
| season | varchar(10) | 适用季节：四季/春/夏/秋/冬 |
| meat_type | varchar(10) | 荤素类型：荤菜/素菜/小荤菜 |
| cost | decimal(10,2) | 菜品成本快照；列表/详情/工作台按当前食材价实时重算 |
| price | decimal(10,2) | 售价（元/份） |
| status | varchar(20) | draft / published / inactive，默认 draft |
| operator | varchar(50) | 操作人 |
| created_at | timestamp | |
| updated_at | timestamp | |

**编号格式：** DSH-类别编号-流水号，如 DSH-PORK-0001

**状态机：** 草稿（可编辑/可删除）→ 已发布（锁定，可进新排程）→ 已停用（锁定，不进新排程，历史排程与生产计划保留）；状态流转见 `lib/shared/dish-status.ts`。

**发布必填：** 名称、荤素类型、售价（元/份）、主料 ≥1；类别/菜系/做法/口味可留空。

---

### 3.2 `dish_net_details` — 菜品净料明细（主料+辅料）

引用净料表。一道菜有多条记录。

| 字段 | 类型 | 说明 |
|------|------|------|
| id | serial PK | |
| dish_id | int | 关联菜品 |
| role | varchar(10) | main（主料）/ support（辅料） |
| net_ing_id | int | 关联净料表 |
| amount_g | decimal(10,2) | 用量（g）：冗余缓存，必须等于净料档案的 `package_spec`，由服务端写入 |
| spec | varchar(100) | 规格文本，保存时由当前 `package_spec` 生成 |
| cost | decimal(10,2) | 该食材在这道菜中的成本 |

---

### 3.3 `dish_seasoning_details` — 菜品小料调料明细

引用小料表和调料表。一道菜有多条记录。

| 字段 | 类型 | 说明 |
|------|------|------|
| id | serial PK | |
| dish_id | int | 关联菜品 |
| type | varchar(10) | minor（小料，仅存量）/ seasoning（调料） |
| source_id | int | 关联来源（`ingredients.id`，kind=seasoning）：**存量旧口径行**直引调味品；**新口径行写 0 哨兵**（列 NOT NULL 保留） |
| spec_id | int? | 调料产物（`standard_seasonings.id` → Prisma `SeasoningProduct`）：**2026-11-25 起为新口径行唯一引用**；空 = 存量旧口径行 |
| amount_g | decimal(10,2) | **克需求（g）**：用户在菜品 BOM 里手填，服务端不覆盖 |
| brand | varchar(100) | 品牌（从表带出，可调整） |
| cost | decimal(10,2) | 行成本：产物行 = 产物出库价 × 克需求 ÷ 500；旧口径行 = 调味品每斤单价 × 克需求 ÷ 500 |

> **调料双口径（2026-11-25）**：BOM 调料行选**调料产物**（`spec_id`，按克计价，行成本 = 产物出库价 × 克需求 ÷ 500，两者同传时以 `spec_id` 为准）；
> 存量 `source_id` 直引调味品的旧口径行只读保留（成本 = 每斤单价 × 克需求 ÷ 500）。采购毛需求：产物按出成率折算并入来源调味品行。调料无份量口径。

---

### 3.4 `dish_sauce_details` — 菜品酱料明细

引用酱料表。一道菜有多条记录。

| 字段 | 类型 | 说明 |
|------|------|------|
| id | serial PK | |
| dish_id | int | 关联菜品 |
| sauce_id | int | 关联酱料表 |
| amount_g | decimal(10,2) | 用量，单位g |
| brand | varchar(100) | 品牌（从酱料表带出，可调整） |
| cost | decimal(10,2) | 该食材在这道菜中的成本 |

---

### 3.5 `dish_processes` — 加工流程

一道菜的完整工序链。四阶段：初加工 / 预处理 / 上灶加工 / 出锅成品。

| 字段 | 类型 | 说明 |
|------|------|------|
| id | serial PK | |
| dish_id | int | 关联菜品 |
| stage | varchar(20) | 所属阶段 |
| step_no | int | 步骤序号，排序用 |
| object | varchar(100) | 操作对象 |
| action | varchar(50) | 动作 |
| description | text | 加工过程描述 |
| tool | varchar(100) | 工具 |
| standard | text | 完成标准 |

---

## 四、排程

### 4.1 `schedules` — 排程主表

| 字段 | 类型 | 说明 |
|------|------|------|
| id | serial PK | |
| title | varchar(200) | 排程标题 |
| schedule_date | date | 排程日期 |
| store_id | int FK | 关联门店（stores.id），原 scope 自由文本字段已废弃 |
| status | varchar(20) | 待生效 / 进行中 / 已完成；生产完成保持进行中，成功出库后已完成；作废最后一张有效出库单回置进行中。待生效可作废回退（已有切配完成记录或已纳入未删除切配计划单时拦截） |
| operator | varchar(50) | 操作人 |
| created_at | timestamp | |
| updated_at | timestamp | |

### 4.2 `schedule_items` — 排程明细

一个排程包含多道菜。

| 字段 | 类型 | 说明 |
|------|------|------|
| id | serial PK | |
| schedule_id | int | 关联排程主表 |
| dish_id | int | 关联菜品 |
| quantity | int | 份数 |

### 4.3 `purchase_plans` — 采购计划表

排程分解后自动生成。告诉采购员"建议买什么"。

| 字段 | 类型 | 说明 |
|------|------|------|
| id | serial PK | |
| schedule_id | int | 关联排程主表 |
| ingredient_id | int | 关联原料 |
| gross_need | decimal(10,2) | 毛需求量，排程算出来的总需求 |
| stock_deducted | decimal(10,2) | 已扣库存，分解时该原料的当前库存 |
| suggested_purchase | decimal(10,2) | 建议采购量 = 毛需求量 - 已扣库存 |
| unit | varchar(20) | 单位 |
| status | varchar(20) | pending / purchased / cancelled |
| created_at | timestamp | |
| updated_at | timestamp | |

### 4.4 `cutting_orders` — 切配工单

排程分解后自动生成。告知切配师傅"今天要切什么"。

| 字段 | 类型 | 说明 |
|------|------|------|
| id | serial PK | |
| schedule_id | int | 关联排程主表 |
| net_ing_id | int | 关联净料 |
| spec | varchar(100) | 切配规格 |
| required_qty | decimal(10,2) | 需要量 |
| unit | varchar(20) | 单位 |
| status | varchar(20) | pending / completed / cancelled |

---

## 五、采购库存

### 5.1 `purchase_orders` — 实际采购单主表

一张供应商单据对应一张采购单，单据下可录入多个食材。保存后即为正常记录，支持修改留痕与作废，不物理删除。

| 字段 | 说明 |
|------|------|
| code | 系统单号，全表唯一 |
| purchase_date | 采购日期 |
| store_id / store_name | 门店关联与名称快照 |
| supplier_id / supplier_name | 供应商关联与名称快照 |
| document_no | 供应商送货单号 |
| purchaser_name / payer_name | 实际采购人与付款人 |
| status | 正常 / 已作废 |
| total_amount / item_count | 金额合计与明细数 |
| version | 乐观锁版本 |
| voided_reason / voided_at | 作废原因与时间 |
| created_by_id / updated_by_id / voided_by_id | 操作人追溯 |
| deleted_at | 软删除时间 |

### 5.2 `purchase_order_items` — 实际采购明细

| 字段 | 说明 |
|------|------|
| order_id | 关联采购单 |
| ingredient_id / ingredient_name | 原料关联与名称快照 |
| ingredient_kind / ingredient_category | 原料域与类别快照 |
| expense_category | 经营类别 |
| spec | 采购规格 |
| qty / purchase_unit | 采购数量与采购单位 |
| unit_price / amount | 单价与金额 |
| stock_unit / stock_qty | 入库单位与换算数量 |
| grams_per_stock_unit / total_grams | 克数换算快照 |
| conversion_note | 换算说明 |

### 5.2.1 `purchase_order_revisions` — 采购修订快照

创建、修改、作废时在同一事务内写入不可变快照，记录版本、动作、操作人、原因与当时单据内容。

旧 `purchase_receipts`、`purchase_receipt_items`、`purchase_reimbursements` 仅保留历史归档，不再参与新采购模块。

### 5.3 `inventory` — 库存表

一种原料一条记录，只存当前库存量。

| 字段 | 类型 | 说明 |
|------|------|------|
| id | serial PK | |
| ingredient_id | int | 关联原料，UNIQUE |
| current_qty | decimal(10,2) | 当前库存量 |
| unit | varchar(20) | 计量单位 |
| updated_at | timestamp | |

### 5.4 `inventory_ledger` — 库存台账

每一笔进出的流水记录。

| 字段 | 类型 | 说明 |
|------|------|------|
| id | serial PK | |
| ingredient_id | int | 关联原料 |
| change_time | timestamp | 变动时间 |
| change_type | varchar(10) | 类型：入库 / 出库 |
| change_qty | decimal(10,2) | 数量 |
| unit | varchar(20) | 计量单位 |
| balance | decimal(10,2) | 结存，变动后剩余 |
| source | varchar(100) | 来源，如"采购入库/20260605-001" |
| operator | varchar(50) | 操作人 |
| created_at | timestamp | |

---

## 数据体系关系图

```
基础字典 ──┬── 菜品类别 ───→ 菜品主表
           ├── 食材一级分类 ─→ 食材二级分类 ─→ 原料表/净料表
           ├── 单位字典
           └── 供应商 ───→ 采购入库单

食材库 ──┬── 原料表 ───→ 采购计划/采购入库/库存
         ├── 净料表 ───→ 菜品净料明细/切配工单
         ├── 小料表 ───→ 菜品小料调料明细
         ├── 调料表 ───→ 菜品小料调料明细
         └── 酱料表 ───→ 菜品酱料明细

菜品档案 ──┬── 菜品主表 ───→ 排程明细
           ├── 菜品净料明细
           ├── 菜品小料调料明细
           ├── 菜品酱料明细
           └── 加工流程

排程 ──┬── 排程主表 ─→ 排程明细
       ├── 采购计划 ─→ 采购入库（实际执行）
       └── 切配工单 ─→ 完成自动出库

采购库存 ──┬── 采购入库单 ─→ 库存增加
           ├── 切配工单完成 ─→ 库存减少
           ├── 库存表（当前量）
           └── 库存台账（流水）
```

---

## 附录：数据迁移规范

### 原料 → 调料迁移

当原料表中存在调味品（如生抽、老抽、料酒、醋等）时，应迁移至调料表。

**字段映射**（原料表 `ingredients` → 调料表 `seasoning_ingredients`）：

| 原料字段 | 调料字段 | 映射规则 |
|----------|----------|----------|
| `name` | `name` | 调料品类名称（如 生抽） |
| `alias` | `brand` | 品牌完整商品名（如 海天金标生抽） |
| `l2_code` | `l2_code` | 二级分类，检查是否为调味品分类（如 SEA-SEA） |
| `purchase_unit` | `purchase_unit` | 采购单位（件、箱、瓶） |
| `purchase_spec` | `product_spec` | 产品规格（如 1.9L*6） |
| `latest_ref_price` | `retail_ref_price` | 零售参照价 |
| `stock_unit` | `product_unit` | 产品单位（瓶装、袋装、桶装） |
| `storage` | `storage` | 储存方式（常温、冷藏、冷冻） |

**迁移步骤**：
1. 确认原料表记录（如 id=83, name="生抽"）
2. 在调料表创建新记录（编号按 SEA-XXXX 序列生成）
3. 检查 `l2_code` 是否为正确调味品分类
4. 迁移库存记录：`inventory` 表中 `sourceType` 从 `ingredient` 改为 `seasoning`，`sourceId` 更新为新调料 ID
5. 迁移库存台账：`inventory_ledger` 中 `source` 字段更新来源标识
6. 软删除原料表记录（设置 `deleted_at`）

**迁移脚本示例（Prisma）**：
```typescript
// 1. 创建调料记录
const seasoning = await prisma.seasoningIngredient.create({
  data: {
    code: `SEA-${String(nextId).padStart(4, '0')}`,
    name: ingredient.name,
    brand: ingredient.alias || ingredient.name,
    l2Code: ingredient.l2Code, // 检查是否为调味品分类
    productSpec: ingredient.purchaseSpec,
    productUnit: ingredient.stockUnit,
    purchaseUnit: ingredient.purchaseUnit,
    retailRefPrice: ingredient.latestRefPrice,
    storage: ingredient.storage,
  }
});

// 2. 迁移库存记录
await prisma.inventory.updateMany({
  where: { sourceType: 'ingredient', sourceId: ingredient.id },
  data: { sourceType: 'seasoning', sourceId: seasoning.id }
});

// 3. 软删除原料记录
await prisma.ingredient.update({
  where: { id: ingredient.id },
  data: { deletedAt: new Date() }
});
```

> 注意：迁移前需确认该原料无未完成的采购单、排程引用。如有，需先处理相关业务数据。

---

## 生产计划与内部生产（2026-11）

切配中心作为系统内置的单一生产主体：除汇总门店排程外，也可按日期内部生产净料/小料。

| 表 | 说明 |
|---|---|
| `production_plans` | 生产计划单；`cutting_json` / `purchase_json` / `source_schedule_json` 为生成时快照；软删除 `deleted_at` |
| `production_plan_schedules` | 计划 ↔ 来源门店排程（`plan_id + schedule_id` 唯一） |
| `self_production_orders` | 内部生产单：`code`（`SPO-日期-序号`）、`produce_date`、`status`（待生效 / 进行中 / 已完成）、`operator`、`remark`；不做软删除，待生效物理删除 |
| `self_production_items` | 明细：`source_type`（net / minor，服务端按二级分类 `MIN` 派生）、`source_id`（弱引用 `net_ingredients.id`，不建外键）、`portions`（Decimal(12,2)）；`(order_id, source_id)` 唯一 |
| `production_plan_self_orders` | 计划 ↔ 来源内部生产单（`plan_id + self_order_id` 唯一） |

- 来源快照 `source_schedule_json` 升级为 v2：`{ version: 2, stores[], selfProduction[] }`；v1 只读兼容。
- `PreppedStock` 仍为全局单仓，不按生产主体隔离；完成生产入库时 `store_id` 为空。
- 完成生产时门店 `cutting_orders.actual_qty` 的分摊分母只取门店工单合计，内部生产量不稀释各店实际量。

*增补：2026-11-22 内部生产单页面下线 + 生产计划两步向导*：
- `SelfProductionOrder` / `SelfProductionItem` / `ProductionPlanSelfOrder` **停止新写入**：页面删除，API 仅保留 GET 只读（历史计划单「内部生产」页签快照展示依赖）；来源出库入口同步关闭（`createOutboundSchema` 拒绝 `selfOrderId`）。
- `production_plans.remark` 新增（可空，`20261122160514_production_plan_remark`）。
- 新建/编辑生产计划单改弹窗两视图（视图一选排程 + 备注必填，视图二确认切配量：需求份数只读、计划切配份数可编辑、库存仅参考）：行级份数调整与手工追加净菜落 `cutting_json` 行（`origin: "schedule" | "manual"`、`originalPortions` 基线份数）；规格变更重算经 `planAdjustmentsFromCuttingJson()` 还原用户调整。
- 编号规则改为 `PPL-年月日-时分`（创建时刻，如 `PPL-20261126-1230`，同分钟第 N 张追加 `-N` 后缀），编号即卡片简称、编辑不变更；历史 `PPL-日期-序号` 编号保留不动。`schedule_ids` 可为空 = 纯手工切配计划（schema 要求 adjustments 至少一行份数 > 0）。

*增补：2026-11-23 进行中单据「作废」回退待生效*：
- 排程单 / 切配计划单在「进行中」均可作废回退「待生效」恢复编辑（`PUT /api/schedules/[id]/void`、`PUT /api/production-plans/[id]/void`），入口在预览弹窗与详情页。
- 守卫：排程单已纳入未删除切配计划单、或已有非 pending 切配工单 → 409 拦截；切配计划单 `cutting_json` 已有完成/未完成行（净菜已入库） → 409 拦截。全部待确认才可作废。作废仅改状态，不清历史行。

---

*版本：v1.3 | 2026.06.19 | 增加：调料表默认排序（created_at DESC）、数据迁移规范（原料→调料迁移）、字段映射说明、迁移脚本示例*
*增补：2026-11-17 内部生产单与生产计划来源（v2 快照）*
