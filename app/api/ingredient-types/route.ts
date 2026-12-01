import { NextRequest } from "next/server";
import { Prisma } from "@prisma/client";

import { prisma } from "@/lib/server/prisma";
import { logOperation } from "@/lib/server/api-auth";
import {
  badRequest,
  conflict,
  created,
  internalError,
  paginated,
} from "@/lib/server/api-response";
import { paginationQuerySchema } from "@/lib/server/schemas/common";
import { createIngredientTypeSchema } from "@/lib/server/schemas/ingredient-type";
import { validateBody, validateQuery } from "@/lib/server/validate";
import {
  isIngredientTypeDomain,
  SYSTEM_UNCLASSIFIED_TYPE_NAME,
  type IngredientTypeDomain,
  type IngredientTypeL1Like,
} from "@/lib/shared/ingredient-type";
import { logger } from "@/lib/server/logger";
import { listIngredientTypeTree } from "@/lib/server/ingredient-type-utils";
import {
  nextIngredientTypeL1Code,
  nextIngredientTypeL2Code,
} from "@/lib/server/ingredient-type-code";

function readDomain(req: NextRequest): IngredientTypeDomain | undefined {
  const domainParam = new URL(req.url).searchParams.get("domain");
  return domainParam && isIngredientTypeDomain(domainParam) ? domainParam : undefined;
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const domain = readDomain(req);

    // 业务端页签/表单需要完整启用树，沿用 all=1 契约。
    if (searchParams.get("all") === "1") {
      if (!domain) return badRequest("缺少有效的分类域");
      const data = await listIngredientTypeTree(domain, false);
      return paginated(data, {
        page: 1,
        pageSize: Math.max(data.length, 1),
        totalItems: data.length,
        totalPages: 1,
      });
    }

    const validation = validateQuery(paginationQuerySchema, searchParams);
    if (!validation.success) return validation.response;
    const { page, pageSize } = validation.data;
    const includeInactive = searchParams.get("includeInactive") === "1";
    const where: Prisma.IngredientTypeL1WhereInput = {
      ...(domain ? { domain } : {}),
      ...(includeInactive ? {} : { isActive: true }),
    };
    const skip = (page - 1) * pageSize;
    const [roots, totalItems] = await Promise.all([
      prisma.ingredientTypeL1.findMany({
        where,
        orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
        skip,
        take: pageSize,
        include: {
          children: {
            where: includeInactive ? undefined : { isActive: true },
            orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
          },
        },
      }),
      prisma.ingredientTypeL1.count({ where }),
    ]);
    return paginated(roots, {
      page,
      pageSize,
      totalItems,
      totalPages: Math.ceil(totalItems / pageSize),
    });
  } catch (err) {
    logger.error({ err }, "GET /api/ingredient-types failed");
    return internalError("获取原材料分类失败");
  }
}

export async function POST(req: NextRequest) {
  try {
    const body: unknown = await req.json();
    const validation = validateBody(createIngredientTypeSchema, body);
    if (!validation.success) return validation.response;
    const { domain, parentId, name, description, isActive } = validation.data;

    if (parentId != null) {
      const parent = await prisma.ingredientTypeL1.findUnique({
        where: { id: parentId },
        select: { id: true, code: true, domain: true, isActive: true, name: true },
      });
      if (!parent) return badRequest("所属一级分类不存在");
      if (domain && domain !== parent.domain) {
        return badRequest("二级分类不可跨分类域创建");
      }
      if (!parent.isActive) return badRequest("所属一级分类已停用，请先启用");
      const maxSort = await prisma.ingredientTypeL2.aggregate({
        _max: { sortOrder: true },
        where: { parentId, isSystem: false },
      });
      const code = await nextIngredientTypeL2Code(parent.id, parent.code);
      const row = await prisma.ingredientTypeL2.create({
        data: {
          code,
          parentId,
          name,
          description: description || null,
          isActive: isActive ?? true,
          isSystem: false,
          sortOrder: (maxSort._max.sortOrder ?? 0) + 1,
        },
      });
      await logOperation(req, {
        action: "CREATE",
        entity: "IngredientTypeL2",
        entityId: row.id,
        description: `创建二级分类: ${parent.name} / ${row.name}`,
      });
      return created(row);
    }

    if (!domain) return badRequest("新增一级分类必须指定分类域");
    const maxSort = await prisma.ingredientTypeL1.aggregate({
      _max: { sortOrder: true },
      where: { domain },
    });
    const code = await nextIngredientTypeL1Code(domain);
    const row = await prisma.$transaction(async (tx) => {
      const l1 = await tx.ingredientTypeL1.create({
        data: {
          code,
          domain,
          name,
          description: description || null,
          isActive: isActive ?? true,
          sortOrder: (maxSort._max.sortOrder ?? 0) + 1,
        },
      });
      await tx.ingredientTypeL2.create({
        data: {
          code: `${l1.code}-001`,
          parentId: l1.id,
          name: SYSTEM_UNCLASSIFIED_TYPE_NAME,
          description: "历史数据迁移占位；请尽快归入正式二级分类",
          isSystem: true,
          sortOrder: 2147483647,
        },
      });
      return tx.ingredientTypeL1.findUniqueOrThrow({
        where: { id: l1.id },
        include: {
          children: { orderBy: [{ sortOrder: "asc" }, { id: "asc" }] },
        },
      });
    });
    await logOperation(req, {
      action: "CREATE",
      entity: "IngredientTypeL1",
      entityId: row.id,
      description: `创建一级分类: ${row.name}（${row.domain}）`,
    });
    return created(row as IngredientTypeL1Like);
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      return conflict("同级分类名称或自动编号已存在，请重试");
    }
    logger.error({ err }, "POST /api/ingredient-types failed");
    return internalError("创建原材料分类失败");
  }
}
