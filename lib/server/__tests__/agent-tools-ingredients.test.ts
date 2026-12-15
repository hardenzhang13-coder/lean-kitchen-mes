import { prisma } from "@/lib/server/prisma";
import {
  searchIngredients,
  getIngredientDetail,
  upsertIngredient,
} from "../agent-tools/ingredients";

jest.mock("@/lib/server/prisma", () => ({
  prisma: (() => {
    const ingredient = {
      findMany: jest.fn(),
      findFirst: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    };
    return {
      ingredient,
      ingredientCategoryL2: { findUnique: jest.fn(), findMany: jest.fn() },
      ingredientCategoryL3: { findUnique: jest.fn() },
      unit: { findMany: jest.fn() },
      seasoningProduct: { count: jest.fn() },
      netIngredient: { updateMany: jest.fn() },
      $transaction: jest.fn(async (callback) => callback({
        ingredient,
        netIngredient: { updateMany: jest.fn() },
      })),
    };
  })(),
}));

const mockedPrisma = prisma as unknown as {
  ingredient: {
    findMany: jest.Mock;
    findFirst: jest.Mock;
    findUnique: jest.Mock;
    create: jest.Mock;
    update: jest.Mock;
  };
  ingredientCategoryL2: { findUnique: jest.Mock; findMany: jest.Mock };
  ingredientCategoryL3: { findUnique: jest.Mock };
  unit: { findMany: jest.Mock };
};

const ROW = {
  id: 7,
  code: "ING-0007",
  name: "菜苔",
  alias: null,
  kind: "food",
  l2Code: "VEG-LEF",
  l3Code: null,
  seasoningType: null,
  ingredientTypeL1Id: null,
  purchaseUnit: "斤",
  stockUnit: "斤",
  unitsPerPurchase: 1,
  purchaseSpec: null,
  latestRefPrice: 6,
  pricePerJin: 6,
  yieldRate: 78,
  season: "四季",
  storage: "常温",
  createdAt: new Date("2026-12-01T00:00:00Z"),
  deletedAt: null,
  defaultSupplierId: null,
};

const SEA_ROW = {
  ...ROW,
  id: 3,
  code: "SEA-0003",
  name: "菜苔汁",
  kind: "seasoning",
};

beforeEach(() => {
  jest.clearAllMocks();
  // 单位字典：斤 = 500g → 每斤系数 1
  mockedPrisma.unit.findMany.mockResolvedValue([{ name: "斤", gramsPerUnit: 500 }]);
  mockedPrisma.ingredientCategoryL2.findUnique.mockResolvedValue({
    code: "VEG-LEF",
    name: "叶菜",
    domain: "food",
  });
});

describe("searchIngredients", () => {
  it("命中时返回 exists 与档案摘要", async () => {
    // 调用顺序：查重扫描（checkDuplicateName）→ 候选查询
    mockedPrisma.ingredient.findMany
      .mockResolvedValueOnce([ROW])
      .mockResolvedValueOnce([ROW]);

    const result = await searchIngredients({ name: "菜苔" });

    expect(result.exists).toBe(true);
    expect(result.total).toBe(1);
    expect(result.results[0].code).toBe("ING-0007");
    expect(result.results[0].yieldRate).toBe(78);
  });

  it("无 name 时返回最近建档且 exists=false", async () => {
    mockedPrisma.ingredient.findMany.mockResolvedValue([ROW]);

    const result = await searchIngredients({});

    expect(result.exists).toBe(false);
    expect(result.total).toBe(1);
  });

  it("带 l2Code 时过滤到指定二级分类", async () => {
    mockedPrisma.ingredient.findMany.mockResolvedValue([ROW]);

    await searchIngredients({ name: "菜苔", l2Code: "VEG-LEF" });

    const candidateCall = mockedPrisma.ingredient.findMany.mock.calls[1][0];
    expect(candidateCall.where.l2Code).toBe("VEG-LEF");
    expect(candidateCall.where.OR).toHaveLength(3);
  });
});

describe("getIngredientDetail", () => {
  it("按编码返回全貌：分类中文名与净料清单", async () => {
    mockedPrisma.ingredient.findFirst.mockResolvedValue({
      ...ROW,
      netIngredients: [
        {
          id: 2,
          code: "NET-0002",
          name: "菜苔•切配•500g",
          yieldRate: 70,
          packageSpec: 500,
          portion: "单人份",
          deletedAt: null,
        },
      ],
    });

    const detail = await getIngredientDetail({ code: "ING-0007" });

    expect(detail?.ingredient.id).toBe(7);
    expect(detail?.category.l2Code).toBe("VEG-LEF");
    expect(detail?.category.l2Name).toBe("叶菜");
    expect(detail?.netIngredients[0].packageSpec).toBe(500);
    expect(detail?.netIngredients[0].portion).toBe("单人份");
  });

  it("缺 id 与 code 时返回 null", async () => {
    expect(await getIngredientDetail({})).toBeNull();
  });

  it("档案不存在时返回 null", async () => {
    mockedPrisma.ingredient.findFirst.mockResolvedValue(null);

    expect(await getIngredientDetail({ id: 999 })).toBeNull();
  });
});

describe("upsertIngredient · 建档路径", () => {
  it("校验通过即建档：编码续号、每斤价派生、操作日志记 CREATE", async () => {
    const log = jest.fn().mockResolvedValue(undefined);
    mockedPrisma.ingredient.findMany.mockResolvedValueOnce([]); // 查重扫描：无重名
    mockedPrisma.ingredient.findFirst.mockResolvedValue({ code: "ING-0007" }); // 编码续号基准
    mockedPrisma.ingredient.create.mockResolvedValue({ ...ROW, id: 8, code: "ING-0008" });

    const outcome = await upsertIngredient(
      {
        name: "菜苔",
        l2Code: "VEG-LEF",
        purchaseUnit: "斤",
        stockUnit: "斤",
        latestRefPrice: 6,
        yieldRate: 78,
      },
      log
    );

    expect(outcome.status).toBe("created");
    if (outcome.status !== "created") return;
    expect(outcome.ingredient.code).toBe("ING-0008");

    const createArg = mockedPrisma.ingredient.create.mock.calls[0][0];
    expect(createArg.data.code).toBe("ING-0008");
    expect(createArg.data.kind).toBe("food");
    expect(createArg.data.yieldRate).toBe(78);
    // 斤在换算表中系数 1：参考价 6 元/斤 → 每斤价 6
    expect(createArg.data.pricePerJin).toBe(6);

    expect(log).toHaveBeenCalledWith(
      expect.objectContaining({ action: "CREATE", entity: "Ingredient" })
    );
  });

  it("zod 校验失败返回结构化 issues（中文 + 字段路径）", async () => {
    const outcome = await upsertIngredient({});

    expect(outcome.status).toBe("error");
    if (outcome.status !== "error") return;
    expect(outcome.code).toBe("VALIDATION_FAILED");
    const nameIssue = outcome.issues?.find((i) => i.path === "name");
    expect(nameIssue?.message).toContain("名称");
  });

  it("枚举字段校验失败时带 allowed 合法值", async () => {
    const outcome = await upsertIngredient({ name: "x", kind: "wrong" });

    if (outcome.status !== "error") throw new Error("应返回 error");
    const kindIssue = outcome.issues?.find((i) => i.path === "kind");
    expect(kindIssue?.allowed).toEqual(["food", "seasoning", "spice"]);
  });

  it("出成率超上限时中文说明边界", async () => {
    const outcome = await upsertIngredient({
      name: "x",
      l2Code: "VEG-LEF",
      yieldRate: 600,
    });

    if (outcome.status !== "error") throw new Error("应返回 error");
    const yieldIssue = outcome.issues?.find((i) => i.path === "yieldRate");
    expect(yieldIssue?.message).toContain("500");
  });

  it("kind=seasoning 拒绝：本期仅支持食材", async () => {
    const outcome = await upsertIngredient({ name: "x", kind: "seasoning" });

    if (outcome.status !== "error") throw new Error("应返回 error");
    expect(outcome.code).toBe("UNSUPPORTED_KIND");
  });

  it("缺二级分类时返回 allowed 分类清单让 Agent 自纠", async () => {
    mockedPrisma.ingredient.findMany.mockResolvedValueOnce([]); // 查重扫描
    mockedPrisma.ingredientCategoryL2.findMany.mockResolvedValue([
      { code: "VEG-LEF", name: "叶菜" },
    ]);

    const outcome = await upsertIngredient({ name: "菜苔" });

    if (outcome.status !== "error") throw new Error("应返回 error");
    expect(outcome.code).toBe("MISSING_L2_CATEGORY");
    expect(outcome.allowedCategories).toEqual([{ code: "VEG-LEF", name: "叶菜" }]);
    expect(outcome.issues?.[0].allowed).toEqual(["VEG-LEF"]);
  });

  it("二级分类不存在时拒绝", async () => {
    mockedPrisma.ingredient.findMany.mockResolvedValueOnce([]);
    mockedPrisma.ingredientCategoryL2.findUnique.mockResolvedValue(null);

    const outcome = await upsertIngredient({ name: "菜苔", l2Code: "NOPE" });

    if (outcome.status !== "error") throw new Error("应返回 error");
    expect(outcome.code).toBe("INVALID_CATEGORY");
    expect(outcome.message).toBe("二级分类不存在");
    expect(outcome.issues?.[0].path).toBe("l2Code");
  });
});

describe("upsertIngredient · 幂等与更新路径", () => {
  it("名称已存在且未带 update_if_exists：返回 exists，不重复建档", async () => {
    mockedPrisma.ingredient.findMany.mockResolvedValue([ROW]); // 查重扫描
    mockedPrisma.ingredient.findUnique.mockResolvedValue(ROW); // 取完整档案

    const outcome = await upsertIngredient({ name: "菜苔", l2Code: "VEG-LEF" });

    expect(outcome.status).toBe("exists");
    if (outcome.status !== "exists") return;
    expect(outcome.ingredient.code).toBe("ING-0007");
    expect(mockedPrisma.ingredient.create).not.toHaveBeenCalled();
  });

  it("名称被调味品占用时拒绝改写", async () => {
    mockedPrisma.ingredient.findMany.mockResolvedValue([SEA_ROW]);
    mockedPrisma.ingredient.findUnique.mockResolvedValue(SEA_ROW);

    const outcome = await upsertIngredient({ name: "菜苔汁", l2Code: "VEG-LEF" });

    if (outcome.status !== "error") throw new Error("应返回 error");
    expect(outcome.code).toBe("KIND_CONFLICT");
  });

  it("update_if_exists=true：仅更新给出的字段，name 不改", async () => {
    const log = jest.fn().mockResolvedValue(undefined);
    mockedPrisma.ingredient.findMany.mockResolvedValue([ROW]);
    mockedPrisma.ingredient.findUnique.mockResolvedValue(ROW);
    mockedPrisma.ingredient.findFirst.mockResolvedValue(ROW);
    mockedPrisma.ingredient.update.mockResolvedValue({ ...ROW, yieldRate: 80 });

    const outcome = await upsertIngredient(
      { name: "菜苔", update_if_exists: true, yieldRate: 80 },
      log
    );

    expect(outcome.status).toBe("updated");
    const updateArg = mockedPrisma.ingredient.update.mock.calls[0][0];
    expect(updateArg.data).toEqual(expect.objectContaining({ yieldRate: 80 }));
    // 与人工更新路由同口径：即便未改分类，也会校验最终分类组合
    expect(mockedPrisma.ingredientCategoryL2.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { code: "VEG-LEF" } })
    );
    expect(log).toHaveBeenCalledWith(
      expect.objectContaining({ action: "UPDATE", entityId: 7 })
    );
  });

  it("update 时给出 l2Code 会重新做归属校验", async () => {
    mockedPrisma.ingredient.findMany.mockResolvedValue([ROW]);
    mockedPrisma.ingredient.findUnique.mockResolvedValue(ROW);
    mockedPrisma.ingredient.findFirst.mockResolvedValue(ROW);
    mockedPrisma.ingredient.update.mockResolvedValue(ROW);

    await upsertIngredient({
      name: "菜苔",
      update_if_exists: true,
      l2Code: "VEG-LEF",
    });

    const updateArg = mockedPrisma.ingredient.update.mock.calls[0][0];
    expect(updateArg.data.l2Code).toBe("VEG-LEF");
    expect(mockedPrisma.ingredientCategoryL2.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { code: "VEG-LEF" } })
    );
  });

  it("update 时改参考价会按单位字典重算每斤价", async () => {
    mockedPrisma.ingredient.findMany.mockResolvedValue([ROW]);
    mockedPrisma.ingredient.findUnique.mockResolvedValue(ROW);
    mockedPrisma.ingredient.findFirst.mockResolvedValue(ROW);
    mockedPrisma.ingredient.update.mockResolvedValue({
      ...ROW,
      latestRefPrice: 12,
      pricePerJin: 12,
    });

    const outcome = await upsertIngredient({
      name: "菜苔",
      update_if_exists: true,
      latestRefPrice: 12,
    });

    expect(outcome.status).toBe("updated");
    const updateArg = mockedPrisma.ingredient.update.mock.calls[0][0];
    expect(updateArg.data.latestRefPrice).toBe(12);
    expect(updateArg.data.pricePerJin).toBe(12);
  });
});
