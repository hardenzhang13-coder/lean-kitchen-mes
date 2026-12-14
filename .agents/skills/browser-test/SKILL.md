---
name: browser-test
description: 新增、修改或排查关键用户路径的浏览器测试时使用。规定独立数据库、生产构建、语义定位、界面/HTTP/数据库断言和失败诊断，避免用截图相似度代替功能验证。
---

# 浏览器测试

正本：`docs/browser-testing-v1.md`；配置：`playwright.config.ts`。

## 1. 选择用例

- 关键登录、权限、CRUD、状态流转和跨页操作必须走真实浏览器。
- 纯函数、接口契约和组件内部行为优先使用 Jest，不为覆盖率硬写 E2E。
- 修改已有路径时优先扩展现有 `e2e/*.spec.ts`，保持数据隔离和清理模式一致。

## 2. 测试约束

- 使用 `E2E_DATABASE_URL`，数据库名必须包含 `e2e` 或 `test`；禁止回退到业务库。
- 启动 Next.js 生产构建，不使用开发服务器作为稳定性兜底。
- 优先 `getByRole`、`getByLabel`、`getByText` 和 URL 断言，不依赖 CSS 类名或 DOM 层级。
- 使用 Playwright web-first 断言或明确响应条件，不使用 `waitForTimeout`。
- 写操作同时断言界面、HTTP 状态和数据库结果，不能只验证 toast。
- 截图、trace、HTML 报告只用于失败诊断，不作为通过条件。

## 3. 执行与排障

```bash
npm run build
npm run test:e2e
```

出现不稳定时先检查定位器、数据隔离、分页/搜索状态和真实应用缺陷。需要确认偶发性时使用 `npx playwright test --repeat-each=2`，不通过加重试掩盖问题。

提交前运行相关 Jest 与 `npm run verify`；关键路径改动必须看到 CI 的 `browser` 成功。
