/** @jest-environment jsdom */

import { render, screen, waitFor } from "@testing-library/react";
import { PurchasePageClient } from "../purchase-page-client";

let mockPermissions: string[] = [];

jest.mock("next/navigation", () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn() }),
  useSearchParams: () => new URLSearchParams("tab=orders"),
}));

jest.mock("@/lib/client/use-current-access", () => ({
  useCurrentAccess: () => ({
    role: "只读角色",
    permissions: mockPermissions,
    loading: false,
    hasPermission: (code: string) => mockPermissions.includes(code),
    hasAnyPermission: (codes: readonly string[]) => codes.some((code) => mockPermissions.includes(code)),
  }),
}));

jest.mock("@/lib/client/api", () => ({
  apiGet: jest.fn(async () => []),
  apiGetPaginated: jest.fn(async () => ({
    items: [],
    page: 1,
    pageSize: 10,
    totalItems: 0,
    totalPages: 1,
  })),
}));

describe("采购页 RBAC 按钮显隐", () => {
  it("仅拥有查看权限时隐藏新增采购单与导出数据按钮", async () => {
    mockPermissions = ["purchase_order.view"];
    render(<PurchasePageClient />);
    await waitFor(() => {
      expect(screen.getByText("暂无采购单")).toBeInTheDocument();
    });
    expect(screen.queryByRole("button", { name: "新增采购单" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "导出数据" })).not.toBeInTheDocument();
  });

  it("拥有新增与导出权限时展示对应按钮", async () => {
    mockPermissions = ["purchase_order.view", "purchase_order.create", "purchase_order.export"];
    render(<PurchasePageClient />);
    await waitFor(() => {
      expect(screen.getByText("暂无采购单")).toBeInTheDocument();
    });
    expect(screen.getByRole("button", { name: "新增采购单" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "导出数据" })).toBeInTheDocument();
  });
});
