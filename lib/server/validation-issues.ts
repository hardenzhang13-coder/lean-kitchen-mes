import { z, type ZodIssue } from "zod";

export interface ValidationIssue {
  path: string;
  message: string;
  allowed?: (string | number)[];
}

const FIELD_LABELS: Record<string, string> = {
  name: "名称",
  alias: "别名",
  kind: "大类",
  seasoningType: "类型",
  typeL1Id: "一级分类",
  l2Code: "二级分类编码",
  l3Code: "三级分类编码",
  purchaseUnit: "采购单位",
  stockUnit: "入库单位",
  unitsPerPurchase: "入库数量",
  purchaseSpec: "采购规格",
  latestRefPrice: "参考价",
  pricePerJin: "每斤价",
  yieldRate: "出成率",
  season: "季节",
  storage: "储存方式",
  defaultSupplierId: "默认供应商",
  update_if_exists: "更新开关",
};

function describe(issue: ZodIssue): { message: string; allowed?: (string | number)[] } {
  const probe = issue as unknown as Record<string, unknown>;
  const values = probe.values;
  if (Array.isArray(values) && values.length > 0) {
    const allowed = values.map((value) => String(value));
    return { message: `取值必须是：${allowed.join(" / ")} 之一`, allowed };
  }
  switch (issue.code) {
    case "invalid_type": {
      const expected = typeof probe.expected === "string" ? probe.expected : "";
      return { message: expected ? `类型不正确，应为 ${expected}` : "类型不正确" };
    }
    case "too_small": {
      const bound = typeof probe.minimum === "number" ? ` ${probe.minimum}` : "";
      return probe.origin === "string"
        ? { message: `长度不能少于${bound || "最小"}个字符` }
        : { message: `数值不能小于${bound || "下限"}` };
    }
    case "too_big": {
      const bound = typeof probe.maximum === "number" ? ` ${probe.maximum}` : "";
      return probe.origin === "string"
        ? { message: `长度不能超过${bound || "上限"}个字符` }
        : { message: `数值不能大于${bound || "上限"}` };
    }
    case "invalid_format":
      return { message: "格式不正确" };
    default:
      return { message: issue.message };
  }
}

export function issuesFromZodError(error: z.ZodError): ValidationIssue[] {
  return error.issues.map((issue) => {
    const { message, allowed } = describe(issue);
    const path = issue.path.map(String).join(".") || "root";
    const label = FIELD_LABELS[path] ?? path;
    return { path, message: `${label}：${message}`, ...(allowed ? { allowed } : {}) };
  });
}
