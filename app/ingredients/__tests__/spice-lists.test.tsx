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

const typeTree = [
  {
    id: 4,
    domain: "spice",
    name: "东方香料",
    description: null,
    isActive: true,
    sortOrder: 1,
    children: [
      {
        id: 41,
        parentId: 4,
        name: "芳香类",
        description: null,
        isActive: true,
        isSystem: false,
        sortOrder: 1,
      },
      {
        id: 42,
        parentId: 4,
        name: "未细分",
        description: null,
        isActive: true,
        isSystem: true,
        sortOrder: 2147483647,
      },
    ],
  },
  {
    id: 5,
    domain: "spice",
    name: "西方香料",
    description: null,
    isActive: true,
    sortOrder: 2,
    children: [],
  },
];

const rawRows = [
  {
    id: 1,
    code: "SPI-0001",
    name: "干八角",
    alias: "广西八角",
    seasoningType: "东方香料",
    ingredientTypeL1Id: 4,
    ingredientTypeL1: typeTree[0],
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
    productType: "芳香类",
    productTypeId: 41,
    productTypeRef: {
      ...typeTree[0].children[0],
      parent: { id: 4, name: "东方香料", domain: "spice" },
    },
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
      purchaseSpec: "500g/袋",
      pricePerJin: 30,
      seasoningType: "芳香类",
      ingredientTypeL1Id: 4,
      ingredientTypeL1: typeTree[0],
    },
  },
];

beforeEach(() => {
  currentSearchParams = new URLSearchParams();
  mockRouterReplace.mockClear();
  global.fetch = jest.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes("/api/ingredient-types")) {
      return { ok: true, json: async () => ({ data: typeTree }) } as Response;
    }
    if (url.includes("/api/units")) {
      return {
        ok: true,
        json: async () => ({ data: [{ id: 1, name: "斤", category: "重量" }] }),
      } as Response;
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

function requests(fragment: string) {
  return (global.fetch as jest.Mock).mock.calls
    .map(([input]) => String(input))
    .filter((url) => url.includes(fragment));
}

describe("香料页签", () => {
  it("顶部只有香料、香料清单两个页签", async () => {
    render(<SpiceIngredientsPage />);
    await waitFor(() =>
      expect(screen.getByRole("tab", { name: "香料" })).toBeInTheDocument()
    );
    expect(screen.getByRole("tab", { name: "香料清单" })).toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: /全部香料/ })).not.toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "香料" })).toHaveAttribute(
      "aria-selected",
      "true"
    );
  });

  it("香料原料列表只展示一级分类并带分类筛选器", async () => {
    render(<SpiceIngredientsPage />);
    await waitFor(() => expect(screen.getByText("干八角")).toBeInTheDocument());
    expect(screen.getAllByRole("combobox").length).toBeGreaterThanOrEqual(2);
    const headers = screen
      .getAllByRole("columnheader")
      .map((cell) => cell.textContent?.trim());
    expect(headers).toContain("一级分类");
    expect(headers).not.toContain("二级分类");
  });

  it("香料清单请求全部香料域产物", async () => {
    currentSearchParams = new URLSearchParams("tab=products");
    render(<SpiceIngredientsPage />);
    await waitFor(() => expect(screen.getByText("八角粉•500g")).toBeInTheDocument());
    expect(
      requests("/api/seasoning-products?").some(
        (u) => u.includes("sourceKind=spice") && !u.includes("typeL1Id=")
      )
    ).toBe(true);
  });

  it("旧 tab 参数兼容到香料清单", async () => {
    currentSearchParams = new URLSearchParams(
      `tab=${encodeURIComponent("东方香料")}`
    );
    render(<SpiceIngredientsPage />);
    await waitFor(() =>
      expect(mockRouterReplace).toHaveBeenCalledWith(
        "/ingredients/spice?tab=products"
      )
    );
  });

  it("点击页签写回 URL", async () => {
    render(<SpiceIngredientsPage />);
    await waitFor(() =>
      expect(screen.getByRole("tab", { name: "香料清单" })).toBeInTheDocument()
    );
    fireEvent.click(screen.getByRole("tab", { name: "香料清单" }));
    expect(mockRouterReplace).toHaveBeenCalledWith(
      "/ingredients/spice?tab=products"
    );
  });
});
