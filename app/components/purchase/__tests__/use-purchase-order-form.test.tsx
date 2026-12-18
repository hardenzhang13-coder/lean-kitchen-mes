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

jest.mock("sonner", () => ({
  toast: { error: jest.fn(), success: jest.fn() },
}));

const ingredient = (id: number, name: string): PurchaseIngredientOption => ({
  id,
  code: `ING-${id}`,
  name,
  alias: null,
  kind: "food",
  l2Code: "VEG-01",
  purchaseSpec: "散称",
  purchaseUnit: "斤",
  stockUnit: "斤",
  latestRefPrice: 2,
});

describe("usePurchaseOrderForm", () => {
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

  it("未填数量时阻止提交", async () => {
    const { result } = renderHook(() => usePurchaseOrderForm(undefined, []));
    act(() => {
      result.current.setField("storeId", "1");
      result.current.setField("supplierId", "2");
      result.current.addIngredients([ingredient(1, "土豆")]);
    });
    await act(async () => {
      await result.current.submit(false);
    });
    expect(result.current.form.items).toHaveLength(1);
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
