import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/server/prisma";
import { logOperation } from "@/lib/server/api-auth";
import { created, paginated, internalError } from "@/lib/server/api-response";
import { ingredientQuerySchema } from "@/lib/server/schemas/ingredient";
import { validateQuery } from "@/lib/server/validate";
import { logger } from "@/lib/server/logger";
import { createIngredientRecord, IngredientServiceError } from "@/lib/server/ingredient-service";
import { PURCHASE_ORDER_STATUS } from "@/lib/shared/purchase";
import { guardrailFromServiceError, ingredientGuardrail } from "@/lib/server/guardrail";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const validation = validateQuery(ingredientQuerySchema, searchParams);
    if (!validation.success) return validation.response;

    const { l1Code, l2Code, typeL1Id, supplierId, kind, q, page, pageSize } = validation.data;
    const where: Prisma.IngredientWhereInput = { deletedAt: null };
    const filters: Prisma.IngredientWhereInput[] = [];
    if (l2Code) {
      filters.push({ l2Code });
    }
    if (l1Code) {
      const children = await prisma.ingredientCategoryL2.findMany({
        where: { parentCode: l1Code },
        select: { code: true },
      });
      filters.push({ l2Code: { in: children.map((c) => c.code) } });
    }
    if (typeL1Id) {
      filters.push({ ingredientTypeL1Id: typeL1Id });
    }
    // 模块边界过滤：原料清单与调味品/香料清单按 Ingredient.kind 划分
    if (kind) {
      filters.push({ kind: kind === "raw" ? "food" : kind });
    }
    if (supplierId) {
      filters.push({
        OR: [
          { defaultSupplierId: supplierId },
          {
            purchaseOrderItems: {
              some: {
                order: {
                  supplierId,
                  status: { not: PURCHASE_ORDER_STATUS.VOIDED },
                  deletedAt: null,
                },
              },
            },
          },
        ],
      });
    }
    if (filters.length > 0) {
      where.AND = filters;
    }
    if (q?.trim()) {
      where.OR = [
        { name: { contains: q.trim() } },
        { alias: { contains: q.trim() } },
        { code: { contains: q.trim() } },
      ];
    }

    const skip = (page - 1) * pageSize;

    const [rows, totalItems] = await Promise.all([
      prisma.ingredient.findMany({
        where,
        orderBy: { id: "desc" },
        skip,
        take: pageSize,
        include: {
          ingredientTypeL1: true,
        },
      }),
      prisma.ingredient.count({ where }),
    ]);

    const totalPages = Math.ceil(totalItems / pageSize);
    return paginated(rows, { page, pageSize, totalItems, totalPages });
  } catch (err) {
    logger.error({ err }, "GET /api/ingredients failed");
    return internalError("获取食材失败");
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const row = await createIngredientRecord(body, (entry) => logOperation(req, entry));
    return created({ ...row, guardrail: ingredientGuardrail(row) });
  } catch (err) {
    if (err instanceof IngredientServiceError) {
      const guardrail = guardrailFromServiceError(err);
      return NextResponse.json(
        {
          success: false,
          error: err.message,
          code: err.code,
          issues: guardrail.issues,
          guardrail,
        },
        { status: err.status }
      );
    }
    logger.error({ err }, "POST /api/ingredients failed");
    return internalError("创建食材失败");
  }
}
