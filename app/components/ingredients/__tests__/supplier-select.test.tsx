/** @jest-environment jsdom */

import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { SupplierSelect } from "../supplier-select";

describe("SupplierSelect", () => {
  it("弹窗按钮按取消在左、确认选择在右排列", async () => {
    global.fetch = jest.fn(async () => ({
      json: async () => ({
        success: true,
        data: [{ id: 1, name: "测试供应商", contact: "张三", phone: "13800000000", remark: null }],
        pagination: { page: 1, pageSize: 100, totalItems: 1, totalPages: 1 },
      }),
    })) as jest.Mock;

    render(<SupplierSelect value="" onChange={jest.fn()} />);
    fireEvent.click(screen.getByRole("combobox"));
    await screen.findByText("测试供应商");
    fireEvent.click(screen.getByText("测试供应商"));

    const cancel = screen.getByRole("button", { name: "取消" });
    const confirm = screen.getByRole("button", { name: "确认选择" });
    expect(cancel.compareDocumentPosition(confirm) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await waitFor(() => expect(confirm).toBeEnabled());
  });
});
