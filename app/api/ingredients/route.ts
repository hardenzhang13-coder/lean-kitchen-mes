import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/server/prisma";
import { logOperation } from "@/lib/server/api-auth";
import { created, paginated, badRequest, internalError } from "@/lib/server/api-response";
import { createIngredientSchema, ingredientQuerySchema } from "@/lib/server/schemas/ingredient";
import { validateBody, validateQuery } from "@/lib/server/validate";
import { logger } from "@/lib/server/logger";
import { checkDuplicateName } from "@/lib/server/duplicate-check";
import { validateCategoryAssignment } from "@/lib/server/category-validate";
import { resolveAssignableL1 } from "@/lib/server/ingredient-type-utils";
import { ingredientKindLabel, typeDomainForKind } from "@/lib/shared/ingredient-type";
import { calcPricePerJin } from "@/lib/shared/spec-parser";
import { getJinFactors } from "@/lib/server/unit-factors";
import { nextCode } from "@/lib/shared/code-gen";
import { PURCHASE_ORDER_STATUS } from "@/lib/shared/purchase";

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
    const validation = validateBody(createIngredientSchema, body);
    if (!validation.success) return validation.response;

    const {
      name,
      alias,
      kind,
      seasoningType,
      typeL1Id,
      l2Code,
      l3Code,
      purchaseUnit,
      stockUnit,
      unitsPerPurchase,
      purchaseSpec,
      latestRefPrice,
      pricePerJin,
      yieldRate,
      season,
      storage,
      defaultSupplierId,
    } = validation.data;

    const dupCheck = await checkDuplicateName(name);
    if (dupCheck.exists) {
      return NextResponse.json({ error: "食材名称已存在" }, { status: 400 });
    }

    // 食材（food）必须挂二级分类；调味品/香料归类走类型字典，分类恒为 null
    const finalL2Code = kind === "food" ? l2Code?.trim() || null : null;
    const finalL3Code = kind === "food" ? l3Code?.trim() || null : null;
    if (kind === "food" && !finalL2Code) {
      return badRequest("食材必须选择二级分类");
    }
    // 分类归属校验（仅食材域）：三级须为二级子级
    if (kind === "food") {
      const categoryCheck = await validateCategoryAssignment(finalL2Code, finalL3Code, "food");
      if (!categoryCheck.ok) {
        return badRequest(categoryCheck.error ?? "分类不合法");
      }
    }
    // 类型查表校验（zod 只做形态校验，真源是类型字典；可空 = 未设置，转化时再拦截）
    const typeDomain = typeDomainForKind(kind);
    let finalSeasoningType: string | null = null;
    let finalTypeL1Id: number | null = null;
    if (typeDomain) {
      if (!typeL1Id) return badRequest("调味品/香料必须选择一级分类");
      const resolved = await resolveAssignableL1(typeDomain, typeL1Id);
      if (!resolved.ok) return badRequest(resolved.error);
      finalTypeL1Id = resolved.row.id;
      finalSeasoningType = resolved.row.name;
    } else if (seasoningType) {
      return badRequest("食材不能设置调味品/香料分类");
    }
    const prefix = kind === "seasoning" ? "SEA" : kind === "spice" ? "SPI" : "ING";

    const last = await prisma.ingredient.findFirst({
      where: { code: { startsWith: `${prefix}-` } },
      orderBy: { code: "desc" },
      select: { code: true },
    });
    const code = nextCode(prefix, last?.code);
    // 用户未传 pricePerJin 时，按采购规格自动换算；换算不出则为 null（留待手动填写）
    // 换算系数来自单位字典（克/斤换算随字典维护，见 lib/server/unit-factors.ts）
    const jinFactors = await getJinFactors();
    const finalPricePerJin =
      pricePerJin ?? calcPricePerJin(latestRefPrice ?? null, purchaseSpec ?? "", jinFactors, purchaseUnit);

    const row = await prisma.ingredient.create({
      data: {
        code,
        name,
        alias: alias ?? null,
        kind,
        l2Code: finalL2Code,
        l3Code: finalL3Code,
        seasoningType: finalSeasoningType,
        ingredientTypeL1Id: finalTypeL1Id,
        purchaseUnit: purchaseUnit ?? null,
        stockUnit: stockUnit ?? null,
        unitsPerPurchase: unitsPerPurchase ?? 1,
        purchaseSpec: purchaseSpec ?? null,
        latestRefPrice: latestRefPrice ?? null,
        pricePerJin: finalPricePerJin,
        yieldRate: yieldRate ?? null,
        defaultSupplierId: defaultSupplierId ?? null,
        season: season ?? "四季",
        storage: storage ?? "常温",
      },
      include: {
        ingredientTypeL1: true,
      },
    });
    await logOperation(req, {
      action: "CREATE",
      entity: "Ingredient",
      entityId: row.id,
      description: `创建${ingredientKindLabel(row.kind)}: ${row.name}`,
    });
    return created(row);
  } catch (err) {
    logger.error({ err }, "POST /api/ingredients failed");
    return internalError("创建食材失败");
  }
}
