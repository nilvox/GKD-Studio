/** Split from deviceApi.ts — behavior preserved; public API is re-exported by ./deviceApi. */
import type { DeviceServerInfo, DeviceSnapshotSummary } from "../types/gkdSnapshot";
import { hasNetworkExtension } from "./networkExtension";
import { DeviceAddressProbe, DeviceDiagnosticStep } from "./deviceApiTypes";
import { assertJsonRpcOk, formatError, formatSnapshotTime, normalizeDeviceOrigin, postWithExtension, postWithFetch, shortActivity, timeStep } from "./deviceApiTransport";
import { createDeviceApiClient } from "./deviceApiClient";

export async function runDeviceDiagnostics(
  input: string,
): Promise<DeviceDiagnosticStep[]> {
  const steps: DeviceDiagnosticStep[] = [];
  let origin = "";

  try {
    origin = normalizeDeviceOrigin(input);
    steps.push({
      id: "url",
      name: "地址解析",
      status: "pass",
      detail: origin,
    });
  } catch (cause) {
    steps.push({
      id: "url",
      name: "地址解析",
      status: "fail",
      detail: cause instanceof Error ? cause.message : "地址无效",
    });
    return steps;
  }

  steps.push({
    id: "extension",
    name: "油猴网络扩展",
    status: hasNetworkExtension() ? "pass" : "warn",
    detail: hasNetworkExtension()
      ? "已检测到 window.__NetworkExtension__.GM_xmlhttpRequest"
      : "未检测到扩展注入。若浏览器直连失败，请在油猴菜单启用“注入GM_XHR到当前网站”后刷新页面。",
  });

  const directServer = await timeStep("浏览器直连 getServerInfo", async () => {
    const response = await postWithFetch(origin, "getServerInfo");
    await assertJsonRpcOk(response, "getServerInfo");
    const serverInfo = (await response.json()) as DeviceServerInfo;
    return formatServerTitle(serverInfo);
  });
  steps.push({ id: "fetch-server", ...directServer });

  if (hasNetworkExtension()) {
    const extensionServer = await timeStep("扩展通道 getServerInfo", async () => {
      const response = await postWithExtension(origin, "getServerInfo");
      await assertJsonRpcOk(response, "getServerInfo");
      const serverInfo = (await response.json()) as DeviceServerInfo;
      return formatServerTitle(serverInfo);
    });
    steps.push({ id: "gm-server", ...extensionServer });
  } else {
    steps.push({
      id: "gm-server",
      name: "扩展通道 getServerInfo",
      status: "skip",
      detail: "未注入油猴网络扩展，跳过。",
    });
  }

  const snapshotsStep = await timeStep("获取快照列表", async () => {
    const client = await createDeviceApiClient(origin);
    const snapshots = await client.getSnapshots();
    return `成功获取 ${snapshots.length} 条快照`;
  });
  steps.push({ id: "snapshots", ...snapshotsStep });

  if (snapshotsStep.status === "pass") {
    const latestSnapshot = await latestSnapshotProbe(origin);
    steps.push(...latestSnapshot);
  } else {
    steps.push({
      id: "latest-snapshot",
      name: "读取最新快照",
      status: "skip",
      detail: "快照列表获取失败，跳过读取快照详情。",
    });
  }

  return steps;
}

export function extractDeviceOrigins(input: string): string[] {
  const tokens = input
    .split(/[\s,，;；]+/)
    .map((token) => token.trim().replace(/^["'(<]+|[>"')]+$/g, ""))
    .filter(Boolean);
  const candidates = tokens.length > 0 ? tokens : [input];
  const origins = new Set<string>();

  for (const candidate of candidates) {
    try {
      origins.add(normalizeDeviceOrigin(candidate));
    } catch {
      // Ignore non-url fragments from copied device text.
    }
  }

  return [...origins];
}

export async function probeDeviceOrigin(input: string): Promise<DeviceAddressProbe> {
  const origin = normalizeDeviceOrigin(input);
  const start = performance.now();

  try {
    const response = await postWithFetch(origin, "getServerInfo", {}, 3000);
    await assertJsonRpcOk(response, "getServerInfo");
    const serverInfo = (await response.json()) as DeviceServerInfo;
    return {
      origin,
      status: "pass",
      channel: "fetch",
      detail: formatServerTitle(serverInfo),
      durationMs: Math.round(performance.now() - start),
    };
  } catch (fetchCause) {
    if (!hasNetworkExtension()) {
      return {
        origin,
        status: "fail",
        detail: `浏览器直连失败，且未注入油猴网络扩展：${formatError(fetchCause)}`,
        durationMs: Math.round(performance.now() - start),
      };
    }

    try {
      const response = await postWithExtension(origin, "getServerInfo", {}, undefined, 5000);
      await assertJsonRpcOk(response, "getServerInfo");
      const serverInfo = (await response.json()) as DeviceServerInfo;
      return {
        origin,
        status: "pass",
        channel: "gm",
        detail: formatServerTitle(serverInfo),
        durationMs: Math.round(performance.now() - start),
      };
    } catch (extensionCause) {
      return {
        origin,
        status: "fail",
        detail: `直连失败：${formatError(fetchCause)}；扩展失败：${formatError(
          extensionCause,
        )}`,
        durationMs: Math.round(performance.now() - start),
      };
    }
  }
}

export function formatSnapshotOption(snapshot: DeviceSnapshotSummary): string {
  const appName = snapshot.appInfo?.name ?? snapshot.appName ?? snapshot.appId;
  return `${formatSnapshotTime(snapshot.id)} · ${appName}`;
}

export function formatServerTitle(serverInfo: DeviceServerInfo): string {
  const device = serverInfo.device ?? {};
  const gkd = serverInfo.gkdAppInfo ?? {};
  const phone = [device.manufacturer, device.model].filter(Boolean).join(" ");
  return `${phone || "Android 设备"} · Android ${device.release ?? "?"} · GKD ${
    gkd.versionName ?? "?"
  }`;
}

export async function latestSnapshotProbe(origin: string): Promise<DeviceDiagnosticStep[]> {
  const client = await createDeviceApiClient(origin).catch(() => null);
  if (!client) {
    return [
      {
        id: "latest-snapshot",
        name: "读取最新快照",
        status: "skip",
        detail: "设备客户端无法建立，跳过。",
      },
    ];
  }

  const snapshots = await client.getSnapshots().catch(() => []);
  const latest = snapshots[0];
  if (!latest) {
    return [
      {
        id: "latest-snapshot",
        name: "读取最新快照",
        status: "skip",
        detail: "快照列表为空，跳过。",
      },
    ];
  }

  const snapshotStep = await timeStep("读取最新快照 JSON", async () => {
    const snapshot = await client.getSnapshot(latest.id);
    return `${snapshot.appId} / ${shortActivity(snapshot.activityId)} / ${
      snapshot.nodes.length
    } nodes`;
  });

  const screenshotStep = await timeStep("读取最新快照截图", async () => {
    const screenshot = await client.getScreenshot(latest.id);
    return `${Math.round(screenshot.byteLength / 1024)} KB`;
  });

  return [
    { id: "latest-snapshot", ...snapshotStep },
    { id: "latest-screenshot", ...screenshotStep },
  ];
}
