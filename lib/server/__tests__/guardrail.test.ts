import { z } from "zod";
import { IngredientServiceError } from "@/lib/server/ingredient-service";
import {
  guardrailFromServiceError,
  guardrailFromZodError,
  ingredientGuardrail,
} from "@/lib/server/guardrail";

describe("guardrail", () => {
  it("zod 错误统一映射为红灯并保留全部字段路径", () => {
    const schema = z.object({ name: z.string().min(1), yieldRate: z.number().max(500) });
    const parsed = schema.safeParse({ name: "", yieldRate: 600 });
    if (parsed.success) throw new Error("expected validation failure");

    const result = guardrailFromZodError(parsed.error);

    expect(result.level).toBe("red");
    expect(result.ok).toBe(false);
    expect(result.issues.map((issue) => issue.path)).toEqual(["name", "yieldRate"]);
  });

  it("业务服务错误统一映射为红灯", () => {
    const result = guardrailFromServiceError(
      new IngredientServiceError("二级分类不存在", 400, "INVALID_CATEGORY", "l2Code")
    );

    expect(result).toEqual({
      level: "red",
      ok: false,
      issues: [{ path: "l2Code", message: "二级分类不存在" }],
      warnings: [],
    });
  });

  it("合法但少见的高出成率返回黄灯且不拦截", () => {
    const result = ingredientGuardrail({ yieldRate: 120 });

    expect(result.level).toBe("yellow");
    expect(result.ok).toBe(true);
    expect(result.warnings).toEqual([
      expect.objectContaining({ code: "HIGH_YIELD_RATE", path: "yieldRate" }),
    ]);
  });

  it("参考价无法换算每斤价时返回黄灯", () => {
    const result = ingredientGuardrail({ latestRefPrice: 12, pricePerJin: null });

    expect(result.level).toBe("yellow");
    expect(result.warnings[0].code).toBe("PRICE_PER_JIN_UNAVAILABLE");
  });

  it("无异常时返回绿灯", () => {
    expect(ingredientGuardrail({ yieldRate: 78, latestRefPrice: 6, pricePerJin: 6 })).toEqual({
      level: "green",
      ok: true,
      issues: [],
      warnings: [],
    });
  });
});
