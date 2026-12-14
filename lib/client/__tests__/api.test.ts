import {
  ApiError,
  apiDelete,
  apiDownload,
  apiFetch,
  apiGet,
  apiGetPaginated,
  apiPatch,
  apiPost,
} from "../api";

describe("API 客户端契约", () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it("GET 自动解析 success.data", async () => {
    global.fetch = jest.fn(async () => new Response(
      JSON.stringify({ success: true, data: { id: 1, name: "土豆" } }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    ));

    await expect(apiGet<{ id: number; name: string }>("/api/ingredients/1")).resolves.toEqual({
      id: 1,
      name: "土豆",
    });
    expect(global.fetch).toHaveBeenCalledWith("/api/ingredients/1", expect.objectContaining({ method: "GET" }));
  });

  it("POST 自动序列化 JSON 并设置 Content-Type", async () => {
    global.fetch = jest.fn(async () => new Response(
      JSON.stringify({ success: true, data: { id: 2 } }),
      { status: 201, headers: { "Content-Type": "application/json" } }
    ));

    await expect(apiPost<{ id: number }>("/api/purchase-orders", { storeId: 1 })).resolves.toEqual({ id: 2 });
    const init = (global.fetch as jest.Mock).mock.calls[0][1] as RequestInit;
    expect(init.method).toBe("POST");
    expect(init.body).toBe(JSON.stringify({ storeId: 1 }));
    expect(new Headers(init.headers).get("Content-Type")).toBe("application/json");
  });

  it("apiFetch 保留已序列化的 JSON 字符串请求体", async () => {
    global.fetch = jest.fn(async () => new Response(null, { status: 204 }));
    const body = JSON.stringify({ storeId: 1 });

    await apiFetch("/api/example", { method: "POST", body });

    const init = (global.fetch as jest.Mock).mock.calls[0][1] as RequestInit;
    expect(init.body).toBe(body);
    expect(new Headers(init.headers).get("Content-Type")).toBe("application/json");
  });

  it("apiFetch 不为无请求体的调用注入额外参数", async () => {
    global.fetch = jest.fn(async () => new Response(null, { status: 204 }));

    await apiFetch("/api/example");

    expect(global.fetch).toHaveBeenCalledWith("/api/example");
  });

  it("apiFetch 序列化对象且不覆盖调用方声明的 Content-Type", async () => {
    global.fetch = jest.fn(async () => new Response(null, { status: 204 }));

    await apiFetch("/api/example", {
      method: "PATCH",
      headers: { "Content-Type": "application/merge-patch+json" },
      body: { name: "土豆" },
    });

    const init = (global.fetch as jest.Mock).mock.calls[0][1] as RequestInit;
    expect(init.body).toBe(JSON.stringify({ name: "土豆" }));
    expect(new Headers(init.headers).get("Content-Type")).toBe("application/merge-patch+json");
  });

  it("apiFetch 原样传递 FormData 且不设置 JSON Content-Type", async () => {
    global.fetch = jest.fn(async () => new Response(null, { status: 204 }));
    const body = new FormData();
    body.append("name", "采购清单");

    await apiFetch("/api/example", { method: "POST", body });

    const init = (global.fetch as jest.Mock).mock.calls[0][1] as RequestInit;
    expect(init.body).toBe(body);
    expect(new Headers(init.headers).has("Content-Type")).toBe(false);
  });

  it("PATCH 与 DELETE 使用对应方法并保留业务载荷", async () => {
    global.fetch = jest.fn(async () => new Response(
      JSON.stringify({ success: true, data: { ok: true } }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    ));

    await apiPatch("/api/purchase-orders/1", { version: 2 });
    await apiDelete("/api/purchase-orders/1", { reason: "录入错误" });

    const calls = (global.fetch as jest.Mock).mock.calls;
    expect(calls[0][1]).toMatchObject({ method: "PATCH", body: JSON.stringify({ version: 2 }) });
    expect(calls[1][1]).toMatchObject({ method: "DELETE", body: JSON.stringify({ reason: "录入错误" }) });
  });

  it("分页响应统一转换为 ApiList", async () => {
    global.fetch = jest.fn(async () => new Response(
      JSON.stringify({
        success: true,
        data: [{ id: 1 }],
        pagination: { page: 2, pageSize: 10, totalItems: 21, totalPages: 3 },
      }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    ));

    await expect(apiGetPaginated<{ id: number }>("/api/purchase-orders?page=2")).resolves.toEqual({
      items: [{ id: 1 }],
      page: 2,
      pageSize: 10,
      totalItems: 21,
      totalPages: 3,
    });
  });

  it("业务错误抛出带状态码和错误码的 ApiError", async () => {
    global.fetch = jest.fn(async () => new Response(
      JSON.stringify({ success: false, error: "采购单已被其他人修改", code: "CONFLICT" }),
      { status: 409, headers: { "Content-Type": "application/json" } }
    ));

    await expect(apiPatch("/api/purchase-orders/1", { version: 1 })).rejects.toMatchObject({
      name: "ApiError",
      message: "采购单已被其他人修改",
      status: 409,
      code: "CONFLICT",
    });
  });

  it("HTTP 错误优先使用服务端 message", async () => {
    global.fetch = jest.fn(async () => new Response(
      JSON.stringify({ success: false, message: "没有权限", code: "FORBIDDEN" }),
      { status: 403, headers: { "Content-Type": "application/json" } }
    ));

    await expect(apiGet("/api/users")).rejects.toBeInstanceOf(ApiError);
    await expect(apiGet("/api/users")).rejects.toMatchObject({ message: "没有权限", status: 403 });
  });

  it("401 统一转换为登录过期错误", async () => {
    global.fetch = jest.fn(async () => new Response(
      JSON.stringify({ success: false, error: "未登录或登录已过期" }),
      { status: 401, headers: { "Content-Type": "application/json" } }
    ));

    await expect(apiGet("/api/purchase-orders")).rejects.toMatchObject({
      message: "登录已过期，请重新登录",
      status: 401,
      code: "UNAUTHORIZED",
    });
  });

  it("下载响应解析文件名与 Blob", async () => {
    global.fetch = jest.fn(async () => new Response("a,b\n1,2\n", {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": "attachment; filename*=UTF-8''%E9%87%87%E8%B4%AD.csv",
      },
    }));

    const result = await apiDownload("/api/purchase-orders/export");
    expect(result.filename).toBe("采购.csv");
    expect(result.contentType).toContain("text/csv");
    await expect(result.blob.text()).resolves.toBe("a,b\n1,2\n");
  });
});
