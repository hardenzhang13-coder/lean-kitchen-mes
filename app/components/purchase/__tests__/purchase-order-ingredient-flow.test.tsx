/** @jest-environment jsdom */

import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { PurchaseOrderForm } from "../purchase-order-form";

jest.mock("next/navigation", () => ({
  useRouter: () => ({ push: jest.fn() }),
}));

jest.mock("@/lib/client/use-current-access", () => ({
  useCurrentAccess: () => ({
    role: "采购",
    permissions: ["purchase_order.view", "purchase_order.create", "supplier.create", "ingredient.create"],
    loading: false,
    hasPermission: () => true,
    hasAnyPermission: () => true,
  }),
}));

const ingredient = {
  id: 1,
  code: "ING-0001",
  name: "平包菜",
  alias: null,
  kind: "food",
  l2Code: "VEG-LEF",
  ingredientTypeL1: null,
  purchaseSpec: "5斤/袋",
  purchaseUnit: "袋",
  stockUnit: "袋",
  latestRefPrice: "4.25",
};

describe("采购单添加原料与录单防错", () => {
  it("选中加入明细后自动聚焦数量框、显示采购单位后缀、标记参考价并在修改后确认", async () => {
    const fetchMock = jest.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.startsWith("/api/stores")) {
        return { json: async () => ({ success: true, data: [{ id: 1, name: "总店" }] }) } as Response;
      }
      if (url.startsWith("/api/suppliers")) {
        return { json: async () => ({ success: true, data: [{ id: 1, name: "测试供应商" }] }) } as Response;
      }
      if (url.startsWith("/api/ingredient-categories")) {
        return { json: async () => ({ success: true, data: [{ code: "VEG", name: "蔬菜", children: [{ code: "VEG-LEF", name: "叶菜" }] }] }) } as Response;
      }
      if (url.startsWith("/api/units")) {
        return { json: async () => ({ success: true, data: [{ id: 1, name: "斤", category: "重量", gramsPerUnit: 500 }] }) } as Response;
      }
      if (url.startsWith("/api/ingredients")) {
        return {
          ok: true,
          json: async () => ({
            success: true,
            data: [ingredient],
            pagination: { page: 1, pageSize: 10, totalItems: 1, totalPages: 1 },
          }),
        } as Response;
      }
      throw new Error(`Unexpected request: ${url}`);
    });
    global.fetch = fetchMock;

    render(<PurchaseOrderForm />);
    fireEvent.click(screen.getByRole("button", { name: "添加原料" }));

    const ingredientName = await screen.findByText("平包菜");
    fireEvent.click(ingredientName);
    fireEvent.click(screen.getByRole("button", { name: "加入明细" }));

    await waitFor(() => {
      expect(screen.getByText("平包菜")).toBeInTheDocument();
      const qtyInput = screen.getByRole("textbox", { name: "数量 平包菜" });
      expect(qtyInput).toBeInTheDocument();
      expect(document.activeElement).toBe(qtyInput);
    });

    expect(screen.getByText("袋")).toBeInTheDocument();
    expect(screen.getByText("参考价，请核实")).toBeInTheDocument();

    const priceInput = screen.getByRole("textbox", { name: "单价 平包菜" });
    fireEvent.change(priceInput, { target: { value: "5.5" } });
    expect(screen.queryByText("参考价，请核实")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "保存采购单" }));
    expect(await screen.findByText("请选择门店")).toBeInTheDocument();
    expect(screen.getByText("请填写大于 0 的采购数量")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining("/api/ingredients?"), expect.anything());
  }, 15000);
});
