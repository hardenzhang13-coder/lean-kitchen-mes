/** @jest-environment jsdom */

import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import SeasoningIngredientsPage from "@/app/ingredients/seasoning/page";

jest.mock("next/navigation", () => ({
  useRouter: () => ({
    push: jest.fn(),
    replace: mockRouterReplace,
    refresh: jest.fn(),
    back: jest.fn(),
  }),
  useSearchParams: () => currentSearchParams,
  usePathname: () => "/ingredients/seasoning",
}));

const mockRouterReplace = jest.fn();
let currentSearchParams = new URLSearchParams();

const typeTree = [
  {
    id: 1,
    domain: "seasoning",
    name: "单品调料",
    description: null,
    isActive: true,
    sortOrder: 1,
    children: [
      {
        id: 11,
        parentId: 1,
        name: "盐类",
        description: null,
        isActive: true,
        isSystem: false,
        sortOrder: 1,
      },
      {
        id: 12,
        parentId: 1,
        name: "未细分",
        description: null,
        isActive: true,
        isSystem: true,
        sortOrder: 2147483647,
      },
    ],
  },
  {
    id: 2,
    domain: "seasoning",
    name: "复合调料",
    description: null,
    isActive: true,
    sortOrder: 2,
    children: [],
  },
  {
    id: 3,
    domain: "seasoning",
    name: "成品酱料",
    description: null,
    isActive: true,
    sortOrder: 3,
    children: [
      {
        id: 31,
        parentId: 3,
        name: "复合酱",
        description: null,
        isActive: true,
        isSystem: false,
        sortOrder: 1,
      },
    ],
  },
];

const rawRows = [
  {
    id: 1,
    code: "SEA-0001",
    name: "盐",
    alias: "海盐",
    seasoningType: "单品调料",
    ingredientTypeL1Id: 1,
    ingredientTypeL1: typeTree[0],
    purchaseSpec: "500g/袋",
    purchaseUnit: "袋",
    stockUnit: "斤",
    unitsPerPurchase: 1,
    latestRefPrice: 2,
    pricePerJin: 2,
    defaultSupplierId: null,
  },
];

const productRows = [
  {
    id: 50,
    code: "SP-0001",
    name: "细盐•500g",
    productType: "盐类",
    productTypeId: 11,
    productTypeRef: {
      ...typeTree[0].children[0],
      parent: { id: 1, name: "单品调料", domain: "seasoning" },
    },
    packageSpec: 500,
    yieldRate: 100,
    unitPrice: 2,
    processingFeePerJin: null,
    grossMarginRate: 0,
    outPricePerJin: 2,
    standardPackagePrice: 2,
    sourceIngredient: {
      id: 1,
      code: "SEA-0001",
      name: "盐",
      purchaseSpec: "500g/袋",
      pricePerJin: 2,
      seasoningType: "盐类",
      ingredientTypeL1Id: 1,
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

describe("调味品页签", () => {
  it("顶部只有调味品、调料清单、酱料清单三个页签", async () => {
    render(<SeasoningIngredientsPage />);
    await waitFor(() =>
      expect(screen.getByRole("tab", { name: "调味品" })).toBeInTheDocument()
    );
    expect(screen.getByRole("tab", { name: "调料清单" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "酱料清单" })).toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: /全部调味品/ })).not.toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "调味品" })).toHaveAttribute(
      "aria-selected",
      "true"
    );
  });

  it("原料清单使用一级分类筛选器且不展示二级分类", async () => {
    render(<SeasoningIngredientsPage />);
    await waitFor(() => expect(screen.getByText("盐")).toBeInTheDocument());
    expect(screen.getByRole("button", { name: "分类筛选" })).toBeInTheDocument();
    const headers = screen
      .getAllByRole("columnheader")
      .map((cell) => cell.textContent?.trim());
    expect(headers).toContain("一级分类");
    expect(headers).not.toContain("二级分类");
    expect(headers).not.toContain("调料分类");
  });

  it("调料清单请求全部调味品产物", async () => {
    currentSearchParams = new URLSearchParams("tab=products");
    render(<SeasoningIngredientsPage />);
    await waitFor(() => expect(screen.getByText("细盐•500g")).toBeInTheDocument());
    expect(
      requests("/api/seasoning-products?").some(
        (u) => u.includes("sourceKind=seasoning") && !u.includes("typeL1Id=")
      )
    ).toBe(true);
  });

  it("酱料清单固定筛选成品酱料一级分类", async () => {
    currentSearchParams = new URLSearchParams("tab=sauces");
    render(<SeasoningIngredientsPage />);
    await waitFor(() => expect(screen.getByText("细盐•500g")).toBeInTheDocument());
    expect(
      requests("/api/seasoning-products?").some(
        (u) => u.includes("sourceKind=seasoning") && u.includes("typeL1Id=3")
      )
    ).toBe(true);
  });

  it("旧 tab 参数兼容为新页签", async () => {
    currentSearchParams = new URLSearchParams(
      `tab=${encodeURIComponent("单品调料")}`
    );
    render(<SeasoningIngredientsPage />);
    await waitFor(() =>
      expect(mockRouterReplace).toHaveBeenCalledWith(
        "/ingredients/seasoning?tab=products"
      )
    );
  });

  it("点击页签写回 URL", async () => {
    render(<SeasoningIngredientsPage />);
    await waitFor(() =>
      expect(screen.getByRole("tab", { name: "酱料清单" })).toBeInTheDocument()
    );
    fireEvent.click(screen.getByRole("tab", { name: "酱料清单" }));
    expect(mockRouterReplace).toHaveBeenCalledWith(
      "/ingredients/seasoning?tab=sauces"
    );
  });
});
