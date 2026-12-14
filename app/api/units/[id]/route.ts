import { NextRequest } from "next/server";
import { prisma } from "@/lib/server/prisma";
import { logOperation } from "@/lib/server/api-auth";
import { badRequest, error, HTTP_STATUS, internalError, notFound, success } from "@/lib/server/api-response";
import { logger } from "@/lib/server/logger";
import { updateUnitSchema } from "@/lib/server/schemas/unit";
import { validateBody } from "@/lib/server/validate";
import { countUnitReferences } from "@/lib/server/unit-references";

function parseUnitId(value: string): number | null {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const unitId = parseUnitId(id);
  if (!unitId) return badRequest("单位 ID 无效");
  try {
    const row = await prisma.unit.findUnique({ where: { id: unitId } });
    if (!row) return notFound("单位不存在");
    return success(row);
  } catch (err) {
    logger.error({ err }, "获取单位详情失败");
    return internalError("获取单位详情失败");
  }
}

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const unitId = parseUnitId(id);
    if (!unitId) return badRequest("单位 ID 无效");
    const body = await req.json();
    const validation = validateBody(updateUnitSchema, body);
    if (!validation.success) return validation.response;

    const existing = await prisma.unit.findUnique({ where: { id: unitId } });
    if (!existing) return notFound("单位不存在");

    const { name, category, gramsPerUnit, isActive } = validation.data;

    // 重量类必须带换算克数（仅当本次请求改动了相关字段时校验）
    const nextCategory = category ?? existing.category;
    const nextGrams = gramsPerUnit !== undefined ? gramsPerUnit : Number(existing.gramsPerUnit);
    if (nextCategory === "weight" && (!nextGrams || nextGrams <= 0)) {
      return badRequest("重量类单位必须填写换算克数（1 单位合多少克）");
    }

    // 改名会使存量业务数据语义漂移：被引用的单位禁止改名
    if (name && name !== existing.name) {
      const refs = await countUnitReferences(existing.name);
      if (refs.total > 0) {
        return error(
          `该单位已被 ${refs.total} 条业务数据引用，不可改名；如不再使用请停用`,
          HTTP_STATUS.BAD_REQUEST,
          undefined,
          refs.byEntity
        );
      }
    }

    const row = await prisma.unit.update({
      where: { id: unitId },
      data: {
        ...(name !== undefined ? { name } : {}),
        ...(category !== undefined ? { category } : {}),
        ...(gramsPerUnit !== undefined ? { gramsPerUnit } : {}),
        ...(isActive !== undefined ? { isActive } : {}),
      },
    });
    await logOperation(req, { action: "UPDATE", entity: "Unit", entityId: row.id, description: `更新: ${row.name}` });
    return success(row);
  } catch (e: unknown) {
    logger.error({ err: e }, "更新单位失败");
    return internalError("更新单位失败");
  }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const unitId = parseUnitId(id);
  if (!unitId) return badRequest("单位 ID 无效");
  try {
    const row = await prisma.unit.findUnique({ where: { id: unitId } });
    if (!row) return notFound("单位不存在");

    // 被业务数据引用的单位禁止物理删除，引导停用
    const refs = await countUnitReferences(row.name);
    if (refs.total > 0) {
      return error(
        `该单位已被 ${refs.total} 条业务数据引用，不可删除；如不再使用请停用`,
        HTTP_STATUS.BAD_REQUEST,
        undefined,
        refs.byEntity
      );
    }

    await prisma.unit.delete({ where: { id: unitId } });
    await logOperation(req, { action: "DELETE", entity: "Unit", entityId: unitId, description: `删除: ${row.name}` });
    return success(true);
  } catch (e: unknown) {
    logger.error({ err: e }, "删除单位失败");
    return internalError("删除单位失败");
  }
}
