# Guardrail 守门员地基 v1

> **状态：食材写入试点已实现；其他业务模块待扩展**
> 日期：2026-12-18
> 本文定义人工端与 Agent 共用的校验结果契约。当前只完成食材、调味品、香料档案写入试点，不代表采购、排程、生产等模块已接入。

## 1. 目标

把分散在页面、API 和 Agent 工具中的校验结论统一为红黄绿灯，做到：

- 同一业务错误在人工 API 与 Agent 通道中返回相同字段路径和中文说明。
- Agent 不能绕过 KMES 服务端校验。
- 合法但需要人工注意的情况返回黄灯，不粗暴拦截业务。
- 后续采购、排程、生产和库存模块沿用同一契约，不再各自发明错误格式。

## 2. 统一结构

```ts
type GuardrailResult = {
  level: "red" | "yellow" | "green";
  ok: boolean;
  issues: Array<{
    path: string;
    message: string;
    allowed?: (string | number)[];
  }>;
  warnings: Array<{
    code: string;
    path?: string;
    message: string;
  }>;
};
```

| 级别 | 含义 | 是否放行 |
|---|---|---|
| 红灯 | 必填、类型、分类、编码、换算等硬校验失败 | 否 |
| 黄灯 | 合法但少见或需要人工核对 | 是 |
| 绿灯 | 校验通过且无提醒 | 是 |

## 3. 唯一真源

- Zod 形态校验：`lib/server/schemas/ingredient.ts`。
- 食材业务校验与写入：`lib/server/ingredient-service.ts`。
- Zod 问题翻译：`lib/server/validation-issues.ts`。
- 红黄绿结果：`lib/shared/guardrail.ts`、`lib/server/guardrail.ts`。
- Agent 协议适配：`lib/server/agent-tools/ingredients.ts`。

Guardrail 只负责表达校验结论，不复制或替代业务规则。

## 4. 人工 API 契约

食材创建与更新接口保留原有 `error` 字段，新增：

```json
{
  "success": false,
  "error": "食材名称已存在",
  "code": "DUPLICATE_NAME",
  "issues": [{ "path": "name", "message": "食材名称已存在" }],
  "guardrail": {
    "level": "red",
    "ok": false,
    "issues": [{ "path": "name", "message": "食材名称已存在" }],
    "warnings": []
  }
}
```

成功时在 `data.guardrail` 返回绿灯或黄灯，原有档案字段保持不变。

## 5. Agent 契约

`upsert_ingredient` 的 `status=error` 结果新增 `guardrail`，红灯时 `isError=true`。

`status=created / updated / exists` 结果同样新增 `guardrail`，黄灯不影响成功状态。

Agent 与人工 API 使用同一个 `guardrailFromServiceError`、`guardrailFromZodError` 和 `ingredientGuardrail`，避免两套结论漂移。

## 6. 食材试点规则

### 红灯

- 名称、出成率、价格等 Zod 校验失败；
- 名称重复；
- 食材缺少二级分类；
- 分类不存在、跨域或归属不合法；
- 调味品/香料缺少或使用错误类型字典；
- 食材与调味品/香料分类字段混用。

### 黄灯

- 出成率超过 100%：合法，但提示确认是否为上浆、挂糊等工艺。
- 已填写参考价但无法换算每斤价：合法，但提示人工核对采购规格。

### 绿灯

- 校验通过且没有上述提醒。

## 7. 服务端复检

Agent 工具调用 `createIngredientRecord` / `updateIngredientRecord`，服务端重新执行 Zod 与业务校验。Agent 预检、查重或前端状态都不能替代落库前复检。

## 8. 待扩展

- 采购：单价偏离近期均价、疑似重复单据、金额不自洽。
- 排程与生产：缺封装规格、零份行、计划与实产偏差。
- 库存与出库：超需求、超可用量、异常回滚。
- 经营：改价击穿毛利线、供应商持续涨价。
- 外部预览与正式提交的摘要一致性复检。

## 9. 验收

- [x] 人工 API 和 Agent 共用食材业务服务。
- [x] Zod 错误保留全部字段路径，并不只返回第一项。
- [x] 人工 API 保留旧 `error` 文案，新增结构化 `issues` 与 `guardrail`。
- [x] Agent 成功与失败结果均返回 `guardrail`。
- [x] 高出成率和无法换算每斤价返回黄灯且不拦截。
- [ ] 采购、排程、生产和库存模块接入统一 Guardrail。
