import type { Prisma } from "@prisma/client";
import { getOutboundLines, getProductionBatchOutboundLines, getSelfOrderOutboundLines, getStockOutboundLines, limitOutboundLinesToProductionBatch, type OutboundLine } from "../outbound-utils";

interface MockOptions {
  selfOrder?: unknown;
  cuttingOrders?: unknown[];
  nets?: unknown[];
  stock?: unknown[];
  batches?: unknown[];
  l2?: unknown[];
  l1?: unknown[];
}

function createTx(options: MockOptions) {
  return {
    selfProductionOrder: {
      findUnique: jest.fn().mockResolvedValue(options.selfOrder ?? null),
    },
    cuttingOrder: { findMany: jest.fn().mockResolvedValue(options.cuttingOrders ?? []) },
    netIngredient: { findMany: jest.fn().mockResolvedValue(options.nets ?? []) },
    preppedStock: { findMany: jest.fn().mockResolvedValue(options.stock ?? []) },
    preppedStockBatch: { findMany: jest.fn().mockResolvedValue(options.batches ?? []) },
    ingredientCategoryL2: { findMany: jest.fn().mockResolvedValue(options.l2 ?? []) },
    ingredientCategoryL1: { findMany: jest.fn().mockResolvedValue(options.l1 ?? []) },
  } as unknown as Prisma.TransactionClient;
}

const net = {
  id: 100,
  code: "NET-100",
  name: "土豆丝",
  unitPrice: 0,
  yieldRate: 80,
  processingFeePerJin: 1,
  grossMarginRate: 20,
  packageSpec: 500,
  l2Code: "VEG-LEF",
  sourceIngredient: { pricePerJin: 10 },
};

const categories = {
  l2: [{ code: "VEG-LEF", name: "叶菜类", parentCode: "VEG" }],
  l1: [{ code: "VEG", name: "蔬菜" }],
};

describe("getSelfOrderOutboundLines", () => {
  it("已完成内部生产单按明细份数生成出库行，并带出库存与出库价", async () => {
    const tx = createTx({
      selfOrder: {
        id: 9,
        code: "SPO-20261118-001",
        title: "切配中心内部生产单",
        produceDate: new Date("2026-11-18"),
        status: "已完成",
        items: [{ id: 1, sourceType: "net", sourceId: 100, portions: 5 }],
      },
      nets: [net],
      stock: [{ sourceType: "net", sourceId: 100, currentPortions: 10 }],
      ...categories,
    });

    const [line] = await getSelfOrderOutboundLines(tx, 9);

    expect(line).toMatchObject({
      key: "net:100",
      itemCode: "NET-100",
      itemName: "土豆丝",
      l1Name: "蔬菜",
      l2Name: "叶菜类",
      packageSpec: 500,
      requiredPortions: 5,
      requiredQty: 2500,
      availablePortions: 10,
      prepStatus: "normal",
      suggestedPortions: 5,
    });
    expect(line.pricePerJin).toBeGreaterThan(0);
  });

  it("进行中的内部生产单视为未切配，默认不出库", async () => {
    const tx = createTx({
      selfOrder: {
        id: 9,
        status: "进行中",
        items: [{ id: 1, sourceType: "net", sourceId: 100, portions: 5 }],
      },
      nets: [net],
      stock: [{ sourceType: "net", sourceId: 100, currentPortions: 10 }],
      ...categories,
    });

    const [line] = await getSelfOrderOutboundLines(tx, 9);

    expect(line.prepStatus).toBe("unfinished");
    expect(line.suggestedPortions).toBe(0);
  });

  it("已完成但库存不足时标记量不足，建议出库取库存份数", async () => {
    const tx = createTx({
      selfOrder: {
        id: 9,
        status: "已完成",
        items: [{ id: 1, sourceType: "minor", sourceId: 100, portions: 5 }],
      },
      nets: [net],
      stock: [{ sourceType: "minor", sourceId: 100, currentPortions: 2 }],
      ...categories,
    });

    const [line] = await getSelfOrderOutboundLines(tx, 9);

    expect(line.prepStatus).toBe("insufficient");
    expect(line.availablePortions).toBe(2);
    expect(line.suggestedPortions).toBe(2);
  });

  it("净料缺少封装规格时抛错", async () => {
    const tx = createTx({
      selfOrder: {
        id: 9,
        status: "已完成",
        items: [{ id: 1, sourceType: "net", sourceId: 100, portions: 5 }],
      },
      nets: [{ ...net, packageSpec: null }],
      stock: [],
      ...categories,
    });

    await expect(getSelfOrderOutboundLines(tx, 9)).rejects.toThrow("缺少封装规格");
  });
});

describe("getProductionBatchOutboundLines", () => {
  it("门店无关联排程时回退整批余量口径", async () => {
    const tx = createTx({
      batches: [
        {
          sourceType: "net",
          sourceId: 100,
          packageSpec: 500,
          currentPortions: 6,
          currentQty: 3000,
        },
      ],
      cuttingOrders: [],
      nets: [net],
      stock: [{ sourceType: "net", sourceId: 100, currentPortions: 99 }],
      ...categories,
    });

    const [line] = await getProductionBatchOutboundLines(tx, 8, 1);

    expect(line).toMatchObject({
      key: "net:100",
      packageSpec: 500,
      availablePortions: 6,
      prepStatus: "normal",
      suggestedPortions: 6,
    });
  });

  it("按门店排程需求回显：需求 3 份、批次余 10 份时默认出库 3 份", async () => {
    const tx = createTx({
      batches: [
        {
          sourceType: "net",
          sourceId: 100,
          packageSpec: 500,
          currentPortions: 10,
          currentQty: 5000,
        },
      ],
      cuttingOrders: [
        {
          sourceType: "net",
          sourceId: 100,
          sourceCode: "NET-100",
          itemName: "土豆丝",
          l2Code: "VEG-LEF",
          packageSpec: 500,
          requiredQty: 1500,
          status: "completed",
        },
      ],
      nets: [net],
      stock: [{ sourceType: "net", sourceId: 100, currentPortions: 10 }],
      ...categories,
    });

    const [line] = await getProductionBatchOutboundLines(tx, 8, 1);

    expect(line).toMatchObject({
      key: "net:100",
      requiredPortions: 3,
      requiredQty: 1500,
      availablePortions: 10,
      prepStatus: "normal",
      suggestedPortions: 3,
    });
  });

  it("该门店有其他需求但本净料无需求时不出现该行（余量留库存）", async () => {
    const otherNet = { ...net, id: 101, code: "NET-101", name: "土豆片" };
    const tx = createTx({
      batches: [
        {
          sourceType: "net",
          sourceId: 100,
          packageSpec: 500,
          currentPortions: 10,
          currentQty: 5000,
        },
      ],
      cuttingOrders: [
        {
          sourceType: "net",
          sourceId: 101,
          sourceCode: "NET-101",
          itemName: "土豆片",
          l2Code: "VEG-LEF",
          packageSpec: 500,
          requiredQty: 1500,
          status: "completed",
        },
      ],
      nets: [net, otherNet],
      stock: [],
      ...categories,
    });

    const lines = await getProductionBatchOutboundLines(tx, 8, 1);

    expect(lines.map((line) => line.key)).toEqual(["net:101"]);
  });

  it("有需求但批次无余量时可用量为 0 并标记量不足", async () => {
    const tx = createTx({
      batches: [],
      cuttingOrders: [
        {
          sourceType: "net",
          sourceId: 100,
          sourceCode: "NET-100",
          itemName: "土豆丝",
          l2Code: "VEG-LEF",
          packageSpec: 500,
          requiredQty: 1500,
          status: "completed",
        },
      ],
      nets: [net],
      stock: [{ sourceType: "net", sourceId: 100, currentPortions: 5 }],
      ...categories,
    });

    const [line] = await getProductionBatchOutboundLines(tx, 8, 1);

    expect(line).toMatchObject({
      requiredPortions: 3,
      availablePortions: 0,
      prepStatus: "insufficient",
      suggestedPortions: 0,
    });
  });

  it("切配工单未完成时标记未切配且默认不出库", async () => {
    const tx = createTx({
      batches: [
        {
          sourceType: "net",
          sourceId: 100,
          packageSpec: 500,
          currentPortions: 10,
          currentQty: 5000,
        },
      ],
      cuttingOrders: [
        {
          sourceType: "net",
          sourceId: 100,
          sourceCode: "NET-100",
          itemName: "土豆丝",
          l2Code: "VEG-LEF",
          packageSpec: 500,
          requiredQty: 1500,
          status: "pending",
        },
      ],
      nets: [net],
      stock: [{ sourceType: "net", sourceId: 100, currentPortions: 10 }],
      ...categories,
    });

    const [line] = await getProductionBatchOutboundLines(tx, 8, 1);

    expect(line.prepStatus).toBe("unfinished");
    expect(line.suggestedPortions).toBe(0);
  });
});

describe("getStockOutboundLines（手工出库）", () => {
  it("无来源单据：行取自所选净料，可用量为净菜总库存、无需求概念", async () => {
    const tx = createTx({
      nets: [net],
      stock: [{ sourceType: "net", sourceId: 100, currentPortions: 8 }],
      ...categories,
    });

    const [line] = await getStockOutboundLines(tx, [100]);

    expect(line).toMatchObject({
      key: "net:100",
      itemName: "土豆丝",
      packageSpec: 500,
      requiredPortions: 0,
      requiredQty: 0,
      availablePortions: 8,
      prepStatus: "normal",
      suggestedPortions: 8,
    });
  });

  it("未选净料时返回空行", async () => {
    const tx = createTx({ nets: [net], ...categories });

    await expect(getStockOutboundLines(tx, [])).resolves.toEqual([]);
  });
});

describe("limitOutboundLinesToProductionBatch", () => {
  it("排程出库可用量被归属 PPL 批次余量限制", async () => {
    const tx = createTx({
      batches: [
        {
          sourceType: "net",
          sourceId: 100,
          packageSpec: 500,
          currentPortions: 2,
          currentQty: 1000,
        },
      ],
      ...categories,
    });
    const baseLine = {
      key: "net:100",
      sourceType: "net",
      sourceId: 100,
      requiredPortions: 5,
      availablePortions: 99,
      prepStatus: "normal" as const,
      suggestedPortions: 5,
    };

    const [line] = await limitOutboundLinesToProductionBatch(tx, 8, [baseLine as unknown as OutboundLine]);

    expect(line).toMatchObject({
      availablePortions: 2,
      prepStatus: "insufficient",
      suggestedPortions: 2,
    });
  });
});

describe("getOutboundLines（门店排程）", () => {
  it("切配工单未完成时标记未切配", async () => {
    const tx = createTx({
      cuttingOrders: [
        {
          sourceType: "net",
          sourceId: 100,
          sourceCode: "NET-100",
          itemName: "土豆丝",
          l2Code: "VEG-LEF",
          packageSpec: 500,
          requiredQty: 2500,
          status: "pending",
        },
      ],
      nets: [net],
      stock: [{ sourceType: "net", sourceId: 100, currentPortions: 10 }],
      ...categories,
    });

    const [line] = await getOutboundLines(tx, 1);

    expect(line.requiredPortions).toBe(5);
    expect(line.prepStatus).toBe("unfinished");
    expect(line.suggestedPortions).toBe(0);
  });
});
