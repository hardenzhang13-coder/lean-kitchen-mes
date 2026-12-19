/** @jest-environment jsdom */

import { fireEvent, render, screen } from "@testing-library/react";
import { PurchaseOrderDetailSheet } from "../purchase-order-detail-sheet";
import type { PurchaseOrder } from "../purchase-types";

let mockRole: string | null = "系统管理员";

jest.mock("next/navigation", () => ({
  useRouter: () => ({ push: jest.fn() }),
}));

jest.mock("@/lib/client/use-current-access", () => ({
  useCurrentAccess: () => ({
    role: mockRole,
    permissions: mockRole === "采购" ? ["purchase_order.view"] : ["purchase_order.view", "purchase_order.restore", "purchase_order.delete"],
    loading: false,
    hasPermission: (code: string) =>
      mockRole !== "采购" || code === "purchase_order.view",
    hasAnyPermission: (codes: readonly string[]) =>
      mockRole !== "采购" || codes.includes("purchase_order.view"),
  }),
}));

const order: PurchaseOrder = {
  id: 1,
  code: "PO-0001",
  purchaseDate: "2026-12-08T00:00:00.000Z",
  storeId: 1,
  storeName: "总店",
  store: { id: 1, name: "总店" },
  supplierId: 2,
  supplier: { id: 2, name: "测试供应商" },
  supplierName: "测试供应商",
  documentNo: "DN-001",
  purchaserName: "张师傅",
  payerName: "李师傅",
  remark: "次日送达",
  status: "已作废",
  totalAmount: 100,
  itemCount: 1,
  version: 2,
  voidedReason: "录入错误",
  voidedAt: "2026-12-08T10:00:00.000Z",
  voidedBy: { name: "管理员", username: "admin" },
  createdAt: "2026-12-08T09:00:00.000Z",
  updatedAt: "2026-12-08T10:00:00.000Z",
  revisionCount: 2,
  createdBy: { name: "张浩", username: "zhang" },
  updatedBy: { name: "张浩", username: "zhang" },
  items: [{
    ingredientId: 1,
    ingredientName: "土豆",
    ingredientKind: "food",
    ingredientCategory: "VEG-01",
    brand: null,
    expenseCategory: "每日鲜采",
    spec: "散称",
    qty: 10,
    purchaseUnit: "斤",
    unitPrice: 10,
    amount: 100,
    stockUnit: "斤",
    stockQtyPerPurchase: 1,
    stockQty: 10,
    gramsPerStockUnit: 500,
    totalGrams: 5000,
    conversionNote: null,
    remark: null,
    sortOrder: 0,
  }],
};

describe("PurchaseOrderDetailSheet", () => {
  it("头部摘要不重复，基本信息使用三列单据信息", () => {
    render(<PurchaseOrderDetailSheet order={order} open onOpenChange={jest.fn()} onChanged={jest.fn()} />);
    expect(screen.getAllByText("总店")).toHaveLength(1);
    expect(screen.getAllByText("测试供应商")).toHaveLength(1);
    expect(screen.getByText("单据信息")).toBeInTheDocument();
    expect(screen.getByText("实际采购人")).toBeInTheDocument();
    expect(screen.getByText("创建时间")).toBeInTheDocument();
    expect(screen.getByText("作废原因")).toBeInTheDocument();
    expect(screen.queryByText("单据编号")).not.toBeInTheDocument();
    expect(screen.queryByText("最近更新")).not.toBeInTheDocument();
    expect(screen.queryByText("修订次数")).not.toBeInTheDocument();
    expect(screen.queryByText("v2")).not.toBeInTheDocument();
  });

  it("管理员在已作废单可见删除和撤销作废", () => {
    mockRole = "系统管理员";
    render(<PurchaseOrderDetailSheet order={order} open onOpenChange={jest.fn()} onChanged={jest.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "撤销作废" }));
    expect(screen.getByText("确认撤销作废")).toBeInTheDocument();
  });

  it("采购角色在已作废单不显示删除和撤销作废", () => {
    mockRole = "采购";
    render(<PurchaseOrderDetailSheet order={order} open onOpenChange={jest.fn()} onChanged={jest.fn()} />);
    expect(screen.queryByRole("button", { name: "删除" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "撤销作废" })).not.toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "关闭" }).length).toBeGreaterThan(0);
  });
});
