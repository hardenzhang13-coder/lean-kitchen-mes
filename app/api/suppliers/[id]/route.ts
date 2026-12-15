import { NextRequest } from "next/server";
import { prisma } from "@/lib/server/prisma";
import { logOperation } from "@/lib/server/api-auth";
import { badRequest, internalError, notFound, success } from "@/lib/server/api-response";
import { logger } from "@/lib/server/logger";
import { updateSupplierSchema } from "@/lib/server/schemas/supplier";
import { validateBody } from "@/lib/server/validate";

function parseSupplierId(value: string): number | null {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supplierId = parseSupplierId(id);
  if (!supplierId) return badRequest("供应商 ID 无效");
  try {
    const row = await prisma.supplier.findUnique({ where: { id: supplierId } });
    if (!row) return notFound("供应商不存在");
    return success(row);
  } catch (err) {
    logger.error({ err }, "获取供应商详情失败");
    return internalError("获取供应商详情失败");
  }
}

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const supplierId = parseSupplierId(id);
    if (!supplierId) return badRequest("供应商 ID 无效");
    const body = await req.json();
    const validation = validateBody(updateSupplierSchema, body);
    if (!validation.success) return validation.response;

    const existing = await prisma.supplier.findUnique({ where: { id: supplierId } });
    if (!existing) return notFound("供应商不存在");

    const { name, contact, phone, remark } = validation.data;
    const row = await prisma.supplier.update({
      where: { id: supplierId },
      data: {
        ...(name !== undefined ? { name } : {}),
        ...(contact !== undefined ? { contact: contact || null } : {}),
        ...(phone !== undefined ? { phone: phone || null } : {}),
        ...(remark !== undefined ? { remark: remark || null } : {}),
      },
    });
    await logOperation(req, { action: "UPDATE", entity: "Supplier", entityId: row.id, description: `更新: ${row.name}` });
    return success(row);
  } catch (e: unknown) {
    logger.error({ err: e }, "更新供应商失败");
    return internalError("更新供应商失败");
  }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supplierId = parseSupplierId(id);
  if (!supplierId) return badRequest("供应商 ID 无效");
  try {
    const row = await prisma.supplier.findUnique({ where: { id: supplierId } });
    if (!row) return notFound("供应商不存在");
    await prisma.supplier.delete({ where: { id: supplierId } });
    await logOperation(req, { action: "DELETE", entity: "Supplier", entityId: supplierId, description: `删除: ${row.name}` });
    return success(true);
  } catch (e: unknown) {
    logger.error({ err: e }, "删除供应商失败");
    return internalError("删除供应商失败");
  }
}
