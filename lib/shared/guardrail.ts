export type GuardrailLevel = "red" | "yellow" | "green";

export interface GuardrailIssue {
  path: string;
  message: string;
  allowed?: (string | number)[];
}

export interface GuardrailWarning {
  code: string;
  path?: string;
  message: string;
}

export interface GuardrailResult {
  level: GuardrailLevel;
  ok: boolean;
  issues: GuardrailIssue[];
  warnings: GuardrailWarning[];
}

export function redGuardrail(issues: GuardrailIssue[]): GuardrailResult {
  return { level: "red", ok: false, issues, warnings: [] };
}

export function greenGuardrail(warnings: GuardrailWarning[] = []): GuardrailResult {
  return {
    level: warnings.length > 0 ? "yellow" : "green",
    ok: true,
    issues: [],
    warnings,
  };
}
