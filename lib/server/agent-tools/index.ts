import { z } from "zod";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { logger } from "@/lib/server/logger";
import { INGREDIENT_KINDS, INGREDIENT_TYPE_DOMAINS } from "@/lib/shared/ingredient-type";
import { listIngredientCategories } from "./categories";
import { listIngredientTypes } from "./types";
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
  permissionCodes: string[];
  storeScopeMode?: "all" | "assigned";
  storeIds?: number[];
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
  const can = (permissionCode: string) => ctx.permissionCodes.includes(permissionCode);
  const server = new McpServer({
    name: "kmes-agent",
    version: "1.1.0",
  });

  if (can("ingredient_category.view")) server.registerTool(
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
        "- 调味品与香料不走本工具，请调用 list_ingredient_types。",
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

  if (can("ingredient_type.view")) server.registerTool(
    "list_ingredient_types",
    {
      title: "列出调味品或香料类型字典",
      description: [
        "列出 KMES 调味品或香料的启用中类型字典，用于选择原料档案的一级分类。",
        "",
        "参数：kind=seasoning（调味品）或 spice（香料）。",
        "返回一级、二级分类的 id、code、名称、完整路径与已有原料数量。",
        "原料档案建档时填写一级分类的 id 作为 typeL1Id；二级分类仅供后续转化产物使用。",
        "分类只能从本工具返回的清单里选，不要编造 id 或编码。",
      ].join("\n"),
      inputSchema: {
        kind: z.enum(INGREDIENT_TYPE_DOMAINS),
      },
    },
    async (args) => {
      try {
        const types = await listIngredientTypes(args.kind);
        return textResult({ total: types.length, kind: args.kind, types });
      } catch (err) {
        logger.error(
          { err, userId: ctx.userId, tool: "list_ingredient_types" },
          "Agent 工具执行失败"
        );
        return errorResult(
          `读取原料类型字典失败：${err instanceof Error ? err.message : String(err)}`
        );
      }
    }
  );

  if (can("ingredient.view")) server.registerTool(
    "search_ingredients",
    {
      title: "查原料（建档前查重）",
      description: [
        "在 KMES 中按名称（或名称片段）查找食材、调味品或香料档案，用于建档前查重。",
        "",
        "参数：",
        "- name：要查的名称，支持部分匹配（同时匹配名称 / 别名 / 编码）；缺省时返回最近建档的原料",
        "- l2Code：可选，限定在某个二级分类内查（编码来自 list_ingredient_categories）",
        "- kind：可选，food=食材、seasoning=调味品、spice=香料；缺省查全部原料",
        "- typeL1Id：可选，限定在某个调味品 / 香料一级分类内查（id 来自 list_ingredient_types）",
        "",
        "返回：",
        "- exists：该名称是否已存在（查重口径与系统建档一致：忽略大小写与空格）",
        "- results：命中清单（id、code、name、kind、yieldRate 出成率、分类编码、参考价、每斤价等）",
        "",
        "注意：exists=true 时不要直接建档（系统会拒绝重复）；应与用户确认是否为同一原料。",
        "确认要改档案时调 upsert_ingredient 并带 update_if_exists=true。",
      ].join("\n"),
      inputSchema: {
        name: z.string().max(100).optional(),
        l2Code: z.string().max(20).optional(),
        kind: z.enum(INGREDIENT_KINDS).optional(),
        typeL1Id: z.number().int().positive().optional(),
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
          `查询原料失败：${err instanceof Error ? err.message : String(err)}`
        );
      }
    }
  );

  if (can("ingredient.view")) server.registerTool(
    "get_ingredient_detail",
    {
      title: "读取原料档案全貌",
      description: [
        "按 id 或编码读取单个食材、调味品或香料档案全貌：基础字段、出成率、分类、参考价与派生每斤价，",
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
              message: "未找到该原料档案（可能已删除）",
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
          `读取原料详情失败：${err instanceof Error ? err.message : String(err)}`
        );
      }
    }
  );

  if (can("ingredient.view") && (can("ingredient.create") || can("ingredient.update"))) server.registerTool(
    "upsert_ingredient",
    {
      title: "建档或更新原料",
      description: [
        "在 KMES 中建档（或按名称更新）一个食材、调味品或香料档案。所有校验由 KMES 执行，",
        "校验不过会返回结构化 issues，按提示修正后重试即可，无需人工介入。",
        "",
        "口径陷阱（系统性填错重灾区，务必先读）：",
        "- latestRefPrice 是「每个采购单位」的参考价，不是每斤价。采购单位为箱（如 19斤/箱）时必须填整箱价——填每斤价会导致金额错 19 倍",
        "- yieldRate 是百分数（78 表示 78%，不是 0.78）；范围 0.01–500；上浆挂糊类可大于 100",
        "- food 使用 l2Code / l3Code，编码来自 list_ingredient_categories",
        "- seasoning / spice 使用 typeL1Id，id 来自 list_ingredient_types；不要使用 l2Code / l3Code",
        "- purchaseSpec 是自由文本规格（如「3斤/箱」），系统会尝试解析并换算每斤价",
        "- kind 支持 food（食材）、seasoning（调味品）、spice（香料）",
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
        typeL1Id: z.number().int().positive().optional(),
        purchaseUnit: z.string().max(20).optional(),
        stockUnit: z.string().max(20).optional(),
        unitsPerPurchase: z.number().int().optional(),
        purchaseSpec: z.string().max(200).optional(),
        latestRefPrice: z.number().optional(),
        pricePerJin: z.number().optional(),
        yieldRate: z.number().optional(),
        season: z.string().max(50).optional(),
        storage: z.string().max(50).optional(),
        defaultSupplierId: z.number().int().positive().optional(),
        update_if_exists: z.boolean().optional(),
      },
    },
    async (args) => {
      try {
        const requiredPermission = args.update_if_exists
          ? "ingredient.update"
          : "ingredient.create";
        if (!can(requiredPermission)) {
          return errorResult(JSON.stringify({
            status: "error",
            code: "FORBIDDEN",
            message: "当前 Agent 令牌没有执行该操作的权限",
          }));
        }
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
          `写入原料失败：${err instanceof Error ? err.message : String(err)}`
        );
      }
    }
  );

  return server;
}
