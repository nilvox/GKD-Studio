/** Split from deviceApi.ts — behavior preserved; public API is re-exported by ./deviceApi. */
import type { DeviceServerInfo, DeviceSnapshotSummary, RawGkdSnapshot } from "../types/gkdSnapshot";
import { hasNetworkExtension } from "./networkExtension";
import { normalizeSnapshot } from "./snapshotNormalize";
import { describeUnsupportedGkdApp, isSupportedGkdApp } from "./gkdTarget";
import { screenshotMimeType } from "./screenshotFormat";
import { formatGkdRuleValidationIssues, validateAppRuleDraft, validateSubscriptionDraft } from "./gkdRuleValidation";
import { DeviceApiClient } from "./deviceApiTypes";
import { assertJsonRpcOk, formatSnapshotTime, normalizeDeviceOrigin, post, postBuffer, postJson, postWithExtension, postWithFetch } from "./deviceApiTransport";
import { isSnapshotMissingOrDeleted } from "./deviceApiDedupe";

/**
 * 建立与 GKD HTTP 服务的连接。
 * 先发 getServerInfo 确认版本和包名，再封装 getSnapshots / loadSnapshot / updateSubscription 等方法。
 * input 可以是 "192.168.1.5:8888" 或 "http://192.168.1.5:8888" 等形式。
 * 返回的 DeviceApiClient.origin 是规范化后的完整 URL。
 */
export async function createDeviceApiClient(input: string): Promise<DeviceApiClient> {
  const origin = normalizeDeviceOrigin(input);
  const serverInfo = await postJson<DeviceServerInfo>(origin, "getServerInfo");
  if (!isSupportedGkdApp(serverInfo.gkdAppInfo)) {
    throw new Error(describeUnsupportedGkdApp(serverInfo.gkdAppInfo));
  }

  const client: DeviceApiClient = {
    origin,
    serverInfo,
    getSnapshots: async () => {
      const data: unknown = await postJson<unknown>(origin, "getSnapshots");
      if (!Array.isArray(data)) {
        throw new Error("设备返回的快照列表格式不正确");
      }
      // 过滤掉结构残缺的条目，避免后续渲染读字段时空指针
      const snapshots = (data as DeviceSnapshotSummary[]).filter(
        (item): item is DeviceSnapshotSummary =>
          Boolean(item) && typeof item === "object" && typeof item.id === "number",
      );
      return [...snapshots].sort(
        (a: DeviceSnapshotSummary, b: DeviceSnapshotSummary) => b.id - a.id,
      );
    },
    getSnapshot: async (id) => {
      return postJson<RawGkdSnapshot>(origin, "getSnapshot", { id });
    },
    deleteSnapshot: async (id) => {
      const response = await post(origin, "deleteSnapshot", { id });
      try {
        await assertJsonRpcOk(response, "deleteSnapshot");
      } catch (cause) {
        // GKD 对不存在的快照抛 SnapshotMissingOrDeleted（errorCode=SNAPSHOT_NOT_FOUND）。
        // 删除的目标状态已经达成，按成功处理，避免批量删除时把「已删过」当成失败。
        if (isSnapshotMissingOrDeleted(cause)) return;
        throw cause;
      }
    },
    getScreenshot: async (id) => {
      return postBuffer(origin, "getScreenshot", { id });
    },
    captureSnapshot: async () => {
      return postJson<RawGkdSnapshot>(origin, "captureSnapshot");
    },
    updateSubscription: async (subscription) => {
      const validation = validateSubscriptionDraft(subscription, {
        strict: false,
        // 订阅同步会同时覆盖测试规则；先拦截字段类型与全局规则错误。
        validateSelectors: false,
      });
      if (!validation.valid) {
        throw new Error(
          `本地规则校验失败：${formatGkdRuleValidationIssues(validation)}`,
        );
      }
      await postJson(origin, "updateSubscription", subscription);
    },
    getLocalGroupNames: async (appId) => {
      const trimmedId = typeof appId === "string" ? appId.trim() : "";
      if (!trimmedId) return [];
      const data: unknown = await postJson<unknown>(origin, "getRules", { subsId: -2 });
      if (!data || typeof data !== "object") return [];
      const subscription = (data as { subscription?: { apps?: unknown } }).subscription;
      const apps = Array.isArray(subscription?.apps) ? subscription.apps : [];
      const targetApp = apps.find(
        (item): item is { id?: unknown; groups?: unknown } =>
          Boolean(item) && typeof item === "object" && (item as { id?: unknown }).id === trimmedId,
      );
      if (!targetApp || !Array.isArray(targetApp.groups)) return [];
      return targetApp.groups
        .map((group) =>
          group &&
          typeof group === "object" &&
          typeof (group as { name?: unknown }).name === "string"
            ? (group as { name: string }).name.trim()
            : "",
        )
        .filter(Boolean);
    },
    appendLocalRules: async (app) => {
      if (!isSupportedGkdApp(serverInfo.gkdAppInfo)) {
        throw new Error(describeUnsupportedGkdApp(serverInfo.gkdAppInfo));
      }
      const appId = typeof app?.id === "string" ? app.id.trim() : "";
      if (!appId) {
        throw new Error("规则缺少有效的应用包名 id，请删除旧测试记录后重新生成");
      }
      if (!Array.isArray(app.groups) || app.groups.length === 0) {
        throw new Error("没有可导入的规则组");
      }
      const validation = validateAppRuleDraft(app, {
        strict: false,
        // selector 的实际解析依赖目标版本；这里先拦截字段值类型错误。
        validateSelectors: false,
      });
      if (!validation.valid) {
        throw new Error(
          `本地规则校验失败：${formatGkdRuleValidationIssues(validation)}`,
        );
      }
      // GKD accepts a single group and takes the app ID from the route, so avoid
      // requiring a redundant root id in the serialized source.
      const appendSource = app.groups.length === 1 ? app.groups[0] : app;
      // Append is not idempotent: choose one transport and never retry after a lost response.
      const response = await (hasNetworkExtension() ? postWithExtension : postWithFetch)(origin, "appendRules", {
        subsId: -2, groupType: 2, appId, source: JSON.stringify(appendSource),
      });
      await assertJsonRpcOk(response, "appendRules");
      const result: unknown = await response.json();
      if (!Array.isArray(result) || result.length !== app.groups.length || result.some((group, index) =>
        !group || !Number.isSafeInteger(group.key) || !Array.isArray(group.rules)
        || group.rules.length !== app.groups[index].rules.length)) {
        throw new Error("GKD 返回的导入结果不完整，请在 GKD 核对是否已写入后再重试");
      }
      return { ok: true, action: "append", appId, appName: app.name,
        addedGroups: result.length, addedRules: result.reduce((count, group) => count + group.rules.length, 0),
        skippedDuplicates: 0 };
    },
    loadSnapshot: async (id) => {
      const [snapshot, screenshot] = await Promise.all([
        client.getSnapshot(id),
        client.getScreenshot(id),
      ]);
      const screenshotUrl = URL.createObjectURL(
        new Blob([screenshot], { type: screenshotMimeType(new Uint8Array(screenshot)) }),
      );
      return normalizeSnapshot(
        snapshot,
        screenshotUrl,
        `设备快照 ${formatSnapshotTime(snapshot.id)}`,
      );
    },
  };

  return client;
}
