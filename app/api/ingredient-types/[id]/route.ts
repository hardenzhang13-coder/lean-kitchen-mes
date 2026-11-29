import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";

import { prisma } from "@/lib/server/prisma";
import { logOperation } from "@/lib/server/api-auth";
import { success, notFound, conflict } from "@/lib/server/api-response";
import { updateIngredientTypeSchema } from "@/lib/server/schemas/ingredient-type";
import { validateBody } from "@/lib/server/validate";
import { getErrorMessage } from "@/lib/shared/error-utils";
import { logger } from "@/lib/server/logger";

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const body = await req.json();
    const validation = validateBody(updateIngredientTypeSchema, body);
    if (!validation.success) return validation.response;

    const existing = await prisma.ingredientTypeDict.findUnique({ where: { id: Number(id) } });
    if (!existing) return notFound("类型不存在");

    const { name, description, isActive } = validation.data;
    const renamed = name !== undefined && name !== existing.name;
    // 业务表存的是类型名字符串，与字典弱引用：改名必须在同一事务内级联
    // （name 全表唯一，无需按域过滤）；产物类型继承自来源，随来源一并改
    const { row, syncedIngredientCount, syncedProductCount } = await prisma.$transaction(async (tx) => {
      const updated = await tx.ingredientTypeDict.update({
        where: { id: Number(id) },
        data: {
          ...(name !== undefined ? { name } : {}),
          ...(description !== undefined ? { description: description || null } : {}),
          ...(isActive !== undefined ? { isActive } : {}),
        },
      });
      let syncedIngredients = 0;
      let syncedProducts = 0;
      if (renamed && name) {
        const ingredients = await tx.ingredient.updateMany({
          where: { seasoningType: existing.name },
          data: { seasoningType: name },
        });
        const products = await tx.seasoningProduct.updateMany({
          where: { productType: existing.name },
          data: { productType: name },
        });
        syncedIngredients = ingredients.count;
        syncedProducts = products.count;
      }
      return { row: updated, syncedIngredientCount: syncedIngredients, syncedProductCount: syncedProducts };
    });
    await logOperation(req, {
      action: "UPDATE",
      entity: "IngredientTypeDict",
      entityId: row.id,
      description:
        `更新原材料类型: ${row.name}` +
        (renamed ? `（名称 ${existing.name} → ${row.name}）` : "") +
        (syncedIngredientCount > 0 ? `；级联更新 ${syncedIngredientCount} 个原材料` : "") +
        (syncedProductCount > 0 ? `；级联更新 ${syncedProductCount} 个产物` : ""),
    });
    return success(row);
  } catch (e: unknown) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      return conflict("该类型名称已存在");
    }
    logger.error({ err: e }, "PUT /api/ingredient-types/[id] failed");
    return NextResponse.json({ error: getErrorMessage(e) }, { status: 400 });
  }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  try {
    const row = await prisma.ingredientTypeDict.findUnique({ where: { id: Number(id) } });
    if (!row) return notFound("类型不存在");

    // 引用保护：被原材料或产物引用时禁止删除，引导停用
    const [ingredientCount, productCount] = await Promise.all([
      prisma.ingredient.count({ where: { seasoningType: row.name, deletedAt: null } }),
      prisma.seasoningProduct.count({ where: { productType: row.name, deletedAt: null } }),
    ]);
    if (ingredientCount > 0 || productCount > 0) {
      return conflict(
        `该类型已被 ${ingredientCount} 个原材料、${productCount} 个产物引用，不可删除；如不再使用请改为停用`
      );
    }

    await prisma.ingredientTypeDict.delete({ where: { id: Number(id) } });
    await logOperation(req, { action: "DELETE", entity: "IngredientTypeDict", entityId: Number(id), description: `删除原材料类型: ${row.name}` });
    return NextResponse.json({ success: true });
  } catch (e: unknown) {
    logger.error({ err: e }, "DELETE /api/ingredient-types/[id] failed");
    return NextResponse.json({ error: getErrorMessage(e) }, { status: 400 });
  }
}
