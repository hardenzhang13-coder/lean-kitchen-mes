import type { z } from "zod";
import {
  greenGuardrail,
  redGuardrail,
  type GuardrailResult,
  type GuardrailWarning,
} from "@/lib/shared/guardrail";
import { issuesFromZodError, type ValidationIssue } from "@/lib/server/validation-issues";
import type { IngredientServiceError } from "@/lib/server/ingredient-service";

export function guardrailFromZodError(error: z.ZodError): GuardrailResult {
  return redGuardrail(issuesFromZodError(error));
}

export function guardrailFromServiceError(error: IngredientServiceError): GuardrailResult {
  const issues: ValidationIssue[] = error.issues?.length
    ? error.issues
    : [{ path: error.field ?? "root", message: error.message }];
  return redGuardrail(issues);
}

interface IngredientGuardrailInput {
  yieldRate?: unknown;
  latestRefPrice?: unknown;
  pricePerJin?: unknown;
}

function toFiniteNumber(value: unknown): number | null {
  if (value == null) return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

export function ingredientGuardrail(input: IngredientGuardrailInput | null | undefined): GuardrailResult {
  if (!input) return greenGuardrail();
  const warnings: GuardrailWarning[] = [];
  const yieldRate = toFiniteNumber(input.yieldRate);
  const latestRefPrice = toFiniteNumber(input.latestRefPrice);
  const pricePerJin = toFiniteNumber(input.pricePerJin);

  if (yieldRate != null && yieldRate > 100) {
    warnings.push({
      code: "HIGH_YIELD_RATE",
      path: "yieldRate",
      message: "出成率超过 100%，请确认是否为上浆、挂糊等合理工艺。",
    });
  }
  if (latestRefPrice != null && pricePerJin == null) {
    warnings.push({
      code: "PRICE_PER_JIN_UNAVAILABLE",
      path: "purchaseSpec",
      message: "已填写参考价，但采购规格无法换算每斤价，请人工核对。",
    });
  }

  return greenGuardrail(warnings);
}
