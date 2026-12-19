import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/server/prisma";
import { normalizeName } from "@/lib/shared/name-utils";
import { checkDuplicateName } from "@/lib/server/duplicate-check";
import { createIngredientSchema } from "@/lib/server/schemas/ingredient";
import type { AgentValidationIssue } from "@/lib/server/agent-errors";
import { redGuardrail, type GuardrailResult } from "@/lib/shared/guardrail";
import {
  guardrailFromServiceError,
  guardrailFromZodError,
  ingredientGuardrail,
} from "@/lib/server/guardrail";
import { ingredientKindLabel } from "@/lib/shared/ingredient-type";
import type { IngredientKind } from "@/lib/shared/ingredient-type";
import { listIngredientTypes, type AgentTypeEntry } from "./types";
import {
  createIngredientRecord,
  IngredientServiceError,
  updateIngredientRecord,
} from "@/lib/server/ingredient-service";

/**
 * Agent 工具的业务层（食材、调味品、香料档案）。
 *
 * 只复用既有真源，不发明新校验：
 * - 查重：checkDuplicateName（与人工建档同口径，忽略大小写与空格）
 * - 形态：createIngredientSchema（与 POST /api/ingredients 同一 zod schema）
 * - 建档/更新：ingredient-service（与人工 API 共用同一业务服务）
 * 与人工路径唯一的差异：错误被包装成 Agent 可读的结构化结果（status=error + issues）。
 */

export interface AgentAllowedCategory {
  code: string;
  name: string;
}

export interface AgentIngredientSummary {
  id: number;
  code: string;
  name: string;
  alias: string | null;
  kind: string;
  seasoningType: string | null;
  typeL1Id: number | null;
  typeL1Name: string | null;
  l2Code: string | null;
  l3Code: string | null;
  purchaseUnit: string | null;
  stockUnit: string | null;
  unitsPerPurchase: number;
  purchaseSpec: string | null;
  latestRefPrice: number | null;
  pricePerJin: number | null;
  yieldRate: number | null;
  season: string;
  storage: string;
  createdAt: string;
}

export interface AgentIngredientDetail {
  ingredient: AgentIngredientSummary;
  category: {
    l2Code: string | null;
    l2Name: string | null;
    l3Code: string | null;
    l3Name: string | null;
  };
  type: {
    l1Id: number | null;
    l1Code: string | null;
    l1Name: string | null;
    domain: string | null;
  } | null;
  netIngredients: Array<{
    id: number;
    code: string;
    name: string;
    yieldRate: number | null;
    packageSpec: number | null;
    portion: string | null;
  }>;
}

export interface AgentLogEntry {
  action: string;
  entity: string;
  entityId?: number;
  description?: string;
}

export type AgentLog = (entry: AgentLogEntry) => Promise<void>;

export type AgentUpsertOutcome =
  | { status: "created"; ingredient: AgentIngredientSummary; guardrail: GuardrailResult }
  | { status: "exists"; ingredient: AgentIngredientSummary; hint: string; guardrail: GuardrailResult }
  | { status: "updated"; ingredient: AgentIngredientSummary; guardrail: GuardrailResult }
  | {
      status: "error";
      code: string;
      message: string;
      issues?: AgentValidationIssue[];
      guardrail: GuardrailResult;
      allowedCategories?: AgentAllowedCategory[];
      allowedTypes?: AgentTypeEntry[];
    };

/** Prisma 行的最小结构（Decimal 列以 unknown 接收，经 toNumOrNull 归一为 number） */
interface IngredientRowLike {
  id: number;
  code: string;
  name: string;
  alias: string | null;
  kind: string;
  seasoningType: string | null;
  ingredientTypeL1Id: number | null;
  ingredientTypeL1?: { name: string | null } | null;
  l2Code: string | null;
  l3Code: string | null;
  purchaseUnit: string | null;
  stockUnit: string | null;
  unitsPerPurchase: number;
  purchaseSpec: string | null;
  latestRefPrice: unknown;
  pricePerJin: unknown;
  yieldRate: unknown;
  season: string;
  storage: string;
  createdAt: Date;
}

function toNumOrNull(value: unknown): number | null {
  if (value == null) return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function rowToSummary(row: IngredientRowLike): AgentIngredientSummary {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    alias: row.alias,
    kind: row.kind,
    seasoningType: row.seasoningType,
    typeL1Id: row.ingredientTypeL1Id,
    typeL1Name: row.ingredientTypeL1?.name ?? null,
    l2Code: row.l2Code,
    l3Code: row.l3Code,
    purchaseUnit: row.purchaseUnit,
    stockUnit: row.stockUnit,
    unitsPerPurchase: row.unitsPerPurchase,
    purchaseSpec: row.purchaseSpec,
    latestRefPrice: toNumOrNull(row.latestRefPrice),
    pricePerJin: toNumOrNull(row.pricePerJin),
    yieldRate: toNumOrNull(row.yieldRate),
    season: row.season,
    storage: row.storage,
    createdAt: row.createdAt.toISOString(),
  };
}

/** 按归一化名称找既有档案（与 checkDuplicateName 同口径），供 exists / update 分支取完整行 */
async function findIngredientByName(name: string): Promise<IngredientRowLike | null> {
  const normalized = normalizeName(name);
  if (!normalized) return null;
  const rows = await prisma.ingredient.findMany({
    where: { deletedAt: null },
    select: { id: true, name: true },
  });
  const hit = rows.find((row) => normalizeName(row.name) === normalized);
  if (!hit) return null;
  const row = await prisma.ingredient.findUnique({ where: { id: hit.id } });
  return row ?? null;
}

// ---------------------------------------------------------------------------
// 读工具：search_ingredients / get_ingredient_detail
// ---------------------------------------------------------------------------

export async function searchIngredients(args: {
  name?: string;
  l2Code?: string;
  kind?: IngredientKind;
  typeL1Id?: number;
}): Promise<{
  exists: boolean;
  total: number;
  results: AgentIngredientSummary[];
}> {
  const name = args.name?.trim();
  const l2Code = args.l2Code?.trim() || null;
  const kind = args.kind;
  const typeL1Id = args.typeL1Id;

  const where: Prisma.IngredientWhereInput = { deletedAt: null };
  if (kind) where.kind = kind;
  if (typeL1Id) where.ingredientTypeL1Id = typeL1Id;
  if (l2Code) where.l2Code = l2Code;

  if (!name) {
    const rows = await prisma.ingredient.findMany({
      where,
      orderBy: { id: "desc" },
      take: 20,
    });
    return { exists: false, total: rows.length, results: rows.map(rowToSummary) };
  }

  const candidateWhere: Prisma.IngredientWhereInput = {
    deletedAt: null,
    OR: [
      { name: { contains: name } },
      { alias: { contains: name } },
      { code: { contains: name } },
    ],
  };
  if (kind) candidateWhere.kind = kind;
  if (typeL1Id) candidateWhere.ingredientTypeL1Id = typeL1Id;
  if (l2Code) candidateWhere.l2Code = l2Code;

  // exists 用与建档完全一致的查重口径（忽略大小写与空格），不受 contains 漏检影响
  const [dup, rows] = await Promise.all([
    checkDuplicateName(name),
    prisma.ingredient.findMany({
      where: candidateWhere,
      orderBy: { id: "desc" },
      take: 20,
    }),
  ]);

  return { exists: dup.exists, total: rows.length, results: rows.map(rowToSummary) };
}

export async function getIngredientDetail(args: {
  id?: number;
  code?: string;
}): Promise<AgentIngredientDetail | null> {
  const { id, code } = args;
  if (!id && !code) return null;

  const where: Prisma.IngredientWhereInput =
    id && code
      ? { deletedAt: null, OR: [{ id }, { code }] }
      : { deletedAt: null, ...(id ? { id } : { code: code as string }) };

  const row = await prisma.ingredient.findFirst({
    where,
    include: {
      ingredientTypeL1: true,
      netIngredients: { where: { deletedAt: null }, orderBy: { id: "asc" } },
    },
  });
  if (!row) return null;

  const [l2, l3] = await Promise.all([
    row.l2Code
      ? prisma.ingredientCategoryL2.findUnique({
          where: { code: row.l2Code },
          select: { code: true, name: true },
        })
      : null,
    row.l3Code
      ? prisma.ingredientCategoryL3.findUnique({
          where: { code: row.l3Code },
          select: { code: true, name: true },
        })
      : null,
  ]);

  return {
    ingredient: rowToSummary(row),
    type: row.ingredientTypeL1
      ? {
          l1Id: row.ingredientTypeL1.id,
          l1Code: row.ingredientTypeL1.code,
          l1Name: row.ingredientTypeL1.name,
          domain: row.ingredientTypeL1.domain,
        }
      : null,
    category: {
      l2Code: row.l2Code,
      l2Name: l2?.name ?? null,
      l3Code: row.l3Code,
      l3Name: l3?.name ?? null,
    },
    netIngredients: row.netIngredients.map((net) => ({
      id: net.id,
      code: net.code,
      name: net.name,
      yieldRate: toNumOrNull(net.yieldRate),
      packageSpec: toNumOrNull(net.packageSpec),
      portion: net.portion ?? null,
    })),
  };
}

// ---------------------------------------------------------------------------
// 写工具：upsert_ingredient
// ---------------------------------------------------------------------------

async function missingL2Category(): Promise<AgentUpsertOutcome> {
  const categories = await prisma.ingredientCategoryL2.findMany({
    where: { domain: "food", isActive: true },
    select: { code: true, name: true },
    orderBy: { code: "asc" },
  });
  return errorOutcome(
    "MISSING_L2_CATEGORY",
    "食材必须选择二级分类（l2Code）",
    [{
      path: "l2Code",
      message: "l2Code：不能为空，必须从 list_ingredient_categories 返回的编码中选择",
      allowed: categories.map((c) => c.code),
    }],
    { allowedCategories: categories }
  );
}

async function missingTypeL1(kind: IngredientKind): Promise<AgentUpsertOutcome> {
  if (kind === "food") return missingL2Category();
  const types = await listIngredientTypes(kind);
  const allowed = types.filter((entry) => entry.level === 1);
  return errorOutcome(
    "MISSING_TYPE_L1",
    `${ingredientKindLabel(kind)}必须选择一级分类（typeL1Id）`,
    [{
      path: "typeL1Id",
      message: "typeL1Id：不能为空，必须从 list_ingredient_types 返回的一级分类中选择",
      allowed: allowed.map((entry) => entry.id),
    }],
    { allowedTypes: allowed }
  );
}

function kindConflict(existing: IngredientRowLike, requestedKind: IngredientKind): AgentUpsertOutcome {
  const label = ingredientKindLabel(existing.kind);
  const requestedLabel = ingredientKindLabel(requestedKind);
  return errorOutcome(
    "KIND_CONFLICT",
    `该名称已被${label}档案占用，当前${requestedLabel}不能改写${label}`,
    [{ path: "name", message: `name：与既有${label}（${existing.code}）重名` }]
  );
}

function errorOutcome(
  code: string,
  message: string,
  issues: AgentValidationIssue[],
  extra: { allowedCategories?: AgentAllowedCategory[]; allowedTypes?: AgentTypeEntry[] } = {}
): AgentUpsertOutcome {
  const guardrail = redGuardrail(issues);
  return {
    status: "error",
    code,
    message,
    issues: guardrail.issues,
    guardrail,
    ...extra,
  };
}

function serviceErrorOutcome(error: IngredientServiceError): AgentUpsertOutcome {
  const guardrail = guardrailFromServiceError(error);
  return {
    status: "error",
    code: error.code,
    message: error.message,
    issues: guardrail.issues,
    guardrail,
  };
}

export async function upsertIngredient(
  input: unknown,
  log?: AgentLog
): Promise<AgentUpsertOutcome> {
  const agentLog: AgentLog | undefined = log
    ? (entry) => log({
        ...entry,
        description: entry.description ? `${entry.description}（Agent 写入）` : "Agent 写入",
      })
    : undefined;
  const raw = (input ?? {}) as Record<string, unknown>;

  // 与人工建档同一 zod schema；唯一真源在 schemas/ingredient.ts
  const parsed = createIngredientSchema.safeParse(raw);
  if (!parsed.success) {
    const guardrail = guardrailFromZodError(parsed.error);
    return {
      status: "error",
      code: "VALIDATION_FAILED",
      message: "输入校验失败，请按 issues 逐项修正后重试",
      issues: guardrail.issues,
      guardrail,
    };
  }
  const data = parsed.data;

  if (raw.seasoningType) {
    return errorOutcome(
      "INVALID_FIELDS",
      "请使用 typeL1Id 选择调味品 / 香料一级分类，不再使用旧字段 seasoningType",
      [{ path: "seasoningType", message: "seasoningType：请改用 typeL1Id" }]
    );
  }
  if (data.kind === "food" && data.typeL1Id) {
    return errorOutcome(
      "INVALID_FIELDS",
      "食材（food）不能设置调味品 / 香料的类型字段",
      [{ path: "typeL1Id", message: "typeL1Id：食材不需要此字段" }]
    );
  }
  if (data.kind !== "food" && (data.l2Code || data.l3Code)) {
    return errorOutcome(
      "INVALID_FIELDS",
      `${ingredientKindLabel(data.kind)}使用 typeL1Id 分类，不使用 l2Code / l3Code`,
      [
        ...(data.l2Code ? [{ path: "l2Code", message: "l2Code：调味品 / 香料不需要此字段" }] : []),
        ...(data.l3Code ? [{ path: "l3Code", message: "l3Code：调味品 / 香料不需要此字段" }] : []),
      ]
    );
  }

  const updateIfExists = raw.update_if_exists === true;

  const dup = await checkDuplicateName(data.name);
  if (dup.exists) {
    const existing = await findIngredientByName(data.name);
    if (existing) {
      if (existing.kind !== data.kind) return kindConflict(existing, data.kind);
      if (!updateIfExists) {
        return {
          status: "exists",
          ingredient: rowToSummary(existing),
          hint: "该名称已存在，未重复建档；确认要修改时请带 update_if_exists=true 重新调用",
          guardrail: ingredientGuardrail(existing),
        };
      }
      const updateInput: Record<string, unknown> = {};
      for (const field of [
        "alias",
        "l2Code",
        "l3Code",
        "purchaseUnit",
        "stockUnit",
        "unitsPerPurchase",
        "purchaseSpec",
        "latestRefPrice",
        "pricePerJin",
        "yieldRate",
        "season",
        "storage",
        "typeL1Id",
        "defaultSupplierId",
      ] as const) {
        if (raw[field] !== undefined) updateInput[field] = raw[field];
      }
      try {
        const row = await updateIngredientRecord(existing.id, updateInput, agentLog);
        if (!row) return serviceErrorOutcome(new IngredientServiceError("食材不存在或已删除", 404, "NOT_FOUND"));
        return { status: "updated", ingredient: rowToSummary(row), guardrail: ingredientGuardrail(row) };
      } catch (error) {
        if (error instanceof IngredientServiceError) {
          if (error.code === "MISSING_CATEGORY") return missingL2Category();
          if (error.code === "MISSING_TYPE") return missingTypeL1(data.kind);
          return serviceErrorOutcome(error);
        }
        throw error;
      }
    }
    // 查重命中但档案已缺失（并发软删除窗口）：按不存在继续建档
  }

  try {
    const row = await createIngredientRecord(data, agentLog, { skipDuplicateCheck: true });
    return { status: "created", ingredient: rowToSummary(row), guardrail: ingredientGuardrail(row) };
  } catch (error) {
    if (error instanceof IngredientServiceError) {
      if (error.code === "MISSING_CATEGORY") return missingL2Category();
      if (error.code === "MISSING_TYPE") return missingTypeL1(data.kind);
      return serviceErrorOutcome(error);
    }
    throw error;
  }
}
