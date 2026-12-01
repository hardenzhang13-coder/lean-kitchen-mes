import { NextRequest } from "next/server";
import { Prisma } from "@prisma/client";

import { prisma } from "@/lib/server/prisma";
import { logOperation } from "@/lib/server/api-auth";
import {
  badRequest,
  conflict,
  internalError,
  notFound,
  success,
} from "@/lib/server/api-response";
import { updateIngredientTypeSchema } from "@/lib/server/schemas/ingredient-type";
import { validateBody } from "@/lib/server/validate";
import { logger } from "@/lib/server/logger";
import { nextIngredientTypeL2Code } from "@/lib/server/ingredient-type-code";

type CategoryLevel = "l1" | "l2";

async function findType(id: number): Promise<
  | {
      level: CategoryLevel;
      row: {
        id: number;
        name: string;
        description: string | null;
        isActive: boolean;
        parentId?: number;
        isSystem?: boolean;
        domain?: string;
        parent?: { id: number; code: string; name: string; domain: string; isActive: boolean };
      };
    }
  | null
> {
  const l1 = await prisma.ingredientTypeL1.findUnique({ where: { id } });
  if (l1) return { level: "l1", row: l1 };
  const l2 = await prisma.ingredientTypeL2.findUnique({
    where: { id },
    include: {
      parent: {
        select: { id: true, code: true, name: true, domain: true, isActive: true },
      },
    },
  });
  return l2 ? { level: "l2", row: l2 } : null;
}

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const typeId = Number(id);
    const body: unknown = await req.json();
    const validation = validateBody(updateIngredientTypeSchema, body);
    if (!validation.success) return validation.response;
    const { parentId, name, description, isActive } = validation.data;

    const found = await findType(typeId);
    if (!found) return notFound("分类不存在");
    if (found.level === "l1") {
      if (parentId !== undefined) {
        return badRequest("一级分类不能设置所属上级");
      }
      const l1 = found.row;
      const result = await prisma.$transaction(async (tx) => {
        await tx.ingredientTypeL1.update({
          where: { id: typeId },
          data: {
            ...(name !== undefined ? { name } : {}),
            ...(description !== undefined ? { description: description || null } : {}),
            ...(isActive !== undefined ? { isActive } : {}),
          },
        });
        if (isActive === false && l1.isActive) {
          await tx.ingredientTypeL2.updateMany({
            where: { parentId: typeId },
            data: { isActive: false },
          });
        }
        if (name !== undefined && name !== l1.name) {
          await tx.ingredient.updateMany({
            where: { ingredientTypeL1Id: typeId },
            data: { seasoningType: name },
          });
        }
        return tx.ingredientTypeL1.findUniqueOrThrow({
          where: { id: typeId },
          include: {
            children: { orderBy: [{ sortOrder: "asc" }, { id: "asc" }] },
          },
        });
      });
      await logOperation(req, {
        action: "UPDATE",
        entity: "IngredientTypeL1",
        entityId: typeId,
        description:
          `更新一级分类: ${result.name}` +
          (isActive === false ? "；已同步停用全部二级分类" : ""),
      });
      return success(result);
    }

    const l2 = found.row;
    if (l2.isSystem) {
      return badRequest("系统「未细分」分类不可编辑，仅随一级分类删除");
    }
    const finalParentId = parentId ?? l2.parentId!;
    const parent =
      finalParentId === l2.parentId
        ? l2.parent!
        : await prisma.ingredientTypeL1.findUnique({
            where: { id: finalParentId },
            select: { id: true, code: true, name: true, domain: true, isActive: true },
          });
    if (!parent || parent.domain !== l2.parent!.domain) {
      return badRequest("所属一级分类不存在或不可跨分类域移动");
    }
    if ((isActive ?? l2.isActive) && !parent.isActive) {
      return badRequest("所属一级分类已停用，请先启用一级分类");
    }
    const finalName = name ?? l2.name;
    const renamed = finalName !== l2.name;
    const reparented = finalParentId !== l2.parentId;
    if (reparented) {
      const referencedProductCount = await prisma.seasoningProduct.count({
        where: { productTypeId: typeId, deletedAt: null },
      });
      if (referencedProductCount > 0) {
        return badRequest(
          `该二级分类已被 ${referencedProductCount} 个产物引用，不能更换所属一级分类；请先调整相关产物`
        );
      }
    }
    const nextCode = reparented
      ? await nextIngredientTypeL2Code(finalParentId, parent.code)
      : null;

    const result = await prisma.$transaction(async (tx) => {
      const row = await tx.ingredientTypeL2.update({
        where: { id: typeId },
        data: {
          ...(name !== undefined ? { name } : {}),
          ...(description !== undefined ? { description: description || null } : {}),
          ...(isActive !== undefined ? { isActive } : {}),
          ...(reparented ? { parentId: finalParentId } : {}),
          ...(nextCode ? { code: nextCode } : {}),
        },
      });
      if (renamed) {
        await tx.seasoningProduct.updateMany({
          where: { productTypeId: typeId },
          data: { productType: finalName },
        });
      }
      return row;
    });

    const productCount = await prisma.seasoningProduct.count({
        where: { productTypeId: typeId, deletedAt: null },
      });
    await logOperation(req, {
      action: "UPDATE",
      entity: "IngredientTypeL2",
      entityId: typeId,
      description:
        `更新二级分类: ${parent.name} / ${result.name}` +
        (reparented ? `；更换一级分类，影响 ${productCount} 个产物` : ""),
    });
    return success(result);
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      return conflict("同级分类名称或分类编号已存在");
    }
    logger.error({ err }, "PUT /api/ingredient-types/[id] failed");
    return internalError("更新原材料分类失败");
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const typeId = Number(id);
    const found = await findType(typeId);
    if (!found) return notFound("分类不存在");

    if (found.level === "l1") {
      const children = await prisma.ingredientTypeL2.findMany({
        where: { parentId: typeId },
        select: { id: true },
      });
      const childIds = children.map((row) => row.id);
      const [ingredientCount, productCount] = await Promise.all([
        prisma.ingredient.count({
          where: { ingredientTypeL1Id: typeId, deletedAt: null },
        }),
        prisma.seasoningProduct.count({
          where: { productTypeId: { in: childIds }, deletedAt: null },
        }),
      ]);
      if (ingredientCount > 0 || productCount > 0) {
        return conflict(
          `该一级分类及其二级分类已被 ${ingredientCount} 个原料、${productCount} 个产物引用，不可删除；如不再使用请改为停用`
        );
      }
      await prisma.ingredientTypeL1.delete({ where: { id: typeId } });
      await logOperation(req, {
        action: "DELETE",
        entity: "IngredientTypeL1",
        entityId: typeId,
        description: `删除一级分类及 ${childIds.length} 个二级分类: ${found.row.name}`,
      });
      return success({ success: true });
    }

    if (found.row.isSystem) {
      return badRequest("系统「未细分」分类不可单独删除，仅随一级分类删除");
    }
    const productCount = await prisma.seasoningProduct.count({
        where: { productTypeId: typeId, deletedAt: null },
      });
    if (productCount > 0) {
      return conflict(
        `该二级分类已被 ${productCount} 个产物引用，不可删除；如不再使用请改为停用`
      );
    }
    await prisma.ingredientTypeL2.delete({ where: { id: typeId } });
    await logOperation(req, {
      action: "DELETE",
      entity: "IngredientTypeL2",
      entityId: typeId,
      description: `删除二级分类: ${found.row.parent?.name ?? ""} / ${found.row.name}`,
    });
    return success({ success: true });
  } catch (err) {
    logger.error({ err }, "DELETE /api/ingredient-types/[id] failed");
    return internalError("删除原材料分类失败");
  }
}
