/** @jest-environment jsdom */

import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { PurchaseOrderForm } from "../purchase-order-form";

jest.mock("next/navigation", () => ({
  useRouter: () => ({ push: jest.fn() }),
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

describe("采购单添加原料", () => {
  it("从添加原料弹窗选中后加入采购明细", async () => {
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
      expect(screen.getByRole("textbox", { name: "数量 平包菜" })).toBeInTheDocument();
    });
    expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining("/api/ingredients?"), expect.anything());
  }, 15000);
});
