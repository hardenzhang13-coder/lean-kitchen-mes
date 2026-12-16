# 需求卡 · 外部 AI Agent 与 KMES 的数据写入协同

> 需求编号：REQ-AGENT-001
> 起草日期：2026-12-14
> 通道：标准通道（新需求 + 新增对外接口 + 鉴权模型）
> 依据：`docs/templates/requirement-card-v1.md`

---

## 1. 问题与目标

- **一句话问题**：业务人员在 workbuddy 等外部 AI Agent 里查到的食材数据（含出成率），无法直接写进 KMES，仍需回到系统逐字段手填。
- **目标结果**：外部 AI Agent 能调用 KMES 的**真实业务接口**完成建档——校验逻辑全部在 KMES 侧，由 KMES 判定通过与否，Agent 不得绕过。写入完成后人在 KMES 界面查看与纠错。
- **不解决会怎样**：菜品数字化任务推进不下去——查资料的效率提升被"抄进系统"这一段抵消，Agent 查到的数据（含出成率）无法沉淀成结构化档案。

---

## 2. 用户与场景

- **主要用户**：业务人员（在 workbuddy 内操作），本人是 KMES 管理员/具备主数据维护权限。
- **使用角色**：Agent 以**该用户的名义**写入（见 §6 权限）。
- **触发场景**：在 workbuddy 查到某个食材及其出成率 → 说"把这个食材补充到 KMES 系统" → Agent 查重、查分类、组装字段、调用 KMES 写入 → KMES 校验并落库 → 人回 KMES 查看，不准确则手动删除。
- **使用频率**：随菜品数字化推进而定，每次一个或少量食材（单条语义调用为主，非批量文件上传）。
- **容错模型**：写入结果不准时，**由人在 KMES 界面手动删除**即可，不影响业务（新食材未进任何 BOM 与菜品）。因此**不要求写入前人工审批**。

---

## 3. 当前行为

- **当前怎么做**：workbuddy 查资料 → 人回到 KMES 原料档案表单 → 逐字段手填（名称/别名/分类/采购单位/入库单位/采购规格/参考价/出成率）→ 保存。
- **当前卡点**：
  1. 查资料与填表在两个应用间反复切换，字段多、逐格打字；
  2. Agent 查到的数据无法结构化传递，只能靠人眼看再手打；
  3. KMES 现有批量导入端点是为"CSV 文件上传"设计的，不适合 Agent 逐条语义写入（见 §5 明确不做）。
- **相关页面 / API / 数据**：
  - 页面：`app/ingredients/raw/page.tsx`（原料清单）、`app/components/ingredients/ingredient-form-dialog.tsx`（建档表单）
  - API：`POST /api/ingredients`（单条建档，**校验链完整，本次复用**）、`POST /api/ingredients/import`（批量导入，本次不接入）
  - 校验：`lib/server/schemas/ingredient.ts` 的 `createIngredientSchema`；`lib/server/category-validate.ts`；`app/api/ingredients/route.ts` 路由层的重名检查与分类归属检查
  - 数据：`ingredients`（主表，含 `yieldRate` 出成率、`latestRefPrice` 参考价、`purchaseSpec`/`purchaseUnit`/`stockUnit`）
  - 鉴权：`proxy.ts` → `requestWithIdentity()` → `getUserFromRequest()`

---

## 4. 期望行为与验收标准

### 主流程（以"菜苔"为例）

```
workbuddy: "把菜苔补充到 KMES，出成率 78%"
 1. Agent 调 search_ingredients({ name: "菜苔" })        → 不存在
 2. Agent 调 list_ingredient_categories({ kind: "food" }) → 得到二级分类（含中文名与已有食材数）
 3. Agent 判断：菜苔属叶菜 → VEG-LEF；出成率 78；采购单位 斤；入库单位 斤
 4. Agent 调 upsert_ingredient({...})                     → KMES 执行完整校验
 5a. 通过 → 写入 + 记操作日志（记为 Agent 所代表的用户）→ 返回档案 id / 编码 / 关键字段
 5b. 不通过 → 返回结构化 issues（字段路径 + 中文说明 + 允许值）→ Agent 自行纠正后重试
 6. Agent 回话："已写入 菜苔（ING-0xxx），出成率 78%，分类 叶菜，已在原料清单可见"
 7. 人在 KMES 原料清单核对 → 不准确则删除（软删除）
```

### 验收清单

- [ ] Agent 能通过一个端点查重：名称不存在返回"可创建"，存在返回既有档案及其出成率/分类/净料
- [ ] Agent 能列出食材分类字典，**每项带中文名称与该分类下已有食材数**，三级分类含父级
- [ ] Agent 提交的字段由 **KMES 现有校验链**判定，Agent 无法绕过：zod 形态校验、名称重复、`food` 必须有二级分类、三级分类须为二级子级
- [ ] 校验失败时返回**结构化**错误：`{ code, message, issues: [{ path, message, allowed? }] }`，`path` 为字段路径、`message` 为中文、`allowed` 给出该字段的合法取值（存在枚举时）
- [ ] 校验通过即写入，**不要求人工二次确认**；写入结果返回档案 id、编码与关键字段
- [ ] 写入产生操作日志，**记录 Agent 所代表的真实用户**，可在现有操作日志中追溯
- [ ] Agent 重复提交同一食材时**不产生重复档案**：返回"已存在 + 既有档案摘要"，由 Agent 决定是否改为更新
- [ ] 人在 KMES 原料清单可看到 Agent 写入的档案，可编辑，可删除（软删除），删除后不影响任何已建档业务
- [ ] 现有 78 个 API 路由与现有页面**无行为变化**（回归：采购、排程、生产计划、库存四条链路不受影响）

### 可截图或可点击的验收依据

- 原料清单（`/ingredients/raw`）中可见 Agent 写入的「菜苔」行
- 该行的详情抽屉中，出成率、分类、采购单位等字段与 Agent 提交值一致
- 现有操作日志查询中可见该次写入，操作人 = Agent 绑定的真实用户

---

## 5. 范围

- **本次包含**：
  1. **对外接口层**：一个 Agent 可调用的端点（MCP 优先），内部是工具定义层。
  2. **工具层**（薄适配，复用现有业务逻辑与 schema，不复制业务规则）：
     - 读：`search_ingredients`、`get_ingredient_detail`、`list_ingredient_categories`
      - 读：`list_ingredient_types`（调味品 / 香料类型字典）
      - 写：`upsert_ingredient`（原料 `kind=food/seasoning/spice`）
  3. **机器鉴权**：外部请求携带机器令牌 → 解析为绑定的真实用户 → 复用 `proxy.ts` 现有的身份注入管道（`requestWithIdentity`），使权限判定与操作日志天然可用。
  4. **结构化校验错误**：新增 Agent 专用错误结构，不改变现有页面消费的 `badRequest` 文案行为。
- **明确不做**：
  - **不接入现有批量导入端点**。`/api/ingredients/import` 的三项限制（全或无、同名整批报错、仅 `kind=food` 且字段不含 `yieldRate`）是为 CSV 文件上传设计的，逐条语义写入走 `POST /api/ingredients` 的校验链不受其限制。**批量导入与 Agent 写入互不影响。**
  - 不做净料（`NetIngredient`）建档工具：净料必填封装规格（g）与份量档案（`portion_profiles`），Agent 无法可靠取得；净料出成率可由原料档案的 `yieldRate` 预填，人工在转化时修改。
  - 不做菜品 BOM / 工序 / 供应商 / 采购单 / 排程的工具。
  - 不做 Agent 自主决策出成率：出成率由 Agent 提供（来自外部调研），KMES 只做范围与形态校验。
  - 不做写入前的 dry-run 审批流（容错模型为"可撤销"，见 §2）。
  - 不做"Agent 自主新增分类"：分类由人在设置页维护，Agent 只能从现有分类中选；选不中时 Agent 应返回候选与说明，由人决定是否新增。
  - **不做 REST 退化端点**：已确认 WorkBuddy 支持 MCP（见 §11 决策 1），无需为协议能力另开一套 HTTP 入口——工具层只暴露一种协议，避免两套入口漂移。
- **依赖事项**：
  - `@modelcontextprotocol/sdk` 需从传递依赖提升为直接依赖（当前 1.29.0 已在 node_modules 中）。
  - 机器令牌的签发与展示需要一个入口（设置页新增「Agent 接入」），令牌只显示一次。
- **是否需要业务拍板**：**无未决项**（两项已决，见 §11）。

---

## 6. 数据、权限与影响面

- **涉及表 / 字段**：`ingredients`（新增记录，无字段变更）；`ingredient_categories_l1/l2/l3`（只读）；`operation_logs`（写入记录）；`users`（机器令牌绑定）
- **是否改 Schema / 迁移**：**需要，且必须走 `prisma-migration-guard`**：
  - 新增 Agent 凭证表（令牌**哈希**、绑定用户、启用状态、创建时间、最后使用时间、过期时间）
  - **不新增**任何 `ingredients` 字段——出成率、参考价等已在主表
  - 凭证表**预留租户维度**（`tenantKey` 一列，当前系统为单实例单租户，恒为固定值）。现无租户隔离模型（无 tenant/org/company），此列是为将来多租户 SaaS 预留，避免届时改表 + 全量迁移。
- **涉及角色与权限**：
  - Agent 令牌绑定到**一个真实用户**，Agent 的所有写入记在该用户名下
  - 权限判定复用 `lib/shared/access-control.ts` 的 `canAccessApi`，Agent 无额外权限
  - 令牌可单独禁用；禁用后立即失效
- **公网暴露的安全约束（系统为公网单实例部署，`kms.example.com` + Caddy HTTPS，此项为硬约束）**：
  1. **机器令牌只放行 `/api/agent/*`，不得触达任何业务 API**。带机器令牌访问 `/api/ingredients` 等既有路由一律 401，不得因为"身份已解析"而放行——Agent 的权限面必须小于对应用户的手工权限面，否则一个令牌泄露等于把内部 API 全开
  2. **令牌只存哈希**，明文仅在签发时显示一次；服务端不可反查
  3. **令牌可单独禁用 / 可设过期 / 记录最后使用时间**，禁用后下一次请求立即 401
  4. **按令牌限流**（单令牌每分钟请求上限），防止令牌泄露后被用于批量抓取或写入
  5. Agent 端点**不写详细内部错误**（堆栈、SQL、路径）到响应体，只返回可行动的摘要
- **影响模块**：仅新增对外接口与令牌管理；现有模块零行为变化
- **历史数据是否需要处理**：不需要（纯新增能力）

---

## 7. UI 与组件

- **参考页面**：`app/settings/`（令牌管理页参考其布局与表单风格）
- **复用组件**：`PageShell` / `PageHeader` / `FormField` / `AppDialogContent` / `StatusBadge`
- **需要新增的组件**：设置页「Agent 接入」区块（令牌列表、生成、绑定用户、启用/禁用）
- **1280 / 1440 / 1920 验收点**：三档宽度下令牌管理页布局无横向滚动、表格与表单不挤压（按 `docs/interaction-visual-baseline-v1.md` 与 `/ui-kit` 样张）

---

## 8. 异常与边界

- **空数据**：分类字典为空时，分类工具返回空数组 + 明确说明，Agent 应停止并报告，而非随便挑一个
- **加载 / 失败**：令牌无效/禁用/过期 → 401 + 明确文案；工具内部异常 → 500 + 错误摘要（不泄漏堆栈）
- **重复提交 / 并发**：
  - 名称重复 → 返回"已存在"而非报错，由 Agent 决定改还是跳过（**幂等**）
  - 并发同名 → 依赖现有 `checkDuplicateName` + 数据库唯一约束兜底，返回冲突信息让 Agent 重新读
- **超长文本 / 缺字段**：名称、别名、规格等长度上限由现有 zod 约束；缺必填分类时返回 `allowed` 列表让 Agent 自纠
- **破坏性操作与恢复**：Agent 写入不产生破坏性操作；人手动删除走现有软删除（`deletedAt`），可恢复
- **口径陷阱（必须在工具描述中写明，否则 Agent 会系统性填错）**：
  | 字段 | 陷阱 |
  |---|---|
  | `latestRefPrice` | 是**每采购单位**的参考价，不是每斤价。采购单位为"箱"（如 19 斤/箱）时填每斤价 → 金额错 19 倍 |
  | `yieldRate` | 百分数（78 = 78%），范围 0.01–**500**；上浆挂糊类可 >100 |
  | `purchaseSpec` | 自由文本规格（如 "3斤/箱"），换算失败时 `pricePerJin` 为 null，需人工补 |
  | `kind` | `food` 走 `l2Code`；`seasoning`/`spice` 走 `typeL1Id`，本次不开放 |

---

## 9. 测试与发布

- **单元 / 组件测试**：
  - 工具层每个工具的入参校验与分支（命中/未命中/冲突/权限不足）
  - 结构化错误映射：zod issue → `{ path, message }`；枚举字段 → 带 `allowed`
  - 令牌校验：有效 / 无效 / 禁用 / 绑定用户被停用
  - 身份注入：Agent 请求经令牌解析后，`getUserFromRequest` 返回绑定用户
- **浏览器主路径**：设置页生成令牌 → 用令牌从外部调用 `upsert_ingredient` 建「菜苔」→ 在 `/ingredients/raw` 看到该行 → 详情可编辑 → 可删除
- **是否需要迁移审计**：**需要**（新增凭证表）。按 `prisma-migration-guard` 执行三件套：逐行读迁移 → 逐行读 `prisma/seed.ts` 确认不写业务表 → 生产库只读盘点
- **发布方式**：走现有 CI 与 deploy 工作流；`next.config.ts` 未变、依赖新增需按发布档跑 `npm run build`
- **回滚方式**：代码回滚 + 迁移向前兼容（凭证表可留空，不影响既有功能）

---

## 10. 估算与时间盒

- **预计改动文件**（新增为主，现有文件改动极少）：
  - 新增：`lib/server/agent-auth.ts`、`lib/server/agent-tools/{categories,ingredients}.ts`、`lib/server/agent-errors.ts`、`app/api/agent/mcp/route.ts`、`app/api/agent/credentials/route.ts`、设置页令牌管理组件、`prisma/migrations/<ts>_add_agent_credentials/`
  - 改动：`proxy.ts`（机器令牌分支，约 30 行）、`package.json`（SDK 提升为直接依赖）、`prisma/schema.prisma`（凭证表）
  - **不改**：现有 78 个 API 路由、现有页面、现有业务逻辑
- **预计工时**：分三小批（见 §11 批次）
- **停止条件**：
  - 批次一完成后，若发现必须修改现有 API 路由才能支撑工具层 → 停下重新评审范围
  - 若令牌鉴权无法在不改动 `proxy.ts` 身份注入管道的前提下实现 → 停下重新设计鉴权

---

## 11. 决策记录

| 日期 | 决策 | 原因 | 替代方案 |
|---|---|---|---|
| 2026-12-14 | Agent 走**单条建档 API**，不接批量导入端点 | 批量导入的全或无/同名报错/仅 food 域是 CSV 上传场景的限制，会成为 Agent 逐条写入的瓶颈 | 让 Agent 批量调用单条 API（本期采用） |
| 2026-12-14 | 写入**不要求人工前置确认**，写入后由人查看与删除 | 用户容错模型明确：写错可删、不影响业务；前置审批会把提效吃掉 | dry-run + 审批流（阶段 2 若体感需要再议） |
| 2026-12-14 | 校验**全部在 KMES 侧**，Agent 不自行判定 | 用户要求"基于系统功能进行校验"；且分类/出成率口径的唯一真源在 KMES | 让 Agent 自行校验后直写（放弃） |
| 2026-12-14 | 出成率写入**原料档案**（`ingredients.yieldRate`） | 该字段注释即"建档默认值，转化净料/调料时预填可改"；净料的封装规格与份量 Agent 取不到 | 新建"AI 数据"专用表（放弃） |
| 2026-12-14 | 校验错误**结构化**（含 `allowed`），不改现有页面文案 | 现有错误是英文单串（`lib/server/validate.ts:16`），人读不懂（验收报告 P0-4）；**Agent 读不懂会直接卡死**，无法自我纠正 | 沿用现有错误格式（放弃） |
| 2026-12-14 | 令牌**绑定真实用户**，走 `proxy.ts` 现有身份注入管道 | 操作日志与权限判定天然可用，审计成立 | Agent 独立身份体系（放弃） |
| 2026-12-14 | 协议选 **MCP，且不做 REST 退化端点** | 已核实：WorkBuddy（腾讯 AI 办公智能体）**原生支持 MCP**，支持 stdio 与 **HTTP 传输**的 MCP Server，可视化配置无需编码，配置于 `~/.workbuddy/mcp.json`（用户级）或项目级 `.workbuddy/mcp.json`；腾讯官方定位即"通过 MCP 接入 ERP/CRM 等企业自有系统"。故只需一套协议，避免两套入口漂移 | 仅 REST / 同时做 REST（放弃） |
| 2026-12-14 | 新增 **Agent 协同契约**（编号待定） | 该能力的强制载体、验收方式与既有 C1–C6 不同，混入会破坏既有契约的可执行性 | 并入现有六条（放弃） |
| 2026-12-14 | 机器令牌**只放行 `/api/agent/*`**，不得触达业务 API | 系统为公网单实例部署；Agent 的权限面必须小于对应用户的手工权限面，否则令牌泄露等于内部 API 全开 | 令牌放行全部路由（放弃） |
| 2026-12-14 | 凭证表**预留租户维度** | 现无租户隔离模型，但系统以 SaaS 形态交付；预留一列的代价极低，不预留则将来多租户要改表 + 全量迁移 | 现在不预留（放弃） |
| 2026-12-14 | 本期**含「设置页 · Agent 接入」令牌管理界面** | 令牌若只进 `.env`，无法按 Agent 区分用户与权限、无法单独禁用，审计价值大打折扣；而 Agent 接入是 SaaS 的产品级能力，不是内部工具附属 | 只做 .env 配置（放弃） |
| 2026-12-16 | Agent 接入扩展到完整原料库 | 用户需要覆盖食材、调味品和香料；现有 `ingredient-service` 已支持三类原料，Agent 层不应保留人为限制 | 继续仅支持食材（放弃） |

### 已确认的前置事实（无需再拍板）

| 事实 | 依据 |
|---|---|
| WorkBuddy 支持 MCP 与 HTTP 传输的 MCP Server | WorkBuddy 官方 MCP 指南；腾讯云 Techpedia《How to Use WorkBuddy MCP》 |
| KMES 为公网单实例部署，域名 + Caddy HTTPS | `docs/aliyun-deploy.md`、`.env.example` 的 `APP_DOMAIN`、`docker-compose.yml`（db + migrate + web） |
| 现无多租户隔离模型 | `prisma/schema.prisma` 中无 tenant/org/company 概念；`Store` 为门店维度 |
| 现无任何 API Key / 凭证存储 | `prisma/schema.prisma` 中无 api_key / token / credential 字段 |
| 目标用户是一线业务人员（非技术） | `docs/purchase-module-acceptance-review-2026-12-08.md` 的验收尺子 |

---

## 12. 接入说明（WorkBuddy 侧 · 随实现同步产出对外文档）

### 端点

```
POST https://{APP_DOMAIN}/api/agent/mcp
```

- 传输：MCP **Streamable HTTP**
- 认证：`Authorization: Bearer <AGENT_TOKEN>`（令牌仅在签发时显示一次）

### WorkBuddy 侧配置

**方式 A · 项目级**（推荐，随 KMES 仓库走，团队共享）

`<项目目录>/.workbuddy/mcp.json`：

```json
{
  "mcpServers": {
    "kmes": {
      "type": "http",
      "url": "https://kms.example.com/api/agent/mcp",
      "headers": {
        "Authorization": "Bearer <AGENT_TOKEN>"
      }
    }
  }
}
```

**方式 B · 用户级**：`~/.workbuddy/mcp.json`，配置一次全项目复用。

**方式 C · 可视化**：WorkBuddy 侧边栏「插件」→ 右上角 MCP 服务器 → 配置 MCP，填入端点与令牌。

### 工具清单（对外文档需逐条写清口径陷阱）

| 工具 | 用途 | 关键提示 |
|---|---|---|
| `search_ingredients` | 按名称/分类查食材 | 返回是否存在、既有档案摘要 |
| `get_ingredient_detail` | 单个食材全貌（出成率、分类、净料、价格） | — |
| `list_ingredient_categories` | 列出食材分类字典 | 每项带中文名与该分类下已有食材数；`kind=food` 才走此工具 |
| `list_ingredient_types` | 列出调味品 / 香料类型字典 | 返回一级、二级分类；原料建档使用一级分类 `id` 作为 `typeL1Id` |
| `upsert_ingredient` | 建档或更新食材、调味品或香料 | `latestRefPrice` 是**每采购单位**的价；`yieldRate` 是百分数（0.01–500）；`food` 使用 `l2Code`，`seasoning/spice` 使用 `typeL1Id` |

### 对话示例

```
用户：菜苔，出成率 78%，帮我补到 KMES

Agent：search_ingredients("菜苔") → 不存在
       list_ingredient_categories(food) → 叶菜/根茎菜/瓜果菜…（菜苔属叶菜 → VEG-LEF）
       upsert_ingredient({ name:"菜苔", kind:"food", l2Code:"VEG-LEF",
                          yieldRate:78, purchaseUnit:"斤", stockUnit:"斤" })
       ← KMES 校验通过 → 写入 ING-0xxx
Agent：已写入「菜苔」（编码 ING-0xxx），出成率 78%，分类：叶菜。可在 KMES 原料清单查看与修改。
```

### 需要同步产出的对外材料

1. **一页纸接入指南**（面向业务人员，非技术）：怎么拿令牌、怎么填进 WorkBuddy、怎么说话
2. **工具清单与口径表**（面向 Agent 与对接者）：每个工具的参数、含义、常见错填
3. **令牌使用规范**：一个 Agent 一个令牌、绑定一个用户、离职/换人时禁用
