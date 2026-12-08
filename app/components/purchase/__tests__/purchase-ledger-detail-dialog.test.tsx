/** @jest-environment jsdom */

import { fireEvent, render, screen } from "@testing-library/react";
import { PurchaseLedgerDetailDialog } from "../purchase-ledger-detail-dialog";
import type { PurchaseLedgerRow } from "../purchase-types";

const row: PurchaseLedgerRow = {
  orderId: 1,
  orderCode: "PO-0001",
  purchaseDate: "2026-12-08",
  storeName: "总店",
  supplierName: "测试供应商",
  purchaserName: "张师傅",
  status: "正常",
  ingredientId: 1,
  ingredientName: "土豆",
  ingredientKind: "food",
  ingredientCategory: "VEG-01",
  brand: null,
  expenseCategory: "每日鲜采",
  spec: "散称",
  qty: 10,
  purchaseUnit: "斤",
  unitPrice: 2,
  amount: 20,
  stockUnit: "斤",
  stockQtyPerPurchase: 1,
  stockQty: 10,
  gramsPerStockUnit: 500,
  totalGrams: 5000,
  conversionNote: null,
  remark: null,
  sortOrder: 0,
};

describe("PurchaseLedgerDetailDialog", () => {
  it("展示流水字段并可跳转来源采购单", () => {
    const onViewOrder = jest.fn();
    render(<PurchaseLedgerDetailDialog row={row} onClose={jest.fn()} onViewOrder={onViewOrder} />);
    expect(screen.getByText("采购流水详情")).toBeInTheDocument();
    expect(screen.getByText("土豆")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "查看采购单" }));
    expect(onViewOrder).toHaveBeenCalledWith(1);
  });
});
