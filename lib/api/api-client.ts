import { api, ApiError as BackendApiError, jsonRequest } from "../neareast-api";

export const SLOW_REQUEST_TIMEOUT_MS = 180000;
type RequestOptions = { timeoutMs?: number };
export class ApiError extends Error {
  constructor(readonly status: number, readonly detail: unknown) {
    super(typeof detail === "string" ? detail : `API request failed with status ${status}`);
    this.name = "ApiError";
  }
}
export class NetworkError extends Error {
  constructor(readonly isTimeout: boolean) {
    super(isTimeout ? "API request timed out" : "Cannot reach the API server");
    this.name = "NetworkError";
  }
}
async function request<T>(method: string, path: string, body?: unknown, options: RequestOptions = {}): Promise<T> {
  try {
    return await api<T>(path, {
      ...jsonRequest(method, body),
      signal: AbortSignal.timeout(options.timeoutMs ?? 20000),
    });
  } catch (error) {
    if (error instanceof BackendApiError) throw new ApiError(error.status, error.message);
    if (error instanceof DOMException && error.name === "TimeoutError") throw new NetworkError(true);
    if (error instanceof TypeError) throw new NetworkError(false);
    throw error;
  }
}
export const apiClient = {
  get: <T>(path: string) => request<T>("GET", path),
  post: <T>(path: string, body?: unknown, options?: RequestOptions) => request<T>("POST", path, body, options),
  put: <T>(path: string, body: unknown) => request<T>("PUT", path, body),
  patch: <T>(path: string, body: unknown) => request<T>("PATCH", path, body),
  delete: <T>(path: string) => request<T>("DELETE", path),
};
