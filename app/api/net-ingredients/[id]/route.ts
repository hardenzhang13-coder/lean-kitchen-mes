import { NextRequest } from "next/server";
import { prisma } from "@/lib/server/prisma";
import { logOperation } from "@/lib/server/api-auth";
import { success, badRequest, notFound, internalError, conflict } from "@/lib/server/api-response";
import { updateNetIngredientSchema } from "@/lib/server/schemas/net-ingredient";
import { validatePortionForUpdate } from "@/lib/server/portion-profile-utils";
import { validateCategoryAssignment } from "@/lib/server/category-validate";
import { validateBody } from "@/lib/server/validate";
import { calculateUnitPrice, serializeNetIngredient } from "@/lib/server/net-ingredient-utils";
import { syncBomAmountsForNetIngredient } from "@/lib/server/bom-package-sync";
import {
  BomSyncConflictError,
  recalcIncompleteDocumentsForNetIngredient,
} from "@/lib/server/incomplete-document-recalc";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const row = await prisma.netIngredient.findFirst({
      where: { id: Number(id), deletedAt: null },
      include: {
        sourceIngredient: {
          select: { id: true, name: true, pricePerJin: true },
        },
      },
    });
    if (!row) return notFound("净料不存在或已删除");
    return success(serializeNetIngredient(row));
  } catch {
    return internalError("获取净料失败");
  }
}

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const netIngredientId = Number(id);
    const body = await req.json();
    const validation = validateBody(updateNetIngredientSchema, body);
    if (!validation.success) return validation.response;

    const {
      name,
      sourceIngredientId,
      packageSpec,
      packageMaterial,
      packageSize,
      processingFeePerJin,
      yieldRate,
      grossMarginRate,
      l2Code,
      l3Code,
      portion,
    } = validation.data;

    const result = await prisma.$transaction(
      async (tx) => {
        const existing = await tx.netIngredient.findFirst({
          where: { id: netIngredientId, deletedAt: null },
        });
        if (!existing) throw new Error("净料不存在或已删除");

        // 份量须命中份量档案（portion_profiles）；允许保持现值不变
        if (typeof portion === "string") {
          const portionError = await validatePortionForUpdate(portion, existing.portion, tx);
          if (portionError) throw new Error(portionError);
        }

        if (!name?.trim() || !l2Code?.trim()) {
          throw new Error("名称和二级分类不能为空");
        }

        // 三级分类：显式传 null 清空；不传且二级未变时保持原值；二级变更时旧三级自动失效清空
        const finalL3Code =
          l3Code !== undefined
            ? l3Code?.trim() || null
            : l2Code.trim() !== existing.l2Code
              ? null
              : existing.l3Code;
        const categoryCheck = await validateCategoryAssignment(
          l2Code.trim(),
          finalL3Code,
          "food"
        );
        if (!categoryCheck.ok) throw new Error(categoryCheck.error ?? "分类不合法");

        if (!sourceIngredientId) throw new Error("必须选择来源原料");

        const existingPackageSpec =
          existing.packageSpec != null ? Number(existing.packageSpec) : null;
        const finalPackageSpec = packageSpec ?? existingPackageSpec;
        if (!finalPackageSpec || finalPackageSpec <= 0) {
          throw new Error("必须填写包装规格（g）");
        }
        const finalSourceIngredientId = Number(sourceIngredientId);

        const yieldRateNum = Number(yieldRate ?? existing.yieldRate);
        if (!yieldRateNum || yieldRateNum <= 0 || yieldRateNum > 500) {
          throw new Error("出成率必须在 0.01-500 之间（上浆/挂糊类可超过 100）");
        }

        const finalFee = processingFeePerJin ?? existing.processingFeePerJin ?? null;
        const finalMargin =
          grossMarginRate === undefined
            ? Number(existing.grossMarginRate ?? 0)
            : grossMarginRate ?? 0;

        const specChanged = finalPackageSpec !== existingPackageSpec;
        const yieldChanged = yieldRateNum !== Number(existing.yieldRate);
        const sourceChanged = finalSourceIngredientId !== existing.sourceIngredientId;
        const costChanged =
          specChanged ||
          yieldChanged ||
          sourceChanged ||
          Number(finalFee ?? 0) !== Number(existing.processingFeePerJin ?? 0) ||
          finalMargin !== Number(existing.grossMarginRate ?? 0);

        const calculated = await calculateUnitPrice(
          finalSourceIngredientId,
          yieldRateNum,
          tx
        );
        if (calculated == null) {
          throw new Error("来源原料缺少每斤单价，无法计算净料单价");
        }

        const row = await tx.netIngredient.update({
          where: { id: netIngredientId },
          data: {
            name: name.trim(),
            sourceIngredientId: finalSourceIngredientId,
            packageSpec: finalPackageSpec,
            packageMaterial:
              packageMaterial === undefined
                ? existing.packageMaterial
                : packageMaterial?.trim() || "密封袋",
            packageSize:
              packageSize === undefined
                ? existing.packageSize
                : packageSize?.trim() || "50cm×40cm",
            processingFeePerJin: finalFee,
            yieldRate: yieldRateNum,
            ...(portion !== undefined ? { portion } : {}),
            unitPrice: calculated,
            grossMarginRate: finalMargin,
            unit: "g",
            l2Code: l2Code.trim(),
            l3Code: finalL3Code,
            storage: "冷藏",
          },
          include: {
            sourceIngredient: {
              select: { id: true, name: true, pricePerJin: true },
            },
          },
        });

        let sync: Awaited<ReturnType<typeof syncBomAmountsForNetIngredient>> | null = null;
        let recalc: Awaited<
          ReturnType<typeof recalcIncompleteDocumentsForNetIngredient>
        > | null = null;

        if (costChanged) {
          sync = await syncBomAmountsForNetIngredient(tx, row.id, finalPackageSpec);
        }
        if (specChanged || yieldChanged || sourceChanged) {
          recalc = await recalcIncompleteDocumentsForNetIngredient(tx, row.id);
        }

        return {
          row,
          oldPackageSpec: existingPackageSpec,
          sync,
          recalc,
        };
      },
      { timeout: 60_000, maxWait: 10_000 }
    );

    const { row, oldPackageSpec, sync, recalc } = result;
    const syncParts: string[] = [];
    if (sync) {
      syncParts.push(
        `联动 BOM ${sync.netRows + sync.minorRows} 行 / ${sync.dishIds.length} 道菜品`
      );
    }
    if (recalc) {
      syncParts.push(
        `重建排程 ${recalc.scheduleIds.length} 张、生产计划 ${recalc.planIds.length} 张`
      );
    }

    await logOperation(req, {
      action: "UPDATE",
      entity: "NetIngredient",
      entityId: row.id,
      description:
        `更新净料: ${row.name || row.code}` +
        `；封装规格 ${oldPackageSpec ?? "—"} → ${row.packageSpec}g` +
        (syncParts.length > 0 ? `；${syncParts.join("；")}` : ""),
    });

    return success({
      ...serializeNetIngredient(row),
      sync: {
        updatedBomRows: sync ? sync.netRows + sync.minorRows : 0,
        affectedDishCount: sync?.dishIds.length ?? 0,
        rebuiltScheduleIds: recalc?.scheduleIds ?? [],
        rebuiltPlanIds: recalc?.planIds ?? [],
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (err instanceof BomSyncConflictError) return conflict(message);
    if (message === "净料不存在或已删除") return notFound(message);
    return badRequest(message || "更新净料失败");
  }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;

    const existing = await prisma.netIngredient.findFirst({
      where: { id: Number(id), deletedAt: null },
    });
    if (!existing) return notFound("净料不存在或已删除");

    const totalUsage = await prisma.dishNetDetail.count({
      where: { netIngId: Number(id) },
    });
    if (totalUsage > 0) {
      return badRequest(`该食材已被 ${totalUsage} 道菜品引用，无法删除`);
    }

    await prisma.netIngredient.update({
      where: { id: Number(id) },
      data: { deletedAt: new Date() },
    });

    await logOperation(req, {
      action: "DELETE",
      entity: "NetIngredient",
      entityId: Number(id),
      description: `删除净料: ${existing.name || existing.code}`,
    });

    return success({ success: true });
  } catch {
    return internalError("删除净料失败");
  }
}
