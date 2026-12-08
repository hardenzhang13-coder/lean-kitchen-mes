# 实际采购单 API

本目录提供切配中心实际采购流水能力：采购单列表、详情、新建、修改、作废、汇总与导出。

## 路由

| 方法 | 路径 | 用途 |
|---|---|---|
| GET | `/api/purchase-orders` | 分页查询采购单，可按日期、门店、供应商、类别、状态、关键词筛选 |
| GET | `/api/purchase-orders/ledger` | 按采购明细分页，返回订单与门店等台账字段 |
| POST | `/api/purchase-orders` | 新建实际采购单，一供应商多食材 |
| GET | `/api/purchase-orders/[id]` | 采购单详情 |
| PATCH | `/api/purchase-orders/[id]` | 修改正常状态采购单，必须携带 version 乐观锁 |
| POST | `/api/purchase-orders/[id]/void` | 作废采购单，必须填写原因 |
| GET | `/api/purchase-orders/[id]/revisions` | 分页查询采购单修订快照 |
| GET | `/api/purchase-orders/summary` | 按类别、供应商汇总 |
| GET | `/api/purchase-orders/export` | 按明细、采购单、类别、供应商导出 CSV；`preview=1&limit=6` 返回 JSON 预览 |

## 业务边界

- 实际采购单独立于排程生成的 `PurchasePlan`，本期不做计划执行关联。
- 保存后即为正常记录，不设置草稿/提交状态。
- 已作废记录保留，不支持物理删除。
- 创建、修改、作废通过统一应用服务在同一事务内写入修订快照。
- 门店名称保存快照，历史采购单不随门店改名变化。
- 不自动更新食材价格，不联动库存，不做报销结算。
- 采购明细必须关联食材；没有食材时通过现有原料模块表单新增。
- 采购规格、采购单位与入库单位由食材档案锁定，服务端通过 `resolvePurchaseSpec()` 解析入库数量与克数；解析失败拒绝保存。
- 采购台账顶部指标通过 `/api/purchase-orders/summary` 按相同筛选条件统计，默认仅正常单据。
- 图片附件不做；`purchase_attachments` 已通过迁移删除。
- 所有写操作记录 `logOperation`，列表分页，输入经 zod 校验。
