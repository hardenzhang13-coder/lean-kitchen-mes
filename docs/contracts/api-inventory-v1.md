# API 契约盘点 v1

> 快照基线：`874e59f5fa0e11514934234b684095578890bba1`；由代码扫描生成，不作为长期手维护文档。

| 路由 | 方法 | 统一校验 | 操作日志 | 响应形态 | Schema | 事务 |
| --- | --- | --- | --- | --- | --- | --- |
| auth/login | POST | 是 | 否 | success/created | auth | 否 |
| auth/logout | POST | 否 | 否 | success/created | — | 否 |
| auth/me | GET | 否 | 否 | success/created | — | 否 |
| dashboard/weekly | GET | 是 | 否 | success/created | dashboard | 否 |
| dish-categories/:id | GET, PUT, DELETE | 是 | 是 | success/created + raw NextResponse.json | dish-category | 否 |
| dish-categories/reorder | PUT | 是 | 是 | success/created | dish-category | 是 |
| dish-categories | GET, POST | 是 | 是 | paginated + raw NextResponse.json | common, dish-category | 否 |
| dishes/:id/bom | PUT | 是 | 是 | raw NextResponse.json | dish-bom | 是 |
| dishes/:id/copy | POST | 是 | 是 | success/created | dish | 是 |
| dishes/:id/processes | PUT | 是 | 是 | raw NextResponse.json | dish-process | 是 |
| dishes/:id | GET, PUT, DELETE | 是 | 是 | success/created | dish | 否 |
| dishes/:id/scale/preview | POST | 是 | 否 | success/created | dish | 否 |
| dishes/:id/scale | POST | 是 | 是 | success/created | dish | 是 |
| dishes/:id/status | POST | 是 | 是 | success/created | dish | 否 |
| dishes | GET, POST | 是 | 是 | paginated + success/created | dish | 是 |
| health | GET | 否 | 否 | raw NextResponse.json | — | 否 |
| ingredient-categories/:id | GET, PUT, DELETE | 是 | 是 | success/created + raw NextResponse.json | ingredient-category | 是 |
| ingredient-categories/reorder | PUT | 是 | 是 | success/created | ingredient-category | 是 |
| ingredient-categories | GET, POST | 是 | 是 | paginated + raw NextResponse.json | common, ingredient-category | 否 |
| ingredient-types/:id | PUT, DELETE | 是 | 是 | success/created | ingredient-type | 是 |
| ingredient-types/reorder | PUT | 是 | 是 | success/created | ingredient-type | 是 |
| ingredient-types | GET, POST | 是 | 是 | paginated + success/created | common, ingredient-type | 是 |
| ingredients/:id | GET, PUT, DELETE | 是 | 是 | success/created + raw NextResponse.json | ingredient | 是 |
| ingredients/check-name | GET | 否 | 否 | raw NextResponse.json | — | 否 |
| ingredients/import | POST | 否 | 是 | raw NextResponse.json | — | 是 |
| ingredients | GET, POST | 是 | 是 | paginated + success/created + raw NextResponse.json | ingredient | 否 |
| ingredients/summary | GET | 否 | 否 | raw NextResponse.json | — | 否 |
| net-ingredients/:id/dishes | GET | 是 | 否 | paginated | common | 否 |
| net-ingredients/:id | GET, PUT, DELETE | 是 | 是 | success/created | net-ingredient | 是 |
| net-ingredients | GET, POST | 是 | 是 | paginated + success/created | net-ingredient | 否 |
| net-packagings/:id | GET, PUT, DELETE | 是 | 是 | success/created | net-packaging | 否 |
| net-packagings/reorder | PUT | 是 | 是 | success/created | net-packaging | 是 |
| net-packagings | GET, POST | 是 | 是 | paginated + success/created | net-packaging | 否 |
| outbound-orders/:id | GET | 否 | 否 | success/created | — | 否 |
| outbound-orders/:id/void | POST | 是 | 是 | success/created | prepped-stock | 是 |
| outbound-orders/production-batches | GET | 是 | 否 | paginated | prepped-stock | 否 |
| outbound-orders | GET, POST | 是 | 是 | paginated + success/created | prepped-stock | 是 |
| portion-profiles/:id | PUT, DELETE | 是 | 是 | success/created + raw NextResponse.json | portion-profile | 是 |
| portion-profiles | GET, POST | 是 | 是 | paginated + raw NextResponse.json | common, portion-profile | 否 |
| prepped-stock/ledger | GET | 是 | 否 | paginated | prepped-stock | 否 |
| prepped-stock | GET | 是 | 否 | paginated + raw NextResponse.json | prepped-stock | 否 |
| production-plans/:id/activate | PUT | 否 | 是 | success/created | — | 是 |
| production-plans/:id/complete | PUT | 是 | 是 | success/created | prepped-stock | 是 |
| production-plans/:id | GET, PUT, DELETE | 是 | 是 | success/created + raw NextResponse.json | production-plan | 是 |
| production-plans/:id/void | PUT | 否 | 是 | success/created | — | 是 |
| production-plans/preview | GET | 是 | 否 | 其他 | production-plan | 否 |
| production-plans | GET, POST | 是 | 是 | paginated + success/created | production-plan | 是 |
| purchase-orders/:id/restore | POST | 是 | 是 | success/created | common, purchase-order | 否 |
| purchase-orders/:id/revisions | GET | 是 | 否 | paginated | common | 否 |
| purchase-orders/:id | GET, PATCH, DELETE | 是 | 是 | success/created | common, purchase-order | 否 |
| purchase-orders/:id/void | POST | 是 | 是 | success/created | common, purchase-order | 否 |
| purchase-orders/export | GET | 是 | 是 | success/created | purchase-order | 否 |
| purchase-orders/ledger | GET | 是 | 否 | paginated | purchase-order | 否 |
| purchase-orders | GET, POST | 是 | 是 | paginated + success/created | purchase-order | 否 |
| purchase-orders/summary | GET | 是 | 否 | success/created | purchase-order | 否 |
| sauce-ingredients/:id | GET | 否 | 否 | success/created | — | 否 |
| sauce-ingredients | GET | 是 | 否 | paginated | sauce-ingredient | 否 |
| schedules/:id/activate | PUT | 否 | 是 | success/created + raw NextResponse.json | — | 是 |
| schedules/:id | GET, PUT, DELETE | 是 | 是 | success/created + raw NextResponse.json | schedule | 是 |
| schedules/:id/sold-records | POST | 是 | 是 | success/created | sold-record | 是 |
| schedules/:id/void | PUT | 否 | 是 | success/created + raw NextResponse.json | — | 是 |
| schedules/active | GET | 否 | 否 | success/created | — | 否 |
| schedules | GET, POST | 是 | 是 | paginated + success/created | schedule | 是 |
| seasoning-products/:id/dishes | GET | 是 | 否 | paginated | common | 否 |
| seasoning-products/:id | GET, PUT, DELETE | 是 | 是 | success/created | seasoning-product | 是 |
| seasoning-products | GET, POST | 是 | 是 | paginated + success/created | seasoning-product | 否 |
| self-production-orders/:id | GET | 否 | 否 | success/created + raw NextResponse.json | — | 否 |
| self-production-orders | GET | 是 | 否 | paginated | self-production-order | 否 |
| stores/:id | GET, PUT, DELETE | 是 | 是 | success/created | store | 否 |
| stores | GET, POST | 是 | 是 | paginated + success/created | store | 否 |
| suppliers/:id | GET, PUT, DELETE | 是 | 是 | success/created + raw NextResponse.json | supplier | 否 |
| suppliers | GET, POST | 是 | 是 | paginated + raw NextResponse.json | common, supplier | 否 |
| units/:id | GET, PUT, DELETE | 是 | 是 | success/created + raw NextResponse.json | unit | 否 |
| units | GET, POST | 是 | 是 | paginated + raw NextResponse.json | common, unit | 否 |
| upload | POST | 否 | 否 | raw NextResponse.json | — | 否 |
| users/:id | GET, PUT, DELETE | 是 | 是 | success/created + raw NextResponse.json | auth | 否 |
| users/profile | PUT | 是 | 否 | raw NextResponse.json | auth | 否 |
| users | GET, POST | 是 | 是 | paginated + raw NextResponse.json | common, auth | 否 |
