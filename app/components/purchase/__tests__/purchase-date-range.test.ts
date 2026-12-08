import { PURCHASE_DATE_RANGE_PRESETS } from "../purchase-date-range";

describe("采购日期范围快捷选项", () => {
  it("本月覆盖参考日期所在自然月", () => {
    const month = PURCHASE_DATE_RANGE_PRESETS.find((preset) => preset.value === "month");
    expect(month?.resolve("2026-12-08")).toEqual({ startDate: "2026-12-01", endDate: "2026-12-31" });
  });
});
