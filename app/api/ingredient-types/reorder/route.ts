import { NextRequest } from "next/server";

import { prisma } from "@/lib/server/prisma";
import { logOperation } from "@/lib/server/api-auth";
import { badRequest, internalError, success } from "@/lib/server/api-response";
import { reorderIngredientTypesSchema } from "@/lib/server/schemas/ingredient-type";
import { validateBody } from "@/lib/server/validate";
import { logger } from "@/lib/server/logger";

export async function PUT(req: NextRequest) {
  try {
    const body: unknown = await req.json();
    const validation = validateBody(reorderIngredientTypesSchema, body);
    if (!validation.success) return validation.response;
    const { domain, parentId, ids } = validation.data;

    if (parentId == null) {
      const rows = await prisma.ingredientTypeL1.findMany({
        where: { id: { in: ids } },
        select: { id: true, domain: true },
      });
      if (
        rows.length !== ids.length ||
        rows.some((row) => row.domain !== domain)
      ) {
        return badRequest("排序数据包含不存在或跨域的一级分类");
      }
      await prisma.$transaction(
        ids.map((id, index) =>
          prisma.ingredientTypeL1.update({
            where: { id },
            data: { sortOrder: index + 1 },
          })
        )
      );
    } else {
      const parent = await prisma.ingredientTypeL1.findUnique({
        where: { id: parentId },
        select: { domain: true },
      });
      if (!parent || parent.domain !== domain) {
        return badRequest("所属一级分类不存在或分类域不匹配");
      }
      const rows = await prisma.ingredientTypeL2.findMany({
        where: { id: { in: ids } },
        select: { id: true, parentId: true, isSystem: true },
      });
      if (
        rows.length !== ids.length ||
        rows.some((row) => row.parentId !== parentId || row.isSystem)
      ) {
        return badRequest("排序数据包含不存在、跨父级或系统分类");
      }
      await prisma.$transaction(
        ids.map((id, index) =>
          prisma.ingredientTypeL2.update({
            where: { id },
            data: { sortOrder: index + 1 },
          })
        )
      );
    }

    await logOperation(req, {
      action: "UPDATE",
      entity: parentId == null ? "IngredientTypeL1" : "IngredientTypeL2",
      description: `调整${domain === "seasoning" ? "调味品" : "香料"}分类顺序`,
    });
    return success({ success: true });
  } catch (err) {
    logger.error({ err }, "PUT /api/ingredient-types/reorder failed");
    return internalError("调整分类顺序失败");
  }
}
