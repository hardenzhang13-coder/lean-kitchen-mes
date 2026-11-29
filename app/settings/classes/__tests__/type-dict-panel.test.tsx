/** @jest-environment jsdom */

import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";

import { TypeDictPanel } from "../_components/type-dict-panel";

const dictRows = [
  {
    id: 1,
    domain: "spice",
    name: "东方香料",
    description: "中式烹饪常用香料",
    isActive: true,
    sortOrder: 1,
  },
  {
    id: 2,
    domain: "spice",
    name: "西方香料",
    description: null,
    isActive: false,
    sortOrder: 2,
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
  fetchMock.mockImplementation(async () => jsonResponse({ success: true, data: dictRows }));
});

describe("TypeDictPanel（原材料类型字典面板）", () => {
  it("按 domain 拉取字典并渲染名称与状态", async () => {
    render(<TypeDictPanel domain="spice" />);
    await flush();

    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("/api/ingredient-types?domain=spice&includeInactive=1")
    );
    expect(screen.getByText("东方香料")).toBeInTheDocument();
    expect(screen.getByText("西方香料")).toBeInTheDocument();
    expect(screen.getByText("启用中")).toBeInTheDocument();
    expect(screen.getByText("已停用")).toBeInTheDocument();
  });

  it("新增提交携带当前 domain", async () => {
    render(<TypeDictPanel domain="spice" />);
    await flush();

    fireEvent.click(screen.getByRole("button", { name: /新增类型/ }));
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

  it("删除被引用时展示后端 409 文案", async () => {
    render(<TypeDictPanel domain="spice" />);
    await flush();

    const deleteButtons = screen.getAllByRole("button", { name: /删除/ });
    fireEvent.click(deleteButtons[0]);
    fetchMock.mockImplementation(async () =>
      jsonResponse({ error: "该类型已被 2 个原材料、1 个产物引用，不可删除；如不再使用请改为停用" }, false, 409)
    );
    fireEvent.click(screen.getByRole("button", { name: "删除" }));
    await flush();

    await waitFor(() => {
      expect(screen.getByText(/不可删除/)).toBeInTheDocument();
    });
  });
});
