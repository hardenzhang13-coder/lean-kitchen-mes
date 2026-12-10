/**
 * 规格（g）小数支持回归：所有「包装/封装规格」契约都应接受小数克数（如 1.5g），
 * 但最多保留两位小数，且必须为正数。
 * 背景：这些字段此前一律按整数校验（z.number().int() + INT 列），
 * 导致业务填写 1.5g 规格时被服务端 400 拒绝。
 */
import { createNetIngredientSchema } from "@/lib/server/schemas/net-ingredient";
import { createSauceIngredientSchema } from "@/lib/server/schemas/sauce-ingredient";
import { createSeasoningProductSchema } from "@/lib/server/schemas/seasoning-product";
import { scaleSpecSchema } from "@/lib/server/schemas/dish";

const netBase = {
  name: "净料·1.5g",
  sourceIngredientId: 7,
  l2Code: "VEG",
  yieldRate: 100,
  portion: "单人份",
};

const sauceBase = {
  name: "酱料·1.5g",
  type: "外购" as const,
};

const seasoningBase = {
  name: "黑胡椒碎·1.5g",
  sourceIngredientId: 7,
  typeL2Id: 11,
  yieldRate: 100,
};

const scaleBase = {
  kind: "net" as const,
  sourceNetIngId: 7,
  name: "净料·1.5g",
  yieldRate: 100,
};

describe("规格（g）支持小数克数", () => {
  it("净料包装规格接受 1.5g，拒绝 1.555g 与 0", () => {
    expect(
      createNetIngredientSchema.safeParse({ ...netBase, packageSpec: 1.5 }).success
    ).toBe(true);
    expect(
      createNetIngredientSchema.safeParse({ ...netBase, packageSpec: 1.555 }).success
    ).toBe(false);
    expect(
      createNetIngredientSchema.safeParse({ ...netBase, packageSpec: 0 }).success
    ).toBe(false);
    expect(
      createNetIngredientSchema.safeParse({ ...netBase, packageSpec: -1 }).success
    ).toBe(false);
  });

  it("酱料封装规格接受 1.5g，可为空", () => {
    expect(
      createSauceIngredientSchema.safeParse({ ...sauceBase, packageSpec: 1.5 }).success
    ).toBe(true);
    expect(
      createSauceIngredientSchema.safeParse({ ...sauceBase, packageSpec: null }).success
    ).toBe(true);
    expect(
      createSauceIngredientSchema.safeParse({ ...sauceBase, packageSpec: 1.555 }).success
    ).toBe(false);
  });

  it("调料产物规格接受 1.5g，拒绝 1.555g", () => {
    expect(
      createSeasoningProductSchema.safeParse({ ...seasoningBase, packageSpec: 1.5 })
        .success
    ).toBe(true);
    expect(
      createSeasoningProductSchema.safeParse({ ...seasoningBase, packageSpec: 1.555 })
        .success
    ).toBe(false);
  });

  it("菜品份数转化时新建净料的规格同样接受小数", () => {
    expect(scaleSpecSchema.safeParse({ ...scaleBase, packageSpec: 1.5 }).success).toBe(
      true
    );
    expect(
      scaleSpecSchema.safeParse({ ...scaleBase, packageSpec: 1.555 }).success
    ).toBe(false);
  });
});