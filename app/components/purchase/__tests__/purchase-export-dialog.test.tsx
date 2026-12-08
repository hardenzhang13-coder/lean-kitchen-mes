/** @jest-environment jsdom */

import { render, screen } from "@testing-library/react";
import { PurchaseExportDialog } from "../purchase-export-dialog";

describe("PurchaseExportDialog", () => {
  it("使用标准表格展示导出预览", async () => {
    global.fetch = jest.fn(async () => ({
      json: async () => ({
        success: true,
        data: {
          headers: ["原料", "金额"],
          rows: [["土豆", 100]],
          rowCount: 1,
          totalAmount: 100,
          filename: "采购明细.csv",
        },
      }),
    })) as jest.Mock;

    render(<PurchaseExportDialog open onOpenChange={jest.fn()} filters={{ status: "normal" }} stores={[]} suppliers={[]} />);
    expect(await screen.findByText("土豆", undefined, { timeout: 3000 })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "原料" })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "金额" })).toBeInTheDocument();
  });

  it("无预览数据时展示标准空态并禁止导出", async () => {
    global.fetch = jest.fn(async () => ({
      json: async () => ({
        success: true,
        data: { headers: ["原料"], rows: [], rowCount: 0, totalAmount: 0, filename: "采购明细.csv" },
      }),
    })) as jest.Mock;

    render(<PurchaseExportDialog open onOpenChange={jest.fn()} filters={{ status: "normal" }} stores={[]} suppliers={[]} />);
    expect(await screen.findByText("当前范围暂无数据", undefined, { timeout: 3000 })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "导出数据" })).toBeDisabled();
  });
});
