/** @jest-environment jsdom */

import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";

import { TypeDictPanel } from "../_components/type-dict-panel";

const dictRows = [
  {
    id: 1,
    code: "SPI-01",
    domain: "spice",
    name: "东方香料",
    description: "中式烹饪常用香料",
    isActive: true,
    sortOrder: 1,
    children: [
      {
        id: 11,
        code: "SPI-01-001",
        parentId: 1,
        name: "芳香类",
        description: null,
        isActive: true,
        isSystem: false,
        sortOrder: 1,
      },
      {
        id: 12,
        code: "SPI-01-002",
        parentId: 1,
        name: "未细分",
        description: "历史数据迁移占位",
        isActive: true,
        isSystem: true,
        sortOrder: 2147483647,
      },
    ],
  },
  {
    id: 2,
    code: "SPI-02",
    domain: "spice",
    name: "西方香料",
    description: null,
    isActive: false,
    sortOrder: 2,
    children: [],
  },
];

const fetchMock = jest.fn<Promise<Response>, Parameters<typeof fetch>>();

function jsonResponse(body: unknown, ok = true, status = 200): Response {
  return { ok, status, json: async () => body } as Response;
}

async function flush() {
  await act(async () => {
    await Promise.resolve();
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  global.fetch = fetchMock;
  fetchMock.mockImplementation(async () =>
    jsonResponse({ success: true, data: dictRows })
  );
});

describe("TypeDictPanel（两级原材料分类）", () => {
  it("按 domain 拉取分类树并渲染一级及展开后的二级", async () => {
    render(<TypeDictPanel domain="spice" />);
    await flush();

    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("/api/ingredient-types?domain=spice&includeInactive=1"),
      expect.objectContaining({ cache: "no-store" })
    );
    expect(screen.getByText("东方香料")).toBeInTheDocument();
    expect(screen.getByText("西方香料")).toBeInTheDocument();
    expect(screen.getByText("SPI-01")).toBeInTheDocument();

    const codeCell = screen.getByText("SPI-01").closest("td");
    const nameCell = screen.getByText("东方香料").closest("td");
    expect(codeCell).not.toBeNull();
    expect(nameCell).not.toBeNull();
    expect(
      within(codeCell as HTMLElement).getByRole("button", {
        name: "展开 东方香料",
      })
    ).toBeInTheDocument();
    expect(within(nameCell as HTMLElement).queryByRole("button")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "展开 东方香料" }));
    expect(screen.getByText("芳香类")).toBeInTheDocument();
    expect(screen.getByText("SPI-01-001")).toBeInTheDocument();
    expect(screen.getByText("未细分")).toBeInTheDocument();
    expect(screen.getByText("系统保留")).toBeInTheDocument();
  });

  it("新增一级提交携带当前 domain", async () => {
    render(<TypeDictPanel domain="spice" />);
    await flush();

    fireEvent.click(screen.getByRole("button", { name: /新增一级分类/ }));
    fireEvent.change(screen.getByPlaceholderText("如 东方香料"), {
      target: { value: "南亚香料" },
    });
    fetchMock.mockImplementation(async () => jsonResponse({ id: 3 }, true, 201));
    fireEvent.click(screen.getByRole("button", { name: "保存" }));
    await flush();

    const postCall = fetchMock.mock.calls.find(
      ([url, init]) => url === "/api/ingredient-types" && init?.method === "POST"
    );
    expect(postCall).toBeDefined();
    expect(JSON.parse(String(postCall?.[1]?.body))).toEqual({
      name: "南亚香料",
      description: null,
      domain: "spice",
    });
  });

  it("在一级行内新增二级时提交 parentId", async () => {
    render(<TypeDictPanel domain="spice" />);
    await flush();
    fireEvent.click(screen.getByRole("button", { name: "展开 东方香料" }));

    const addButtons = screen.getAllByRole("button", { name: /添加二级/ });
    fireEvent.click(addButtons[0]);
    fireEvent.change(screen.getByPlaceholderText("如 芳香类"), {
      target: { value: "辛香类" },
    });
    fetchMock.mockImplementation(async () => jsonResponse({ id: 13 }, true, 201));
    fireEvent.click(screen.getByRole("button", { name: "保存" }));
    await flush();

    const postCall = fetchMock.mock.calls.find(
      ([url, init]) => url === "/api/ingredient-types" && init?.method === "POST"
    );
    expect(JSON.parse(String(postCall?.[1]?.body))).toEqual({
      name: "辛香类",
      description: null,
      parentId: 1,
    });
  });

  it("删除被引用时展示后端 409 文案", async () => {
    render(<TypeDictPanel domain="spice" />);
    await flush();

    const deleteButtons = screen.getAllByRole("button", { name: /删除/ });
    fireEvent.click(deleteButtons[0]);
    fetchMock.mockImplementation(async () =>
      jsonResponse(
        {
          error:
            "该一级分类及其二级分类已被 2 个原料、1 个产物引用，不可删除；如不再使用请改为停用",
        },
        false,
        409
      )
    );
    fireEvent.click(screen.getByRole("button", { name: "删除" }));
    await flush();

    await waitFor(() => {
      expect(screen.getByText(/不可删除/)).toBeInTheDocument();
    });
  });
});
