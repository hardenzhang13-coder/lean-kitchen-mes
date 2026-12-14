export interface ApiList<T> {
  items: T[];
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
}

export interface ApiResponse<T> {
  success: boolean;
  data?: T | ApiList<T>;
  error?: string;
  code?: string;
}

export interface PaginationMeta {
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
}

export class ApiError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

export type ApiRequestInit = Omit<RequestInit, "body"> & {
  body?: unknown;
};

interface ApiEnvelope<T> {
  success?: boolean;
  data?: T | ApiList<T>;
  error?: string;
  message?: string;
  code?: string;
  pagination?: PaginationMeta;
  [key: string]: unknown;
}

/** 统一网络入口：处理 JSON/FormData、请求头与 401，响应解析仍由调用方按契约处理。 */
export async function apiFetch(url: string, init: ApiRequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  const isFormData = typeof FormData !== "undefined" && init.body instanceof FormData;
  const isSerializedBody = typeof init.body === "string";
  if (init.body !== undefined && !isFormData && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  const body = init.body === undefined
    ? undefined
    : isFormData || isSerializedBody
      ? init.body as FormData | string
      : JSON.stringify(init.body) as BodyInit | undefined;
  const { body: _body, ...requestOptions } = init;
  const requestInit: RequestInit = { ...requestOptions };
  if (body !== undefined) {
    requestInit.headers = headers;
    requestInit.body = body;
  }
  const res = Object.keys(requestInit).length === 0
    ? await fetch(url)
    : await fetch(url, requestInit);
  if (redirectToLoginOnUnauthorized(res)) {
    throw new ApiError("登录已过期，请重新登录", 401, "UNAUTHORIZED");
  }
  return res;
}

async function requestEnvelope<T>(url: string, init: ApiRequestInit = {}): Promise<ApiEnvelope<T>> {
  const res = await apiFetch(url, init);
  if (res.status === 204) return { success: true };

  let json: ApiEnvelope<T> | null = null;
  try {
    json = await res.json() as ApiEnvelope<T>;
  } catch {
    if (res.ok === false) throw new ApiError(`请求失败（HTTP ${res.status}）`, res.status);
    throw new ApiError("响应格式错误", res.status || 200);
  }

  if (res.ok === false || json?.success === false || json?.error) {
    throw new ApiError(
      json?.error || json?.message || `请求失败（HTTP ${res.status}）`,
      res.status || 500,
      json?.code
    );
  }
  return json ?? { success: true };
}

/** 统一请求入口：自动处理 JSON、401、HTTP 错误和业务错误。 */
export async function apiRequest<T>(url: string, init: ApiRequestInit = {}): Promise<T> {
  const json = await requestEnvelope<T>(url, init);
  if (json.success === true) return json.data as T;
  return (json.data ?? json) as T;
}

export function apiGet<T>(url: string, options: ApiRequestInit = {}): Promise<T> {
  return apiRequest<T>(url, { ...options, method: "GET" });
}

export function apiPost<T>(url: string, body?: unknown, options: ApiRequestInit = {}): Promise<T> {
  return apiRequest<T>(url, { ...options, method: "POST", body });
}

export function apiPatch<T>(url: string, body?: unknown, options: ApiRequestInit = {}): Promise<T> {
  return apiRequest<T>(url, { ...options, method: "PATCH", body });
}

export function apiDelete<T>(url: string, body?: unknown, options: ApiRequestInit = {}): Promise<T> {
  return apiRequest<T>(url, { ...options, method: "DELETE", body });
}

export async function apiGetPaginated<T>(url: string, options: ApiRequestInit = {}): Promise<ApiList<T>> {
  const json = await requestEnvelope<T[] | ApiList<T>>(url, { ...options, method: "GET" });
  const data = json.data;
  const pagination = json.pagination;
  if (Array.isArray(data)) {
    return {
      items: data,
      page: pagination?.page ?? 1,
      pageSize: pagination?.pageSize ?? data.length,
      totalItems: pagination?.totalItems ?? data.length,
      totalPages: pagination?.totalPages ?? (data.length ? 1 : 0),
    };
  }
  if (data && typeof data === "object" && "items" in data) {
    return data as ApiList<T>;
  }
  return { items: [], page: 1, pageSize: 0, totalItems: 0, totalPages: 0 };
}

export interface ApiDownloadResult {
  blob: Blob;
  filename: string;
  contentType: string | null;
}

export async function apiDownload(url: string, options: RequestInit = {}): Promise<ApiDownloadResult> {
  const res = await apiFetch(url, options);
  if (res.ok === false) {
    let message = `导出失败（HTTP ${res.status}）`;
    try {
      const json = await res.json() as ApiEnvelope<unknown>;
      message = json.error || json.message || message;
    } catch {
      // 非 JSON 错误响应使用 HTTP 状态文案。
    }
    throw new ApiError(message, res.status);
  }
  const disposition = res.headers.get("Content-Disposition") ?? "";
  const match = disposition.match(/filename\*=UTF-8''([^;]+)/i);
  return {
    blob: await res.blob(),
    filename: match ? decodeURIComponent(match[1]) : "export.csv",
    contentType: res.headers.get("Content-Type"),
  };
}


/**
 * 统一 401 处理：session 过期时跳转登录页并给出人性化提示。
 * 返回 true 表示已处理（调用方应立即返回空结果，避免继续解析错误响应）。
 */
export function redirectToLoginOnUnauthorized(res: Response): boolean {
  if (res.status !== 401) return false;
  if (typeof window !== "undefined") {
    window.location.href = "/login?expired=1";
  }
  return true;
}

/**
 * 解析列表类 API 响应。
 * 兼容：裸数组、{ data: array }、{ data: { items, ...pagination } }、{ success: true, data: ... }
 */
export async function parseList<T>(res: Response): Promise<T[]> {
  if (redirectToLoginOnUnauthorized(res)) return [];
  const json = await res.json();
  if (Array.isArray(json)) return json;
  if (json?.success === true && json.data) {
    const data = json.data as ApiList<T> | T[];
    return Array.isArray(data) ? data : data.items ?? [];
  }
  const data = json?.data;
  if (Array.isArray(data)) return data;
  return data?.items ?? [];
}

/** 解析标准分页响应：{ success, data: T[], pagination }，兼容 data.items 形态。 */
export async function parsePaginated<T>(res: Response): Promise<ApiList<T>> {
  const empty: ApiList<T> = { items: [], page: 1, pageSize: 0, totalItems: 0, totalPages: 0 };
  if (redirectToLoginOnUnauthorized(res)) return empty;
  const json = await res.json();
  const pagination = json?.pagination;
  if (Array.isArray(json)) {
    return { items: json, page: 1, pageSize: json.length, totalItems: json.length, totalPages: json.length ? 1 : 0 };
  }
  if (json?.success === true && json.data) {
    if (Array.isArray(json.data)) {
      return {
        items: json.data,
        page: pagination?.page ?? 1,
        pageSize: pagination?.pageSize ?? json.data.length,
        totalItems: pagination?.totalItems ?? json.data.length,
        totalPages: pagination?.totalPages ?? (json.data.length ? 1 : 0),
      };
    }
    return json.data as ApiList<T>;
  }
  const data = json?.data;
  if (Array.isArray(data)) {
    return {
      items: data,
      page: pagination?.page ?? 1,
      pageSize: pagination?.pageSize ?? data.length,
      totalItems: pagination?.totalItems ?? data.length,
      totalPages: pagination?.totalPages ?? (data.length ? 1 : 0),
    };
  }
  return data?.items ? data as ApiList<T> : empty;
}

/**
 * 解析对象类 API 响应。
 * 兼容：裸对象、{ data: object }、{ success: true, data: object }
 */
export async function parseObject<T>(res: Response): Promise<T | null> {
  if (redirectToLoginOnUnauthorized(res)) return null;
  const json = await res.json();
  if (json?.success === true) return (json.data as T) ?? null;
  if (json && typeof json === "object" && !Array.isArray(json) && !json.error) {
    return (json.data as T) ?? json;
  }
  return null;
}

/**
 * 通用解析，返回标准结构。
 */
export async function parseResponse<T>(
  res: Response
): Promise<{ success: true; data: T } | { success: false; error: string }> {
  if (redirectToLoginOnUnauthorized(res)) {
    return { success: false, error: "登录已过期，请重新登录" };
  }
  const json = await res.json();
  if (json?.success === true) {
    return { success: true, data: json.data as T };
  }
  if (json?.success === false || json?.error) {
    return { success: false, error: json.error as string };
  }
  return { success: true, data: json as T };
}
