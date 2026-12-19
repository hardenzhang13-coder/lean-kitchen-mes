import { NextRequest, NextResponse } from "next/server";
import { logOperation } from "@/lib/server/api-auth";
import { badRequest, error, internalError, success, unauthorized } from "@/lib/server/api-response";
import { purchaseOrderExportQuerySchema } from "@/lib/server/schemas/purchase-order";
import { validateQuery } from "@/lib/server/validate";
import { buildPurchaseOrderExport } from "@/lib/server/purchase-export";
import { logger } from "@/lib/server/logger";
import { getUserFromRequest } from "@/lib/server/api-auth";
import { assertStoreAccess, AuthorizationError, getStoreScopeFilter } from "@/lib/server/authorization";

export async function GET(req: NextRequest) {
  try {
    const validation = validateQuery(purchaseOrderExportQuerySchema, req.nextUrl.searchParams);
    if (!validation.success) return validation.response;
    const user = getUserFromRequest(req);
    if (!user) return unauthorized();
    if (validation.data.storeId) {
      await assertStoreAccess(user.userId, validation.data.storeId);
    }
    const scope = validation.data.storeId ? {} : await getStoreScopeFilter(user.userId);
    const result = await buildPurchaseOrderExport(validation.data, scope.storeId?.in);
    if (result.isPreview) {
      return success({
        headers: result.headers,
        rows: result.data,
        rowCount: result.rowCount,
        totalAmount: result.totalAmount,
        filename: result.filename,
      });
    }
    await logOperation(req, {
      action: "EXPORT",
      entity: "PurchaseOrder",
      description: `导出${result.filename}，共 ${result.rowCount} 条`,
    });
    return new NextResponse(result.csv, {
      headers: {
        "Content-Type": "text/csv;charset=utf-8;",
        "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(result.filename)}`,
      },
    });
  } catch (err) {
    if (err instanceof AuthorizationError) return error(err.message, err.status);
    if (err instanceof Error && err.message === "类别参数包含非法值") return badRequest(err.message);
    logger.error({ err }, "GET /api/purchase-orders/export failed");
    return internalError("导出采购数据失败");
  }
}
