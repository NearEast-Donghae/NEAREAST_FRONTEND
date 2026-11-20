const API_BASE_PATH = "/api/v1";
const DEFAULT_TIMEOUT_MS = 20000;
// AI 답변과 도보 경로 계산은 수십 초 걸릴 수 있어서 따로 길게 기다린다
export const SLOW_REQUEST_TIMEOUT_MS = 180000;

type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

type RequestOptions = {
  timeoutMs?: number;
};

export class ApiError extends Error {
  constructor(readonly status: number, readonly detail: unknown) {
    super(`API request failed with status ${status}`);
    this.name = "ApiError";
  }
}

export class NetworkError extends Error {
  constructor(readonly isTimeout: boolean) {
    super(isTimeout ? "API request timed out" : "Cannot reach the API server");
    this.name = "NetworkError";
  }
}

// 백엔드는 로그인을 HttpOnly 쿠키로 유지하고, 상태를 바꾸는 요청마다 CSRF 토큰 헤더를 요구한다.
// 토큰은 새로고침하면 사라지도록 메모리에만 두고, 시작할 때 /users/me 응답으로 다시 받는다.
let csrfToken: string | null = null;

export function setCsrfToken(token: string | null): void {
  csrfToken = token;
}

function buildHeaders(method: HttpMethod, hasBody: boolean): HeadersInit {
  const headers: Record<string, string> = {};

  if (hasBody) {
    headers["Content-Type"] = "application/json";
  }

  const isStateChanging = method !== "GET";
  if (isStateChanging && csrfToken !== null) {
    headers["X-CSRF-Token"] = csrfToken;
  }

  return headers;
}

async function readErrorDetail(response: Response): Promise<unknown> {
  try {
    const errorBody = await response.json();
    return errorBody?.detail ?? null;
  } catch (error) {
    if (error instanceof SyntaxError) return null;
    throw error;
  }
}

async function sendRequest(method: HttpMethod, path: string, body: unknown, timeoutMs: number): Promise<Response> {
  try {
    return await fetch(`${API_BASE_PATH}${path}`, {
      method,
      headers: buildHeaders(method, body !== undefined),
      credentials: "include",
      signal: AbortSignal.timeout(timeoutMs),
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "TimeoutError") throw new NetworkError(true);
    if (error instanceof TypeError) throw new NetworkError(false);
    throw error;
  }
}

async function request<ResponseBody>(
  method: HttpMethod,
  path: string,
  body?: unknown,
  { timeoutMs = DEFAULT_TIMEOUT_MS }: RequestOptions = {},
): Promise<ResponseBody> {
  const response = await sendRequest(method, path, body, timeoutMs);

  if (!response.ok) {
    throw new ApiError(response.status, await readErrorDetail(response));
  }

  const hasNoContent = response.status === 204;
  if (hasNoContent) return undefined as ResponseBody;

  return response.json() as Promise<ResponseBody>;
}

export const apiClient = {
  get: <ResponseBody>(path: string) => request<ResponseBody>("GET", path),
  post: <ResponseBody>(path: string, body?: unknown, options?: RequestOptions) =>
    request<ResponseBody>("POST", path, body, options),
  put: <ResponseBody>(path: string, body: unknown) => request<ResponseBody>("PUT", path, body),
  patch: <ResponseBody>(path: string, body: unknown) => request<ResponseBody>("PATCH", path, body),
  delete: <ResponseBody>(path: string) => request<ResponseBody>("DELETE", path),
};
