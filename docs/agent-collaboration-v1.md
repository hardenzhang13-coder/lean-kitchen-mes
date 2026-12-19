# 外部 AI Agent 协作 v1

> 状态：已上线，生产发布与未认证访问验收通过。
> 需求正本：`docs/agent-collaboration-requirement-card.md`。

## 1. 能力边界

- 协议：MCP Streamable HTTP，端点 `POST /api/agent/mcp`。
- 认证：`Authorization: Bearer <AGENT_TOKEN>`。
- 机器令牌只允许访问 MCP 端点；访问业务 API 或凭证管理一律 401。
- 令牌绑定真实用户，Agent 写入复用该用户身份和操作日志。
- 当前工具：食材分类、调味品/香料类型字典、三类原料查重、三类原料详情、三类原料建档/更新。
- 不开放净料、菜品、采购、排程等工具。

## 2. 令牌管理

管理员进入“设置 → 智能连接器 → Agent 接入”统一签发：

1. 填写凭证名称、绑定用户和可选过期时间。
2. 签发后明文令牌只显示一次，服务端只保存 SHA-256 哈希。
3. 可停用、重新启用或永久吊销；吊销后立即失效。
4. 到期时间选填：稳定接入留空表示长期有效，临时接入可设置到期日以限制泄漏暴露时间。
5. 列表只展示令牌前缀、绑定用户、状态、到期时间和最近使用时间。
6. 签发时必须选择至少一个权限；实际权限 = 绑定用户角色权限 ∩ 令牌作用域 ∩ 用户门店范围。可在「作用域」中随时调整，保存后立即生效。

## 3. WorkBuddy 配置

在 WorkBuddy 的 MCP 配置中填写：

```json
{
  "mcpServers": {
    "kmes": {
      "type": "http",
      "url": "https://<APP_DOMAIN>/api/agent/mcp",
      "headers": {
        "Authorization": "Bearer <AGENT_TOKEN>"
      }
    }
  }
}
```

建议一个 Agent 使用一枚令牌，并绑定最小权限的真实用户。离职、换人或泄漏时立即吊销。

## 4. 业务校验

- 人工 API 与 Agent 共用 `lib/server/ingredient-service.ts`，覆盖食材、调味品和香料。
- 查重、分类归属、类型字典、编码、价格换算和净料分类级联只有一套实现。
- Agent 校验失败返回 `status=error + issues`，包含字段路径、中文说明和可选合法值。
- 写入不要求人工前置确认；写入后由人在原料清单核对，可编辑或软删除。
- 食材写入已接入统一 Guardrail 红黄绿契约；人工 API 与 Agent 返回同源 `issues`，合法但需注意的情况返回黄灯且不拦截。详见 `docs/guardrail-foundation-v1.md`。

## 5. 安全与运行

- 令牌明文不落库、不进入日志、不在列表 API 返回。
- 单令牌内存限流默认每分钟 60 次，可通过 `AGENT_RATE_LIMIT_PER_MINUTE` 调整。
- 当前为单实例部署；多实例部署时需将限流和最近使用时间节流迁移到共享存储。
- 凭证表 `agent_credentials` 为纯新增表，不读写既有业务表。

## 6. 验证

- 单元测试：令牌生成、哈希、过期、停用、吊销、限流、工具分支。
- 协议测试：MCP `initialize → tools/list → tools/call`。
- HTTP 集成测试：使用真实签发的机器令牌访问运行中的 MCP 服务，完成建档并在原料清单核对。
- 安全测试：机器令牌只能访问 MCP，不能访问业务 API 和凭证管理。
- 浏览器测试：管理员签发、查看、吊销令牌。
- 食材链路：Agent 建档后人在原料清单可见，操作日志记录绑定用户。
- 三类原料链路：Agent 可通过 `list_ingredient_types` 获取调味品/香料一级分类，建档后在对应清单可见。
