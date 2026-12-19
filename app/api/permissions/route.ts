import { NextRequest } from "next/server";
import { prisma } from "@/lib/server/prisma";
import { internalError, paginated, success } from "@/lib/server/api-response";
import { permissionQuerySchema } from "@/lib/server/schemas/rbac";
import { validateQuery } from "@/lib/server/validate";
import { logger } from "@/lib/server/logger";

export async function GET(req: NextRequest) {
  try {
    const searchParams = new URL(req.url).searchParams;
    if (searchParams.get("all") === "1") {
      const rows = await prisma.permission.findMany({ orderBy: { id: "asc" } });
      return success(rows);
    }
    const validation = validateQuery(permissionQuerySchema, searchParams);
    if (!validation.success) return validation.response;
    const { page, pageSize } = validation.data;
    const [rows, totalItems] = await Promise.all([
      prisma.permission.findMany({
        orderBy: { id: "asc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      prisma.permission.count(),
    ]);
    return paginated(rows, { page, pageSize, totalItems, totalPages: Math.ceil(totalItems / pageSize) });
  } catch (err) {
    logger.error({ err }, "GET /api/permissions failed");
    return internalError("获取权限列表失败");
  }
}
