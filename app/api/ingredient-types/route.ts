import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";

import { prisma } from "@/lib/server/prisma";
import { logOperation } from "@/lib/server/api-auth";
import { paginated, conflict, internalError } from "@/lib/server/api-response";
import { paginationQuerySchema } from "@/lib/server/schemas/common";
import { createIngredientTypeSchema } from "@/lib/server/schemas/ingredient-type";
import { validateBody, validateQuery } from "@/lib/server/validate";
import { isIngredientTypeDomain } from "@/lib/shared/ingredient-type";
import { getErrorMessage } from "@/lib/shared/error-utils";
import { logger } from "@/lib/server/logger";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const domainParam = searchParams.get("domain");
    const domain = domainParam && isIngredientTypeDomain(domainParam) ? domainParam : undefined;

    // 业务端下拉用全量启用行（不分页）；设置页走默认分页分支
    if (searchParams.get("all") === "1") {
      const rows = await prisma.ingredientTypeDict.findMany({
        where: { isActive: true, ...(domain ? { domain } : {}) },
        orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
      });
      return NextResponse.json({ success: true, data: rows });
    }

    const validation = validateQuery(paginationQuerySchema, searchParams);
    if (!validation.success) return validation.response;

    const { page, pageSize } = validation.data;
    // 业务端默认只返回启用中的类型；设置页传 includeInactive=1 获取全量
    const includeInactive = searchParams.get("includeInactive") === "1";
    const where: Prisma.IngredientTypeDictWhereInput = {
      ...(includeInactive ? {} : { isActive: true }),
      ...(domain ? { domain } : {}),
    };
    const skip = (page - 1) * pageSize;

    const [rows, totalItems] = await Promise.all([
      prisma.ingredientTypeDict.findMany({
        where,
        orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
        skip,
        take: pageSize,
      }),
      prisma.ingredientTypeDict.count({ where }),
    ]);

    return paginated(rows, { page, pageSize, totalItems, totalPages: Math.ceil(totalItems / pageSize) });
  } catch (err) {
    logger.error({ err }, "GET /api/ingredient-types failed");
    return internalError("获取原材料类型失败");
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const validation = validateBody(createIngredientTypeSchema, body);
    if (!validation.success) return validation.response;

    const { domain, name, description, isActive } = validation.data;
    // 新类型排在该域末尾：sortOrder 取同域最大值 +1
    const maxSort = await prisma.ingredientTypeDict.aggregate({
      _max: { sortOrder: true },
      where: { domain },
    });
    const row = await prisma.ingredientTypeDict.create({
      data: {
        domain,
        name,
        description: description || null,
        isActive: isActive ?? true,
        sortOrder: (maxSort._max.sortOrder ?? 0) + 1,
      },
    });
    await logOperation(req, { action: "CREATE", entity: "IngredientTypeDict", entityId: row.id, description: `创建原材料类型: ${row.name}（${row.domain}）` });
    return NextResponse.json(row, { status: 201 });
  } catch (e: unknown) {
    // 类型名全表唯一：409 语义是「与现有资源冲突」，前端据此提示换名称
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      return conflict("该类型名称已存在");
    }
    logger.error({ err: e }, "POST /api/ingredient-types failed");
    return NextResponse.json({ error: getErrorMessage(e) }, { status: 400 });
  }
}
