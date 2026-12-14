# 页面契约盘点 v1

> 快照基线：`874e59f5fa0e11514934234b684095578890bba1`；由代码扫描生成，不作为长期手维护文档。

| 路由 | 渲染模式 | 直接读取会话 | 标准件使用 |
| --- | --- | --- | --- |
| components/ingredients/typed-material-page.tsx | 客户端 | 否 | PageShell, PageHeader |
| components/ui/simple-list-page.tsx | 客户端 | 否 | PageShell, PageHeader, SimpleListPage, DataTable, Record* |
| dishes/:id/edit | 客户端 | 否 | 自定义骨架 |
| dishes/:id | 客户端 | 否 | 自定义骨架 |
| dishes/new | 客户端 | 否 | 自定义骨架 |
| dishes | 客户端 | 否 | PageShell, PageHeader, DataTable |
| forbidden | 服务端/混合 | 否 | 自定义骨架 |
| ingredients/food | 客户端 | 否 | PageShell, PageHeader |
| ingredients/net/:id/labels | 服务端/混合 | 否 | 打印/标签 |
| ingredients/net | 服务端/混合 | 否 | 自定义骨架 |
| ingredients | 客户端 | 否 | PageShell, PageHeader |
| ingredients/raw/:id | 客户端 | 否 | PageHeader, DataTable |
| ingredients/raw | 服务端/混合 | 否 | 自定义骨架 |
| ingredients/seasoning | 服务端/混合 | 否 | 自定义骨架 |
| ingredients/spice | 服务端/混合 | 否 | 自定义骨架 |
| inventory/outbound/:id | 客户端 | 否 | 自定义骨架 |
| inventory/outbound/:id/print | 服务端/混合 | 是 | 打印/标签 |
| inventory/outbound/new | 客户端 | 否 | PageHeader |
| inventory | 客户端 | 否 | PageShell, PageHeader, WorkbenchDialog |
| login | 客户端 | 否 | 自定义骨架 |
| page.tsx | 客户端 | 否 | PageShell, PageHeader |
| production-plans/:id/labels | 服务端/混合 | 否 | 打印/标签 |
| production-plans/:id | 客户端 | 否 | PageShell, PageHeader |
| production-plans/:id/print | 服务端/混合 | 否 | 打印/标签 |
| production-plans | 客户端 | 否 | PageShell, PageHeader |
| purchases/:id/edit | 服务端/混合 | 否 | 自定义骨架 |
| purchases/new | 服务端/混合 | 否 | 自定义骨架 |
| purchases | 服务端/混合 | 否 | 自定义骨架 |
| schedules/:id | 客户端 | 否 | PageShell, PageHeader, Record* |
| schedules/:id/print | 服务端/混合 | 否 | 打印/标签 |
| schedules | 客户端 | 否 | PageShell, PageHeader |
| settings/categories | 客户端 | 否 | SimpleListPage, Record* |
| settings/classes | 客户端 | 否 | PageShell, PageHeader, DataTable, Record* |
| settings/net-packagings | 客户端 | 否 | SimpleListPage, Record* |
| settings | 服务端/混合 | 是 | PageShell, PageHeader |
| settings/portions | 客户端 | 否 | SimpleListPage, Record* |
| settings/profile | 客户端 | 否 | PageHeader |
| settings/stores | 客户端 | 否 | SimpleListPage, Record* |
| settings/suppliers | 客户端 | 否 | SimpleListPage, Record* |
| settings/units | 客户端 | 否 | SimpleListPage, Record* |
| settings/users | 客户端 | 否 | SimpleListPage, Record* |
| ui-kit | 客户端 | 否 | PageShell, PageHeader, SimpleListPage, DataTable, Record*, WorkbenchDialog |
