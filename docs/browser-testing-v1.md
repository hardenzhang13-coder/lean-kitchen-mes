# 浏览器测试 v1

> 目标：验证真实用户操作是否走通，不以截图相似度作为功能通过条件。

## 1. 测试边界

- 使用 Playwright + Chromium，启动 Next.js 生产构建。
- 必须显式设置 `E2E_DATABASE_URL`，且数据库名必须包含 `e2e` 或 `test`，禁止回退到开发或生产数据库。
- 测试通过角色、标签、可见文本和 URL 定位元素，不依赖 CSS 类名、DOM 层级或任意等待。
- 功能断言覆盖界面状态、HTTP 响应和数据库结果。
- 截图、trace、HTML 报告只用于失败诊断，不作为通过依据。
- 首批稳定链路：登录、权限跳转、单位/门店/供应商/净菜包装 CRUD、UI-Kit 契约、Agent 令牌与三类原料 MCP 写入。
- 首个核心业务链路：排程 → 确认生产 → 纳入切配计划 → 完成生产入库 → 排程出库 → 作废回滚；同时断言界面、HTTP 状态、库存余额与库存流水。
- 采购核心链路：创建 → 修订 → 作废 → 撤销作废 → 台账与汇总；同时断言界面、HTTP 状态、采购单状态、金额与修订记录。

## 2. 本地执行

先准备一个专用空数据库，再设置环境变量：

```powershell
$env:E2E_DATABASE_URL = "mysql://user:password@127.0.0.1:3306/lean_kms_e2e"
npm run db:generate
npm run build
npm run test:e2e
```

`test:e2e` 会执行迁移和种子初始化，然后启动生产服务器并运行测试。测试使用唯一 `E2E` 前缀清理自身数据，核心业务流在 `afterAll` 按出库单、库存流水、批次、计划、排程、菜品、净菜、门店顺序清理。

## 3. CI 执行

`browser` 检查使用独立 MySQL 服务、迁移、种子数据、生产构建和 Chromium。失败时上传 `test-results`，保留 7 天。该检查不执行生产部署。

## 4. 新增用例规则

1. 一条用例只验证一个完整用户目标，关键步骤不得直接调用 API 代替点击。
2. 优先使用 `getByRole`、`getByLabel`、`getByText`；`data-testid` 仅用于无 accessible name 的稳定节点。
3. 等待使用 Playwright web-first 断言或明确的响应条件，不使用 `waitForTimeout`。
4. 涉及写操作时同时断言 HTTP 状态和数据库结果，避免只验证 toast。
5. 数据使用唯一前缀并在 `afterEach` 清理，测试之间不共享可变状态。
6. 出现不稳定先修定位方式、数据隔离或应用真实问题；不通过加重试和截图兜底。
