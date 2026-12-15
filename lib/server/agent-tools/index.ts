import { z } from "zod";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { logger } from "@/lib/server/logger";
import { INGREDIENT_KINDS } from "@/lib/shared/ingredient-type";
import { listIngredientCategories } from "./categories";
import {
  searchIngredients,
  getIngredientDetail,
  upsertIngredient,
  type AgentLogEntry,
} from "./ingredients";

/**
 * Agent 工具注册层。
 *
 * 分工：
 * - 业务函数放在同目录的独立文件（如 categories.ts），只依赖数据层，可直接单测；
 * - 本文件只做「协议适配」：把业务函数包成 MCP 工具，并在描述里写清口径陷阱。
 *
 * 工具描述是 Agent 唯一的领域知识来源——不写在这里的，Agent 就会猜。
 */

export interface AgentToolContext {
  /** 令牌绑定用户（由 proxy.ts 注入的身份头解析而来） */
  userId: number;
  username: string;
  role: string | null;
  /** 操作日志：由路由层绑定真实请求（复用 logOperation），Agent 写入记在绑定用户名下 */
  logOperation?: (entry: AgentLogEntry) => Promise<void>;
}

/** MCP 工具统一的返回形态：直接用 SDK 的 CallToolResult，避免与协议类型漂移。 */
export type AgentToolResult = CallToolResult;

function textResult(payload: unknown): AgentToolResult {
  return {
    content: [
      {
        type: "text",
        text: JSON.stringify(payload, null, 2),
      },
    ],
  };
}

function errorResult(message: string): AgentToolResult {
  return {
    content: [{ type: "text", text: message }],
    isError: true,
  };
}

/**
 * 创建一个绑定当前身份的 MCP Server。
 * 每个请求创建一个（无状态模式），不跨请求共享会话。
 */
export function createAgentMcpServer(ctx: AgentToolContext): McpServer {
  const server = new McpServer({
    name: "kmes-agent",
    version: "1.0.0",
  });

  server.registerTool(
    "list_ingredient_categories",
    {
      title: "列出食材分类字典",
      description: [
        "列出 KMES 食材分类字典（仅启用中的分类，仅食材域）。",
        "",
        "用途：为「新建食材档案」选择二级分类（l2Code）与可选的三级分类（l3Code）。",
        "",
        "返回字段：",
        "- code：分类编码，建档时填入 l2Code / l3Code",
        "- name：中文名称",
        "- level：1=一级分类 2=二级分类 3=三级分类（建档填的是二级，可选三级）",
        "- fullPath：完整路径，如「蔬菜 / 叶菜」，便于按中文名匹配",
        "- parentName：父级中文名称",
        "- ingredientCount：该分类下已有食材数量，用于判断归类是否合适",
        "",
        "注意：",
        "- 分类只能从本工具返回的清单里选，不要自行编造分类编码；",
        "- 若没有合适的分类，说明「没有合适的现有分类」，由人工在设置页新增，不要硬塞进一个不合适的分类；",
        "- 调味品（调味料）与香料走另一套分类体系，不在本工具范围内。",
      ].join("\n"),
    },
    async () => {
      try {
        const categories = await listIngredientCategories();
        return textResult({
          total: categories.length,
          categories,
        });
      } catch (err) {
        logger.error(
          { err, userId: ctx.userId, tool: "list_ingredient_categories" },
          "Agent 工具执行失败"
        );
        return errorResult(
          `读取食材分类字典失败：${err instanceof Error ? err.message : String(err)}`
        );
      }
    }
  );

  server.registerTool(
    "search_ingredients",
    {
      title: "查食材（建档前查重）",
      description: [
        "在 KMES 中按名称（或名称片段）查找既有食材档案，用于建档前查重。",
        "",
        "参数：",
        "- name：要查的名称，支持部分匹配（同时匹配名称 / 别名 / 编码）；缺省时返回最近建档的食材",
        "- l2Code：可选，限定在某个二级分类内查（编码来自 list_ingredient_categories）",
        "",
        "返回：",
        "- exists：该名称是否已存在（查重口径与系统建档一致：忽略大小写与空格）",
        "- results：命中清单（id、code、name、kind、yieldRate 出成率、分类编码、参考价、每斤价等）",
        "",
        "注意：exists=true 时不要直接建档（系统会拒绝重复）；应与用户确认是否为同一食材。",
        "确认要改档案时调 upsert_ingredient 并带 update_if_exists=true。",
      ].join("\n"),
      inputSchema: {
        name: z.string().max(100).optional(),
        l2Code: z.string().max(20).optional(),
      },
    },
    async (args) => {
      try {
        return textResult(await searchIngredients(args));
      } catch (err) {
        logger.error(
          { err, userId: ctx.userId, tool: "search_ingredients" },
          "Agent 工具执行失败"
        );
        return errorResult(
          `查询食材失败：${err instanceof Error ? err.message : String(err)}`
        );
      }
    }
  );

  server.registerTool(
    "get_ingredient_detail",
    {
      title: "读取食材档案全貌",
      description: [
        "按 id 或编码读取单个食材档案全貌：基础字段、出成率、分类、参考价与派生每斤价，",
        "以及由它转化的净料清单（含各自出成率与封装规格 g）。",
        "",
        "参数：id 与 code 至少给一个（同时给时任一命中即返回）。",
        "查不到时返回 code=NOT_FOUND。",
      ].join("\n"),
      inputSchema: {
        id: z.number().int().positive().optional(),
        code: z.string().max(20).optional(),
      },
    },
    async (args) => {
      try {
        if (!args.id && !args.code) {
          return errorResult(
            JSON.stringify({
              status: "error",
              code: "MISSING_IDENTIFIER",
              message: "请提供 id（数字主键）或 code（档案编码）之一",
            })
          );
        }
        const detail = await getIngredientDetail({ id: args.id, code: args.code });
        if (!detail) {
          return errorResult(
            JSON.stringify({
              status: "error",
              code: "NOT_FOUND",
              message: "未找到该食材档案（可能已删除）",
            })
          );
        }
        return textResult(detail);
      } catch (err) {
        logger.error(
          { err, userId: ctx.userId, tool: "get_ingredient_detail" },
          "Agent 工具执行失败"
        );
        return errorResult(
          `读取食材详情失败：${err instanceof Error ? err.message : String(err)}`
        );
      }
    }
  );

  server.registerTool(
    "upsert_ingredient",
    {
      title: "建档或更新食材",
      description: [
        "在 KMES 中建档（或按名称更新）一个食材档案（原料）。所有校验由 KMES 执行，",
        "校验不过会返回结构化 issues，按提示修正后重试即可，无需人工介入。",
        "",
        "口径陷阱（系统性填错重灾区，务必先读）：",
        "- latestRefPrice 是「每个采购单位」的参考价，不是每斤价。采购单位为箱（如 19斤/箱）时必须填整箱价——填每斤价会导致金额错 19 倍",
        "- yieldRate 是百分数（78 表示 78%，不是 0.78）；范围 0.01–500；上浆挂糊类可大于 100",
        "- l2Code / l3Code 只能来自 list_ingredient_categories 返回的编码，不要编造",
        "- purchaseSpec 是自由文本规格（如「3斤/箱」），系统会尝试解析并换算每斤价",
        "- kind 本期仅支持 food（食材）；调味品 / 香料暂未开放",
        "",
        "行为：",
        "- 名称不存在 → 建档，返回 status=created 与档案编号（ING-****）",
        "- 名称已存在且未带 update_if_exists → 不重复建档，返回 status=exists 与既有档案摘要",
        "- 名称已存在且 update_if_exists=true → 仅更新本次明确给出的字段（name 不改），返回 status=updated",
        "- 校验失败 → status=error + issues（path + 中文说明 + 允许值），按提示修正后重试",
      ].join("\n"),
      inputSchema: {
        name: z.string().max(100).optional(),
        alias: z.string().max(100).optional(),
        kind: z.enum(INGREDIENT_KINDS).optional(),
        l2Code: z.string().max(20).optional(),
        l3Code: z.string().max(20).optional(),
        purchaseUnit: z.string().max(20).optional(),
        stockUnit: z.string().max(20).optional(),
        unitsPerPurchase: z.number().int().optional(),
        purchaseSpec: z.string().max(200).optional(),
        latestRefPrice: z.number().optional(),
        pricePerJin: z.number().optional(),
        yieldRate: z.number().optional(),
        season: z.string().max(50).optional(),
        storage: z.string().max(50).optional(),
        update_if_exists: z.boolean().optional(),
      },
    },
    async (args) => {
      try {
        const outcome = await upsertIngredient(args, ctx.logOperation);
        if (outcome.status === "error") {
          return errorResult(JSON.stringify(outcome, null, 2));
        }
        return textResult(outcome);
      } catch (err) {
        logger.error(
          { err, userId: ctx.userId, tool: "upsert_ingredient" },
          "Agent 工具执行失败"
        );
        return errorResult(
          `写入食材失败：${err instanceof Error ? err.message : String(err)}`
        );
      }
    }
  );

  return server;
}
