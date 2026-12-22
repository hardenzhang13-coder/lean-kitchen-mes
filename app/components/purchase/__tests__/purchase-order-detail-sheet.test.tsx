/** @jest-environment jsdom */

import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { PurchaseOrderDetailSheet } from "../purchase-order-detail-sheet";
import type { PurchaseOrder, PurchaseOrderRevision } from "../purchase-types";

let mockPermissions: string[] = [
  "purchase_order.view",
  "purchase_order.update",
  "purchase_order.void",
  "purchase_order.restore",
  "purchase_order.delete",
];

jest.mock("next/navigation", () => ({
  useRouter: () => ({ push: jest.fn() }),
}));

jest.mock("@/lib/client/use-current-access", () => ({
  useCurrentAccess: () => ({
    role: "测试角色",
    permissions: mockPermissions,
    loading: false,
    hasPermission: (code: string) => mockPermissions.includes(code),
    hasAnyPermission: (codes: readonly string[]) => codes.some((code) => mockPermissions.includes(code)),
  }),
}));

const mockRevisions: PurchaseOrderRevision[] = [
  {
    id: 2,
    orderId: 1,
    version: 2,
    action: "UPDATE",
    actorName: "张浩",
    reason: "改价核对",
    createdAt: "2026-12-08T10:00:00.000Z",
    snapshot: {
      code: "PO-0001",
      purchaseDate: "2026-12-08",
      storeName: "总店",
      supplierName: "测试供应商",
      status: "正常",
      totalAmount: 120,
      itemCount: 1,
      version: 2,
      items: [{
        id: 2,
        ingredientId: 1,
        ingredientName: "土豆",
        expenseCategory: "每日鲜采",
        spec: "散称",
        qty: 12,
        purchaseUnit: "斤",
        unitPrice: 10,
        amount: 120,
      }],
    },
  },
  {
    id: 1,
    orderId: 1,
    version: 1,
    action: "CREATE",
    actorName: "张浩",
    reason: null,
    createdAt: "2026-12-08T09:00:00.000Z",
    snapshot: {
      code: "PO-0001",
      purchaseDate: "2026-12-08",
      storeName: "总店",
      supplierName: "测试供应商",
      status: "正常",
      totalAmount: 100,
      itemCount: 1,
      version: 1,
      items: [{
        id: 1,
        ingredientId: 1,
        ingredientName: "土豆",
        expenseCategory: "每日鲜采",
        spec: "散称",
        qty: 10,
        purchaseUnit: "斤",
        unitPrice: 10,
        amount: 100,
      }],
    },
  },
];

jest.mock("@/lib/client/api", () => ({
  apiDelete: jest.fn(),
  apiPost: jest.fn(),
  apiGetPaginated: jest.fn(async () => ({
    items: mockRevisions,
    page: 1,
    pageSize: 100,
    totalItems: mockRevisions.length,
    totalPages: 1,
  })),
}));

const voidedOrder: PurchaseOrder = {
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

const normalOrder: PurchaseOrder = {
  ...voidedOrder,
  status: "正常",
  voidedReason: null,
  voidedAt: null,
  voidedBy: null,
};

describe("PurchaseOrderDetailSheet", () => {
  beforeEach(() => {
    mockPermissions = [
      "purchase_order.view",
      "purchase_order.update",
      "purchase_order.void",
      "purchase_order.restore",
      "purchase_order.delete",
    ];
  });

  it("头部摘要不重复，基本信息使用三列单据信息", () => {
    render(<PurchaseOrderDetailSheet order={voidedOrder} open onOpenChange={jest.fn()} onChanged={jest.fn()} />);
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
    render(<PurchaseOrderDetailSheet order={voidedOrder} open onOpenChange={jest.fn()} onChanged={jest.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "撤销作废" }));
    expect(screen.getByText("确认撤销作废")).toBeInTheDocument();
  });

  it("采购角色在已作废单不显示删除和撤销作废，在正常单无作废权限时不显示作废按钮", () => {
    mockPermissions = ["purchase_order.view", "purchase_order.update"];
    const { rerender } = render(
      <PurchaseOrderDetailSheet order={voidedOrder} open onOpenChange={jest.fn()} onChanged={jest.fn()} />
    );
    expect(screen.queryByRole("button", { name: "删除" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "撤销作废" })).not.toBeInTheDocument();

    rerender(<PurchaseOrderDetailSheet order={normalOrder} open onOpenChange={jest.fn()} onChanged={jest.fn()} />);
    expect(screen.queryByRole("button", { name: "作废" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "编辑" })).toBeInTheDocument();
  });

  it("修订记录选中 v2 展示 v1→v2 旧值删除线与新值高亮对比，选中 v1 展示初始快照", async () => {
    render(<PurchaseOrderDetailSheet order={normalOrder} open onOpenChange={jest.fn()} onChanged={jest.fn()} />);
    fireEvent.click(screen.getByRole("tab", { name: /修订记录/ }));

    const v2Cell = await screen.findByText("v2");
    fireEvent.click(v2Cell);

    await waitFor(() => {
      expect(screen.getByText("版本对比 v1 → v2")).toBeInTheDocument();
    });
    expect(screen.getByText("明细修改 1 项")).toBeInTheDocument();
    expect(screen.getByText("10 斤")).toHaveClass("line-through");
    expect(screen.getByText("12 斤")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "仅看变更" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "完整快照" })).toHaveAttribute("aria-pressed", "false");

    fireEvent.click(screen.getByRole("button", { name: "完整快照" }));
    expect(screen.getByRole("button", { name: "完整快照" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("采购单号")).toBeInTheDocument();

    fireEvent.click(screen.getByText("v1"));
    expect(await screen.findByText("初始快照 v1")).toBeInTheDocument();
    expect(screen.getByText("初始创建")).toBeInTheDocument();
  });
});
