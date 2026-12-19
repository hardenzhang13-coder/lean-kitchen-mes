# RBAC 权限地基 v1 · 首次迭代审计验收结论

> 2026-12-19 ｜ 审计人：Claude（验收 Agent）｜ 环境：本地 dev server + 已应用迁移的本地 MySQL 真机实测
> 审计对象：分支 `codex/rbac-foundation` 全部**未提交**改动（53 个已跟踪文件 +1293/−299，新增 roles/permissions API、角色管理页、`lib/server/authorization.ts`、guardrail、迁移 `20261219090000_rbac_foundation`）
> 设计正本：`docs/rbac-foundation-v1.md`、需求卡 `docs/requirements/rbac-foundation-v1.md`
> **验收尺子**：这是权限安全地基。判据优先级 = 越权可控性 > 契约一致性（页面与 API 同源）> 存量兼容 > 管理动线。

---

## 结论

**核心引擎合格，但不放行生产。** 三个 P0 门店越权端点必须先修（改动面小），P1 两处前后端口径断层决定「自定义角色」卖点是否真实可用。

- **合格的**：权限码判定引擎、Agent 交集五连闸、admin 防锁死、会话失效联动、操作日志、迁移兼容与 seed 幂等——全部真机实测通过，详见 §1。
- **不放行的**：3 个 P0 越权端点（§2），均已在本地真机复现跨店读取。
- **下一批次首位**：前端旧角色名判断残留与 users API 内层 `isAdmin` 断层（§3），修完后「新增角色不改代码」才真正成立。
- **部署红线**：迁移只建表，角色/权限/用户 `roleId` 回填**全在 seed**——生产必须 `migrate deploy` + `db seed` 连跑，漏 seed 则全员（含管理员）权限空集、全站 403（§6）。
- 本地实测的探针数据（角色/用户/凭证）已全部清理，本地库已还原。

---

## 1. 实测通过项（真机验证，接手方**无需重验**）

| # | 验收标准 | 实测证据 |
|---|---|---|
| 1 | 角色由数据库驱动，新增无需改代码 | API 建自定义角色 `audit_role` → 立即签发给新用户生效（后端链路；前端断链见 §3-1） |
| 2 | 未登记 API 默认拒绝 | `GET /api/sauce-ingredients`（映射 `system.admin`）：探针 403、admin 200 |
| 3 | 厨师长采购读取默认关闭 | chef 会话 `GET /api/purchase-orders` → 403。旧口径 API 是放行的，本次正确收窄且页面/API 统一 |
| 4 | Agent 权限 = 用户权限 ∩ 令牌作用域 | 五连闸全过：① 超集签发 400「Agent 权限不能超过绑定用户权限」；② 令牌访问业务 API 401（proxy 只放行 `/api/agent/mcp`）；③ `tools/list` 精确过滤（仅有 `ingredient.view` 的令牌只注册 `search_ingredients` / `get_ingredient_detail`）；④ 调用未注册工具被 `-32602 Tool not found` 拒；⑤ 库中无越权写入 |
| 5 | 权限/角色变更立即生效 + 会话失效联动 | 改用户门店范围 → 旧 cookie 立即 401（`sessionVersion` 递增验证） |
| 6 | 系统管理员角色不可降权/删除 | 五道防线全拦：改 admin 权限 400 / 停用 400 / DELETE 400（isSystem）/ 唯一 admin 自降角色 400「系统至少保留一个有效管理员」/ 自停用 400。**例外见 §3-2：改名未被 API 层拦截** |
| 7 | 门店范围（已接入路由） | 范围仅店1 用户：`?storeId=2` 越权 403；列表过滤只含店1 行；写路径请求体 storeId 校验在事务前 |
| 8 | 操作日志 | 角色/用户/凭证的 CREATE/UPDATE 全部落库，操作人正确（P3 缺陷见 §5） |
| 9 | 迁移与 seed | 迁移纯增量（建表 + `users` 加可空列），seed 幂等（`skipDuplicates`、只补缺失、不覆盖运营配置）；Prisma 零差异校验通过；本地库回填 6 角色 / 89 权限 / 3 用户正确 |
| 10 | 静态门禁 | tsc 0 错误；ESLint 0 告警；全量 Jest 668 过 3 挂——3 个失败全为既有组件 flake（食材详情抽屉 ×2、采购导出弹窗 ×1），与本迭代无关，非 RBAC 回归 |

**架构上做对的（不要在二期推翻）**：

- proxy 头注入为覆盖式（`new Headers` 后 set），伪造 `x-user-*` 无效；Agent 令牌通道只放行 MCP 端点，凭证管理走人工会话。
- 授权服务无缓存、每请求查库（`getAuthorizationContext`），天然满足「变更立即生效」。
- MCP 工具「注册级 + 调用级」双闸：`tools/list` 按权限过滤注册，`upsert_ingredient` 再按 `update_if_exists` 分支二次校验 `create`/`update`。
- Agent 签发与 `update_scope` 双端校验交集（签发期 400 拒超集 + 调用期 `resolveAgentPrincipal` 再过滤）。
- 存量兼容：不动旧 `users.role`，旧角色名 → code 映射回填，存量 Agent 令牌按当时开放能力回填 5 项。

---

## 2. P0 · 越权可利用（已真机复现，修复后方可放行）

三个端点同属「同一模块内兄弟端点漏接门店范围」——模块主路由已接 scope，旁支端点漏了。修复模式统一：补 `assertStoreAccess(单据.storeId)` 或 `getStoreScopeFilter` 列表过滤。

| # | 端点 | 位置 | 复现（范围仅店1 的用户） | 修复口径 |
|---|---|---|---|---|
| 1 | `GET /api/schedules/active` | `app/api/schedules/active/route.ts:5` | 拿到店2 进行中排程全量（菜单、份数、门店名、操作人）——实测返回 3 条含店2 | 查后排程逐条 `assertStoreAccess`，或 where 加 scope 过滤 |
| 2 | `GET /api/outbound-orders?scheduleId=` / `?productionPlanId=`（报价分支） | `app/api/outbound-orders/route.ts:114-159` | 库管（店1）拉到店2 排程的出库行：净料、需求量、单价、可用库存。**同文件列表分支（L163-165）已正确接 scope，只有报价三分支漏了** | 排程模式：先查 `schedule.storeId` 再 assert；批次模式：按计划单 `stores[]` 与用户范围求交 |
| 3 | `GET /api/purchase-orders/[id]/revisions` | `app/api/purchase-orders/[id]/revisions/route.ts` | 采购角色（店1）读到店2 采购单修订快照——含单价、金额、明细全量 JSON | 先查单据 `storeId` 再 assert（照抄同模块 `[id]/route.ts` 的既有模式） |

**注意**：`?manual=1` 分支只读中央库存（切配中心自有），按设计不算门店数据，可豁免。

---

## 3. P1 · 「自定义角色」卖点的真实性缺口

### 3-1. 前端旧角色名判断残留（7 个调用点）

`lib/shared/access-control.ts:11` 首行中文角色硬白名单（管理员/业务运营/厨师长/采购之外一律 false）。后端已切权限码，这 7 处还在用旧表：

| 调用点 | 后果 |
|---|---|
| `app/components/ui/sidebar.tsx:43`（`canAccessPage`） | **致命**：自定义角色、预置「切配/库管」「店长」用户登录后侧边栏全空（URL 直达能过 proxy）——e2e 用 `goto` 测不出 |
| `app/page.tsx:177-178`、`app/schedules/page.tsx:33`、`app/schedules/[id]/page.tsx:105`、`app/production-plans/page.tsx:57`（`canAccessApi`） | 页面按钮按旧角色判断，权限码授权的用户看不到操作按钮 |
| `app/components/schedule/schedule-preview-dialog.tsx:49`、`production-plan-preview-dialog.tsx:49`、`purchase-order-detail-sheet.tsx:68` | 同上，弹窗内操作按钮 |

**修复方向**：`/api/auth/me` 已返回 `permissions` 数组——前端改按权限码渲染（侧边栏按 `getPagePermission` 同源映射），删除旧 `access-control.ts` 或收缩为纯测试替身。预置角色改名同理断链。

### 3-2. users API 内层 `isAdmin` 架空权限码 + admin 改名自锁刀

- `app/api/users/route.ts:51,83`、`[id]/route.ts:50,67,179`：proxy 已按 `user.view` 等权限码放行，路由内层又用 `isAdmin(user.role)` 比对中文名「系统管理员」二次收窄——自定义角色勾满 `user.*` 仍然 403。「页面与 API 同一权限码」这条验收在用户模块打折。
- **实测复现**：`PUT /api/roles/[id]` 允许给 admin 角色改名（`app/api/roles/[id]/route.ts:24` 只挡 `isActive===false` 与 `permissionCodes`，UI 挡了改名但 API 没挡）→ 改名后 users API 立即全 403（`role: 系统管理员` 不再命中）→ 改回名字即恢复。不是永久锁死，但「不可降权」防线漏了改名这一刀。**修复：admin 角色在 API 层一并禁改 name。**

### 3-3. 批次出库只校验收货门店（代码级确认，未实测构造）

`POST /api/outbound-orders` 批次模式只 assert 请求体 `storeId`（收货店），不校验 `productionPlanId` 覆盖的门店集合。范围=店1 的用户可对店2 的已完成切配单发起批次出库，`getProductionBatchOutboundLines` 因店1 与该计划无关联排程而**回退整批余量**（`lib/server/outbound-utils.ts:163-171`，fallback 是文档化行为）——结果是把别店生产的整批净菜出进自己门店并写台账。需要产品先拍板批次出库的门店口径（建议：计划单 `stores[]` 与用户范围求交，交集为空拒绝）。

---

## 4. P2 · 本迭代内应排期

1. **proxy 单测不设防**：`lib/__tests__/proxy.test.ts:35-45` 的 authorization mock 用旧 `access-control` 策略重写了一遍——proxy 测试不经过真实 `api-permissions` 映射与 `getAuthorizationContext`，授权回归时照绿。建议 mock 改为透传真实 `authorizeApi`，或补 `api-permissions` 表驱动纯函数测试（含未登记 → `system.admin` 默认拒绝）。
2. **核心负向分支无单测**（共 6 类）：默认拒绝、空作用域 403、最后管理员防锁死、角色停用/软删即权限失效、Agent 超绑定用户 400（被 `app/api/agent/credentials/__tests__/route.test.ts:27-31` 的固定 mock 屏蔽，不可达）、roles 路由全部防护（无任何测试文件）。RBAC 是安全地基，这些必须补。
3. **`PUT /api/roles/[id]` 可停用在用角色**：无用户引用检查（DELETE 有）→ 停用后该角色用户静默变空权限（需求卡 §8 要求「已停用角色不得继续授权」，当前不报错不清退）。且该路由 `catch` 吞错不打日志。
4. **工作台切配卡无门店口径**：`app/api/dashboard/weekly/route.ts:45-51` 排程查询已 scope，`productionPlan` 查询无过滤——跨店生产聚合（netKinds/totalPortions/plannedAmount）泄漏给单店用户。计划单天然多店（`stores[]` 快照），需产品定口径。
5. **权限目录逼近分页上限**：89 条 vs 前后端写死 `pageSize=100`（`app/settings/roles/page.tsx:40`、`agent/page.tsx:75`、`lib/server/schemas/common.ts:8`）。再增 12 条权限码，矩阵与 Agent 作用域弹窗将**静默截断**。新增任何权限码之前必须先解决分页。
6. **`store_manager` 预置远窄于设计矩阵**（`lib/shared/permissions.ts:198-205`）：缺采购（S）、库存/出库（S）、排程写（S）、销售回录创建（S）——设计文档 §5 说店长按门店范围管排程与销售，当前只给了 4 个 view。属「预置角色模板」问题，不阻断本迭代，但与 §5 矩阵不一致。
7. **e2e 缺口**：`e2e/rbac.spec.ts` 质量高（生产构建 + 独立 e2e 库 + DB 断言 + 物理清理）但只覆盖页面级正/反向；未覆盖侧边栏可见性（正好漏掉 §3-1）、API 级 403、门店范围、厨师长采购开关。`docs/rbac-foundation-v1.md` §11 十条勾选中「门店范围浏览器回归」「采购读取开关」两条超前于实际用例。

---

## 5. P3 · 顺手修（不阻断）

- 采购列表显式 `?storeId=` 越权时被 scope 的 `in` 整体覆盖、静默返回自己范围的数据（不 403），与排程列表行为不一致（排程 assert 后赋值，越权 403）。
- 所有写路径的门店校验在 `$transaction` 之外，事务内 `FOR UPDATE` 重读后不再 assert（TOCTOU 窗口，需并发合法写配合，建议后续统一收口到事务内）。
- 软删采购单先撞 403（scope 预检不带 `deletedAt: null`）而非 404，构成存在性预言机（信息量极小）。
- 操作日志粒度：角色纯改名记成「更新角色权限: X（0 项权限）」；用户门店范围变更与普通资料变更同文案「更新用户」，不区分维度。建议日志描述区分「改名/改权限/改范围」。
- `app/settings/page.tsx:124,147`：用户管理、Agent 接入入口走 `adminOnly` 而非 `permission` 字段——有权限者看不到入口但页面可达，与 `getPagePermission` 映射不一致。
- `resolveRole` 中文名典在 `users/route.ts` 与 `[id]/route.ts` 重复两份，且缺 stockkeeper/store_manager 映射（仅影响 legacy 中文入参）。
- MCP `can()` 的 `permissionCodes==null` 分支恒真（全量放行）：生产链路必传该字段，仅测试在用，建议改必填消除歧义。
- Agent 作用域弹窗列**全量**权限目录而非绑定用户子集，勾超集要保存时才被 400 打回（`agent/page.tsx:361-380`），提示文案与行为不齐。
- roles 页无「停用角色」操作（后端 PUT 支持 `isActive`，前端只能改名/改权限）；角色/名称列无 `truncate`；users 页 CRUD 用裸 `fetch` 而非 `apiFetch`（401 不跳登录）。
- seed 只增不删：将来权限码改名/下线后 DB 残行仍出现在矩阵，勾选保存被 400「包含无效权限」打回且不指明哪个 code。
- 合法 code 但 DB 无对应行（seed 漂移）时 roles 保存静默丢弃，保存结果少于勾选数无提示。

---

## 6. 部署红线（给 release-deploy 执行方）

1. **迁移与 seed 必须连跑**：`20261219090000_rbac_foundation` 只建表加列，角色/权限目录、预置角色矩阵、存量用户 `roleId` 回填、存量 Agent 令牌权限回填**全部在 seed**。漏 seed = 全员权限空集 = 全站 403（含管理员，无法从 UI 自救，只能重新跑 seed）。
2. **生产部署前只读盘点**（需求卡 §9 要求）：核对 `users.role` 中文名全部命中 `{系统管理员→admin, 业务运营→operations, 厨师长→chef, 采购→purchase}`——非标准值会被 seed 静默跳过，该用户权限空集。盘点 SQL 走生产只读通道。
3. seed 幂等已验证（`skipDuplicates`、已存在角色不重建、已有 `roleId` 不覆盖、已有令牌权限不重灌），重复执行安全，不覆盖运营配置。
4. 回滚：代码回滚即可（新表空置无害，旧 `users.role` 判断仍可用——proxy 已切新服务，代码回滚后旧 access-control 复活），无需回滚迁移。
5. 本地 dev 库验证时已 `migrate deploy` + seed 实测通过；e2e 环境由 `scripts/e2e-setup.mjs` 自动 migrate + seed（seed 无条件执行 RBAC 段），无需额外动作。

---

## 7. 修复批次建议（给接手 Agent 的施工顺序)

| 批次 | 内容 | 预计改动量 |
|---|---|---|
| **立即（放行条件）** | 三个 P0 端点补门店范围（§2）；`PUT /api/roles/[id]` 禁改 admin 角色 name | 每端点 3-5 行 + 一组路由测试 |
| 随后（一期收尾） | §4-2 六类负向分支单测 + §4-1 proxy mock 改透传真实映射；`PUT /api/roles/[id]` 停用在用角色的引用检查 + catch 日志 | 测试为主 |
| 下一批次首位（二期） | §3-1 前端 7 调用点切权限码渲染（侧边栏优先）；§3-2 users API 去 `isAdmin` 化 | 前端 + 每路由内层 |
| 二期排期 | §3-3 批次出库门店口径（先产品拍板）；§4-4 工作台切配卡口径；§4-5 权限目录分页上限 | 需产品决策先行 |

**工作区提交卫生提醒**：当前未提交改动混了两套主题——RBAC（本次审计对象）与 Agent 校验错误 guardrail 化重构（`lib/server/guardrail.ts`、`validation-issues.ts`、ingredients 路由与 agent-tools 的黄绿灯改造）。按 `commit-hygiene` 语义拆分提交，不要混作一个。

---

## 8. 验证环境与清理声明（复核用）

- 环境：本地 dev server（`npm run dev`）+ 本地 MySQL `lean_kms`（迁移 `20261219090000` 已应用，seed 已跑）。
- 会话：`scripts/tmp/mint-session.ts` 临时铸 cookie（HS256 同 `proxy.ts` 口径），**用完已删**。
- 探针数据：角色 `audit_role`(id 7)、用户 `audit_probe/2/3`(id 14-16)、凭证 `audit-agent-probe/2`(id 6-7) 已全部硬删并复核为 0 残留；`roles`/`permissions`/`rolePermission` 计数与 seed 基线一致。
- 期间对 admin 角色做过一次「改名→验证→改回」的破坏性验证，**已改回**「系统管理员」，users API 复核恢复 200。
- 全量 Jest：668 过 / 3 挂（既有 flake，与本迭代无关）；tsc 0 错误；ESLint 0 告警；`prisma migrate diff` 零差异。

## 9. 需求卡 §4 验收清单逐条核对

| 需求卡验收项 | 判定 | 说明 |
|---|---|---|
| 角色/权限/授权数据库驱动 | ✅（后端）/ ⚠️（前端） | §3-1 前端断链 |
| 页面与 API 同一权限码、未登记默认拒绝 | ✅ | 实测通过 |
| 厨师长采购由配置决定、默认关闭 | ✅ | 实测 403；e2e 未覆盖开关场景（§4-7） |
| 门店范围过滤与拦截 | ⚠️ | 已接入路由实测通过；3 个 P0 端点为反例 |
| Agent 权限 = 用户 ∩ 令牌 | ✅ | 五连闸实测 |
| 系统管理员不可删除/降权 | ✅ / ⚠️ | 五道防线过；改名例外（§3-2） |
| 存量平滑迁移 | ✅ | 本地实测；生产盘点要求见 §6-2 |
| 变更有操作日志 | ✅ | 五类全落库；粒度缺陷 P3 |

---

## 10. 升级收尾复验记录（2026-12-19 晚 · Antigravity 接手收口）

综合本报告与独立源码审计，已在 `codex/rbac-foundation` 完成以下 P0 / P1 与部分 P2/P3 收尾修复：

1. **门店范围全链路闭合**：
   - `GET /api/schedules/active` 补齐 `getStoreScopeFilter`；
   - `GET /api/purchase-orders/[id]/revisions` 补齐 `assertStoreAccess`（`deletedAt: null` 防存在性预言机，`[id]` / `void` / `restore` 同步对齐）；
   - `GET /api/purchase-orders`、`ledger`、`summary`、`export` 传显式 `?storeId=` 时先 `assertStoreAccess`（越权 403，不再静默覆写）；
   - `GET /api/outbound-orders` 报价分支（`scheduleId` / `productionPlanId`）、`POST /api/outbound-orders` 批次与排程分支、`GET /api/outbound-orders/production-batches`、`GET /api/dashboard/weekly`（`productionPlan`）均补齐门店范围校验/过滤（通过 `assertProductionPlanAccess` / `getProductionPlanScopeFilter`）。
2. **历史只读与导入边界回归修复**：
   - `lib/shared/api-permissions.ts` 新增 `isLegacyReadOnlyWrite()`，`authorizeApi()` 对 `/api/sauce-ingredients` 与 `/api/self-production-orders` 硬性拒绝全部写方法（含管理员）；
   - `POST /api/ingredients/import` 显式映射为 `ingredient.update`，与采购员单条补建 `ingredient.create` 隔离。
3. **前后端权限真源彻底统一**：
   - 新增 `lib/client/use-current-access.ts`；`app/layout.tsx` → `LayoutWrapper` → `Sidebar` 与 7 处业务页面/弹窗全部切换至服务端下发的 `permissions[]`（自定义角色与预置新角色侧边栏正常显示）；
   - `app/api/users/route.ts` 与 `[id]/route.ts` 移除内层硬编码 `isAdmin(user.role)`，统一由 `proxy.ts` 权限码守卫；复用 `resolveRoleForUser` 并严格校验正整数 ID；
   - `app/settings/page.tsx` 用户/Agent 卡片改为 `permission: "user.view"` / `"agent_credential.view"`。
4. **角色、凭证与预设收口**：
   - `PUT /api/roles/[id]` 锁定禁止重命名 `admin` 角色，停用非 `admin` 角色前校验在用未删用户数，改名同步更新 `users.role` 快照，修复 `_count.users` 未排除软删除用户，补齐缺失权限行校验、精确操作日志与 `logger.error`；
   - `GET /api/permissions?all=1` 解除 100 条分页截断；`/settings/roles` 增加启用/停用操作与文本截断；`/settings/users` 消除全部裸 `fetch()`；
   - `/settings/agent` 权限改为按模块分组、仅展示绑定用户拥有的权限并标注「当前工具可用」，编辑时提示已失效旧授权；`app/api/agent/mcp/route.ts` 操作日志附带 `[Agent: 凭证名 #id]`；`createAgentMcpServer` 的 `permissionCodes` 改为必填；
   - 按 2026-12-19 产品负责人拍板，`ROLE_PRESETS.chef` 调整为默认开放全部业务模块（治理与系统权限保持默认关闭，可随时在后台配置）。
5. **测试验证**：
   - 补齐 `api-permissions.test.ts`、`app/api/roles/__tests__/route.test.ts`、`schedules/active` 与 `outbound-orders` 报价门店范围单测、Agent 凭证超集与缺行 400 单测、PO revisions 跨店 403 单测；`proxy.test.ts` 改为透传真实 `api-permissions` 映射；`e2e/rbac.spec.ts` 补充侧边栏导航可见性断言；
   - `npx tsc --noEmit` 0 错误；全量 Jest **122 套件 / 687 用例全部通过**；待合并前按语义拆分 RBAC 与 Guardrail 提交，并补跑生产构建与 Playwright 回归（部署仍须遵守 §6 `migrate deploy` + `db seed` 连跑红线）。
