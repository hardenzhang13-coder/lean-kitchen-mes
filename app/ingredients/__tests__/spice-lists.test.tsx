/** @jest-environment jsdom */

import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import SpiceIngredientsPage from "@/app/ingredients/spice/page";

jest.mock("next/navigation", () => ({
  useRouter: () => ({
    push: jest.fn(),
    replace: mockRouterReplace,
    refresh: jest.fn(),
    back: jest.fn(),
  }),
  useSearchParams: () => currentSearchParams,
  usePathname: () => "/ingredients/spice",
}));

const mockRouterReplace = jest.fn();

let currentSearchParams = new URLSearchParams();

const units = [{ id: 1, name: "斤", category: "重量" }];

const spiceTypeRows = [
  { name: "东方香料", description: null, isActive: true, sortOrder: 1 },
  { name: "西方香料", description: null, isActive: true, sortOrder: 2 },
];

const rawRows = [
  {
    id: 1,
    code: "SPI-0001",
    name: "干八角",
    alias: "广西八角",
    seasoningType: "东方香料",
    purchaseSpec: "500g/袋",
    purchaseUnit: "袋",
    stockUnit: "斤",
    unitsPerPurchase: 1,
    latestRefPrice: 30,
    pricePerJin: 30,
    defaultSupplierId: null,
  },
];

const productRows = [
  {
    id: 60,
    code: "SP-0101",
    name: "八角粉•500g",
    productType: "东方香料",
    packageSpec: 500,
    yieldRate: 95,
    unitPrice: 32,
    processingFeePerJin: null,
    grossMarginRate: 0,
    outPricePerJin: 32,
    standardPackagePrice: 32,
    sourceIngredient: {
      id: 1,
      code: "SPI-0001",
      name: "干八角",
      purchaseSpec: null,
      pricePerJin: 30,
      seasoningType: "东方香料",
    },
  },
];

beforeEach(() => {
  currentSearchParams = new URLSearchParams();
  mockRouterReplace.mockClear();
  global.fetch = jest.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes("/api/ingredient-types")) {
      return { ok: true, json: async () => ({ data: spiceTypeRows }) } as Response;
    }
    if (url.includes("/api/units")) {
      return { ok: true, json: async () => ({ data: units }) } as Response;
    }
    if (url.includes("/api/ingredients?")) {
      return {
        ok: true,
        json: async () => ({
          data: rawRows,
          pagination: { totalItems: 1, totalPages: 1, page: 1, pageSize: 20 },
        }),
      } as Response;
    }
    if (url.includes("/api/seasoning-products?")) {
      return {
        ok: true,
        json: async () => ({
          data: productRows,
          pagination: { totalItems: 1, totalPages: 1, page: 1, pageSize: 20 },
        }),
      } as Response;
    }
    throw new Error(`Unexpected request: ${url}`);
  }) as jest.MockedFunction<typeof fetch>;
});

function rawListRequests() {
  return (global.fetch as jest.MockedFunction<typeof fetch>).mock.calls
    .map(([input]) => String(input))
    .filter((url) => url.includes("/api/ingredients?"));
}

function productListRequests() {
  return (global.fetch as jest.MockedFunction<typeof fetch>).mock.calls
    .map(([input]) => String(input))
    .filter((url) => url.includes("/api/seasoning-products?"));
}

describe("香料清单", () => {
  it("默认进入全部香料 Tab：原料层列表 kind=spice，类型页签由字典驱动", async () => {
    render(<SpiceIngredientsPage />);

    expect(screen.getByRole("heading", { name: "香料" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "全部香料" })).toHaveAttribute(
      "aria-selected",
      "true"
    );
    // 类型字典异步到达后渲染动态页签
    await waitFor(() =>
      expect(screen.getByRole("tab", { name: "东方香料" })).toBeInTheDocument()
    );
    expect(screen.getByRole("tab", { name: "西方香料" })).toBeInTheDocument();
    expect(screen.getByText("新增香料")).toBeInTheDocument();

    await waitFor(() => expect(screen.getByText("干八角")).toBeInTheDocument());
    await waitFor(() => expect(rawListRequests().length).toBeGreaterThan(0));
    expect(
      rawListRequests().every(
        (u) => u.includes("kind=spice") && !u.includes("l2Code")
      )
    ).toBe(true);
  });

  it("原料层列头使用香料文案（香料名称/香料分类）", async () => {
    render(<SpiceIngredientsPage />);

    await waitFor(() => expect(screen.getByText("干八角")).toBeInTheDocument());
    const headers = screen
      .getAllByRole("columnheader")
      .map((cell) => cell.textContent?.trim());
    expect(headers).toContain("香料名称");
    expect(headers).toContain("香料分类");
    expect(headers).not.toContain("分类");
  });

  it("URL 指定类型页签时按 productType 请求产物列表", async () => {
    currentSearchParams = new URLSearchParams(
      `tab=${encodeURIComponent("东方香料")}`
    );
    render(<SpiceIngredientsPage />);

    await waitFor(() =>
      expect(
        screen.getByRole("tab", { name: "东方香料" })
      ).toHaveAttribute("aria-selected", "true")
    );
    await waitFor(() =>
      expect(productListRequests().length).toBeGreaterThan(0)
    );
    expect(
      productListRequests().some((u) =>
        u.includes(`productType=${encodeURIComponent("东方香料")}`)
      )
    ).toBe(true);

    await waitFor(() =>
      expect(screen.getByText("八角粉•500g")).toBeInTheDocument()
    );
  });

  it("URL tab 为已失效类型时兜底回全部香料", async () => {
    currentSearchParams = new URLSearchParams(
      `tab=${encodeURIComponent("已删除类型")}`
    );
    render(<SpiceIngredientsPage />);

    // 等字典加载完成后仍应停在「全部香料」
    await waitFor(() =>
      expect(screen.getByRole("tab", { name: "东方香料" })).toBeInTheDocument()
    );
    expect(screen.getByRole("tab", { name: "全部香料" })).toHaveAttribute(
      "aria-selected",
      "true"
    );
  });

  it("点击类型页签会更新 URL", async () => {
    render(<SpiceIngredientsPage />);
    await waitFor(() =>
      expect(screen.getByRole("tab", { name: "西方香料" })).toBeInTheDocument()
    );

    fireEvent.click(screen.getByRole("tab", { name: "西方香料" }));
    expect(mockRouterReplace).toHaveBeenCalledWith(
      `/ingredients/spice?tab=${encodeURIComponent("西方香料")}`
    );
  });
});
