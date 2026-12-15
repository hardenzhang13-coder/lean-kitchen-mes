import { NextRequest } from "next/server";
import { prisma } from "@/lib/server/prisma";
import { logOperation } from "@/lib/server/api-auth";
import { created, internalError, paginated } from "@/lib/server/api-response";
import { logger } from "@/lib/server/logger";
import { paginationQuerySchema } from "@/lib/server/schemas/common";
import { createSupplierSchema } from "@/lib/server/schemas/supplier";
import { validateBody, validateQuery } from "@/lib/server/validate";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const validation = validateQuery(paginationQuerySchema, searchParams);
    if (!validation.success) return validation.response;

    const { page, pageSize } = validation.data;
    const skip = (page - 1) * pageSize;

    const [rows, totalItems] = await Promise.all([
      prisma.supplier.findMany({
        orderBy: { id: "asc" },
        skip,
        take: pageSize,
      }),
      prisma.supplier.count(),
    ]);

    const totalPages = Math.ceil(totalItems / pageSize);
    return paginated(rows, { page, pageSize, totalItems, totalPages });
  } catch (err) {
    logger.error({ err }, "获取供应商失败");
    return internalError("获取供应商失败");
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const validation = validateBody(createSupplierSchema, body);
    if (!validation.success) return validation.response;

    const { name, contact, phone, remark } = validation.data;
    const row = await prisma.supplier.create({
      data: { name, contact: contact || null, phone: phone || null, remark: remark || null },
    });
    await logOperation(req, { action: "CREATE", entity: "Supplier", entityId: row.id, description: `创建: ${row.name}` });
    return created(row);
  } catch (e: unknown) {
    logger.error({ err: e }, "创建供应商失败");
    return internalError("创建供应商失败");
  }
}
