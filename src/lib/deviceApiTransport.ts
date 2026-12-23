/** Split from deviceApi.ts — behavior preserved; public API is re-exported by ./deviceApi. */
import { enhancedFetch, extensionFetch, fetchWithTimeout } from "./networkExtension";
import { DeviceApiRpcError, DeviceDiagnosticStep, RpcError } from "./deviceApiTypes";

export function normalizeDeviceOrigin(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) {
    throw new Error("请输入设备地址");
  }

  const url = new URL(
    /^https?:\/\//i.test(trimmed) ? trimmed : `http://${trimmed}`,
  );
  return url.origin;
}

export async function postJson<T>(
  origin: string,
  name: string,
  data: object = {},
): Promise<T> {
  const response = await post(origin, name, data);
  await assertJsonRpcOk(response, name);
  return response.json() as Promise<T>;
}

export async function postBuffer(
  origin: string,
  name: string,
  data: object = {},
): Promise<ArrayBuffer> {
  const response = await post(origin, name, data, { responseType: "arraybuffer" });
  await assertOk(response, name);
  return response.arrayBuffer();
}

export async function post(
  origin: string,
  name: string,
  data: object,
  options: { responseType?: "arraybuffer" } = {},
): Promise<Response> {
  return enhancedFetch(new URL(`/api/${name}`, origin), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(data),
  }, {
    responseType: options.responseType,
    timeout: 8000,
  });
}

export async function postWithFetch(
  origin: string,
  name: string,
  data: object = {},
  timeoutMs = 5000,
): Promise<Response> {
  return fetchWithTimeout(
    new URL(`/api/${name}`, origin),
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(data),
    },
    timeoutMs,
  );
}

export async function postWithExtension(
  origin: string,
  name: string,
  data: object = {},
  responseType?: "arraybuffer",
  timeoutMs = 8000,
): Promise<Response> {
  return extensionFetch(
    new URL(`/api/${name}`, origin),
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(data),
    },
    {
      responseType,
      timeout: timeoutMs,
    },
  );
}

export async function timeStep(
  name: string,
  action: () => Promise<string>,
): Promise<Omit<DeviceDiagnosticStep, "id">> {
  const start = performance.now();
  try {
    const detail = await action();
    return {
      name,
      status: "pass",
      detail,
      durationMs: Math.round(performance.now() - start),
    };
  } catch (cause) {
    return {
      name,
      status: "fail",
      detail: formatError(cause),
      durationMs: Math.round(performance.now() - start),
    };
  }
}

export function formatError(cause: unknown): string {
  if (cause instanceof DOMException && cause.name === "AbortError") {
    return "请求超时或被取消";
  }
  if (cause instanceof Error) return cause.message;
  return String(cause);
}

export async function assertJsonRpcOk(response: Response, name: string): Promise<void> {
  await assertOk(response, name);

  if (!response.headers.get("Content-Type")?.includes("application/json")) {
    return;
  }

  const clone = response.clone();
  const value = (await clone.json().catch(() => null)) as RpcError | null;
  if (value?.__error || (value && "code" in value && "message" in value)) {
    throw new DeviceApiRpcError(
      value.message || `设备接口错误: ${name}`,
      value.code === undefined || value.code === null ? "" : String(value.code),
    );
  }
}

export async function assertOk(response: Response, name: string): Promise<void> {
  if (!response.ok) {
    throw new Error(`设备接口错误: ${name} ${response.status}`);
  }
}

export function formatSnapshotTime(id: number): string {
  const date = new Date(id);
  if (Number.isNaN(date.getTime())) return String(id);
  return date.toLocaleString("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** 取 Activity 路径最后两段用于短展示；桌面/系统界面快照的 activityId 可能为 null。 */
export function shortActivity(activityId: string | null | undefined): string {
  return activityId?.split(".").slice(-2).join(".") ?? "未知页面";
}
