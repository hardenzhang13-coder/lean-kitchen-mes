import { PURCHASE_CATEGORY_OPTIONS, PURCHASE_CATEGORY_VALUES } from "../purchase";

describe("采购类别", () => {
  it("与 Excel 采购报销流水模板的类别下拉值及顺序一致", () => {
    expect(PURCHASE_CATEGORY_VALUES).toEqual([
      "每日鲜采",
      "食用油",
      "大米",
      "调味品",
      "主食",
      "低值易耗品",
      "维修费",
      "其他",
    ]);
    expect(PURCHASE_CATEGORY_OPTIONS.map((option) => option.value)).toEqual([...PURCHASE_CATEGORY_VALUES]);
  });
});
