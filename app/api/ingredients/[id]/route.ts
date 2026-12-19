import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/server/prisma";
import { logOperation } from "@/lib/server/api-auth";
import { success } from "@/lib/server/api-response";
import { IngredientServiceError, updateIngredientRecord } from "@/lib/server/ingredient-service";
import { serializeNetIngredient } from "@/lib/server/net-ingredient-utils";
import { guardrailFromServiceError, ingredientGuardrail } from "@/lib/server/guardrail";

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { searchParams } = new URL(req.url);
  const includeNetIngredients = searchParams.get("includeNetIngredients") === "true";

  const row = await prisma.ingredient.findFirst({
    where: { id: Number(id), deletedAt: null },
    include: {
      defaultSupplier: {
        select: { id: true, name: true },
      },
      ingredientTypeL1: true,
      ...(includeNetIngredients
        ? {
            netIngredients: {
              where: { deletedAt: null },
              orderBy: { id: "asc" as const },
            },
          }
        : {}),
    },
  });
  if (!row) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (!includeNetIngredients) return success(row);

  return success({
    ...row,
    netIngredients: row.netIngredients.map((item) =>
      serializeNetIngredient({
        ...item,
        sourceIngredient: { pricePerJin: row.pricePerJin },
      })
    ),
  });
}

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const body = await req.json();
    const row = await updateIngredientRecord(Number(id), body, (entry) => logOperation(req, entry));
    return success({ ...row, guardrail: ingredientGuardrail(row) });
  } catch (e: unknown) {
    if (e instanceof IngredientServiceError) {
      const guardrail = guardrailFromServiceError(e);
      return NextResponse.json(
        {
          success: false,
          error: e.message,
          code: e.code,
          issues: guardrail.issues,
          guardrail,
        },
        { status: e.status }
      );
    }
    return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 400 });
  }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  try {
    const row = await prisma.ingredient.findFirst({
      where: { id: Number(id), deletedAt: null },
    });
    if (!row) {
      return NextResponse.json({ error: "食材不存在或已删除" }, { status: 404 });
    }
    await prisma.ingredient.update({
      where: { id: Number(id) },
      data: { deletedAt: new Date() },
    });
    await logOperation(req, { action: "DELETE", entity: "Ingredient", entityId: Number(id), description: `删除食材: ${row.name}` });
    return NextResponse.json({ success: true });
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : String(e);
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
