/** @jest-environment jsdom */

import { act, renderHook } from "@testing-library/react";
import { usePurchaseOrderForm } from "../use-purchase-order-form";
import type { PurchaseIngredientOption } from "../ingredient-picker-dialog";
import { toast } from "sonner";

jest.mock("next/navigation", () => ({
  useRouter: () => ({ push: jest.fn() }),
}));

jest.mock("@/lib/client/api", () => ({
  apiPost: jest.fn(),
  apiPatch: jest.fn(),
}));

jest.mock("sonner", () => {
  const toastFn = Object.assign(jest.fn(), {
    error: jest.fn(),
    success: jest.fn(),
  });
  return { toast: toastFn };
});

const ingredient = (id: number, name: string, refPrice: number | null = 2): PurchaseIngredientOption => ({
  id,
  code: `ING-${id}`,
  name,
  alias: null,
  kind: "food",
  l2Code: "VEG-01",
  purchaseSpec: "散称",
  purchaseUnit: "斤",
  stockUnit: "斤",
  latestRefPrice: refPrice,
});

describe("usePurchaseOrderForm", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("常供填充自动去重，并保留待填写数量的草稿行", () => {
    const { result } = renderHook(() => usePurchaseOrderForm(undefined, []));
    act(() => {
      result.current.addIngredients([ingredient(1, "土豆")]);
      result.current.addIngredients([ingredient(1, "土豆"), ingredient(2, "青椒")]);
    });
    expect(result.current.form.items).toHaveLength(2);
    expect(result.current.form.items.every((item) => item.qty === 0)).toBe(true);
  });

  it("浏览器不支持 randomUUID 时仍可添加原料", () => {
    const randomUUID = jest.spyOn(globalThis.crypto, "randomUUID").mockImplementation(() => {
      throw new Error("randomUUID unavailable");
    });
    const { result } = renderHook(() => usePurchaseOrderForm(undefined, []));
    act(() => {
      result.current.addIngredients([ingredient(1, "土豆")]);
    });
    expect(result.current.form.items).toHaveLength(1);
    expect(result.current.form.items[0].tempId).toMatch(/^purchase-item-/);
    randomUUID.mockRestore();
  });

  it("自动预填的档案参考价标记待核实，修改单价或金额后转为已确认态", () => {
    const { result } = renderHook(() => usePurchaseOrderForm(undefined, []));
    act(() => {
      result.current.addIngredients([ingredient(1, "土豆", 3.5), ingredient(2, "白菜", 0)]);
    });
    expect(result.current.form.items[0].isRefPricePrefilled).toBe(true);
    expect(result.current.form.items[1].isRefPricePrefilled).toBe(false);

    act(() => {
      result.current.patchItem(result.current.form.items[0].tempId, { unitPrice: 3.8 });
    });
    expect(result.current.form.items[0].isRefPricePrefilled).toBe(false);
    expect(result.current.form.items[0].unitPrice).toBe(3.8);
  });

  it("未填数量时阻止提交，并把字段级和行级错误写入 errors", async () => {
    const { result } = renderHook(() => usePurchaseOrderForm(undefined, []));
    act(() => {
      result.current.addIngredients([ingredient(1, "土豆")]);
    });
    const tempId = result.current.form.items[0].tempId;
    await act(async () => {
      await result.current.submit(false);
    });
    expect(result.current.errors.storeId).toBe("请选择门店");
    expect(result.current.errors.supplierId).toBe("请选择供应商");
    expect(result.current.errors[`item:${tempId}`]).toBe("请填写大于 0 的采购数量");
    expect(result.current.form.items).toHaveLength(1);
  });

  it("删除明细行触发可撤销 toast，点击撤销按原位置与原数值恢复", () => {
    const { result } = renderHook(() => usePurchaseOrderForm(undefined, []));
    act(() => {
      result.current.addIngredients([ingredient(1, "土豆"), ingredient(2, "青椒")]);
    });
    const firstTempId = result.current.form.items[0].tempId;
    act(() => {
      result.current.patchItem(firstTempId, { qty: 5, unitPrice: 4 });
    });

    act(() => {
      result.current.removeItem(firstTempId);
    });
    expect(result.current.form.items).toHaveLength(1);
    expect(result.current.form.items[0].ingredientName).toBe("青椒");

    const toastMock = toast as unknown as jest.Mock;
    expect(toastMock).toHaveBeenCalledWith(
      "已删除明细「土豆」",
      expect.objectContaining({
        duration: 5000,
        action: expect.objectContaining({ label: "撤销" }),
      })
    );
    const undoAction = toastMock.mock.calls[0][1].action.onClick as () => void;
    act(() => {
      undoAction();
    });

    expect(result.current.form.items).toHaveLength(2);
    expect(result.current.form.items[0]).toMatchObject({
      ingredientName: "土豆",
      qty: 5,
      unitPrice: 4,
      amount: 20,
    });
  });

  it("保存并新增下一张保留门店、供应商、采购人与付款人，只清送货单号、备注与明细", async () => {
    const { apiPost } = jest.requireMock("@/lib/client/api") as { apiPost: jest.Mock };
    apiPost.mockResolvedValueOnce({ id: 99 });
    const { result } = renderHook(() => usePurchaseOrderForm(undefined, []));

    act(() => {
      result.current.setField("storeId", "1");
      result.current.setField("supplierId", "2");
      result.current.setField("documentNo", "DN-2026-01");
      result.current.setField("purchaserName", "张师傅");
      result.current.setField("payerName", "李会计");
      result.current.setField("remark", "早班配送");
      result.current.addIngredients([ingredient(1, "土豆")]);
    });
    act(() => {
      result.current.patchItem(result.current.form.items[0].tempId, { qty: 4, unitPrice: 2.5 });
    });

    await act(async () => {
      await result.current.submit(true);
    });

    expect(result.current.form.storeId).toBe("1");
    expect(result.current.form.supplierId).toBe("2");
    expect(result.current.form.purchaserName).toBe("张师傅");
    expect(result.current.form.payerName).toBe("李会计");
    expect(result.current.form.documentNo).toBe("");
    expect(result.current.form.remark).toBe("");
    expect(result.current.form.items).toHaveLength(0);
  });

  it("保留服务端返回的中文校验错误", async () => {
    const { apiPost } = jest.requireMock("@/lib/client/api") as { apiPost: jest.Mock };
    apiPost.mockRejectedValueOnce(new Error("第 1 行单价与金额不一致"));
    const { result } = renderHook(() => usePurchaseOrderForm(undefined, []));
    act(() => {
      result.current.setField("storeId", "1");
      result.current.setField("supplierId", "2");
      result.current.addIngredients([ingredient(1, "土豆")]);
    });
    act(() => {
      result.current.patchItem(result.current.form.items[0].tempId, { qty: 2, unitPrice: 2, amount: 4 });
    });
    await act(async () => {
      await result.current.submit(false);
    });
    expect(toast.error).toHaveBeenCalledWith("第 1 行单价与金额不一致");
  });
});
