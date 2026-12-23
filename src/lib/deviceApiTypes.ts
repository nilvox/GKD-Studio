/** Split from deviceApi.ts — behavior preserved; public API is re-exported by ./deviceApi. */
import type { DeviceServerInfo, DeviceSnapshotSummary, ParsedGkdSnapshot, RawGkdSnapshot } from "../types/gkdSnapshot";
import type { AppRuleDraft } from "../types/ruleDraft";
import type { RawSubscriptionDraft } from "./testSubscription";
import type { LibraryTestSubscription, SubscriptionApp } from "../types/subscriptionLibrary";

export interface RpcError {
  message: string;
  code: string | number;
  __error?: true;
}

export type DeviceDiagnosticStatus = "pass" | "warn" | "fail" | "skip";

export interface DeviceDiagnosticStep {
  id: string;
  name: string;
  status: DeviceDiagnosticStatus;
  detail: string;
  durationMs?: number;
}

export interface DeviceAddressProbe {
  origin: string;
  status: "pass" | "fail";
  detail: string;
  durationMs: number;
  channel?: "fetch" | "gm";
}

export interface LocalRulesAppendResponse {
  ok: boolean;
  action: "append";
  appId: string;
  appName?: string | null;
  addedGroups: number;
  addedRules: number;
  skippedDuplicates: number;
}

export interface DeviceApiClient {
  origin: string;
  serverInfo: DeviceServerInfo;
  getSnapshots: () => Promise<DeviceSnapshotSummary[]>;
  getSnapshot: (id: number) => Promise<RawGkdSnapshot>;
  deleteSnapshot: (id: number) => Promise<void>;
  getScreenshot: (id: number) => Promise<ArrayBuffer>;
  captureSnapshot: () => Promise<RawGkdSnapshot>;
  loadSnapshot: (id: number) => Promise<ParsedGkdSnapshot>;
  updateSubscription: (subscription: RawSubscriptionDraft | LibraryTestSubscription) => Promise<void>;
  getLocalGroupNames?: (appId: string) => Promise<string[]>;
  appendLocalRules: (app: AppRuleDraft | SubscriptionApp) => Promise<LocalRulesAppendResponse>;
}

export interface RenamedRuleGroup {
  from: string;
  to: string;
}

export interface AppendLocalRulesUniqueResult<
  T extends AppRuleDraft | SubscriptionApp = AppRuleDraft | SubscriptionApp,
> {
  result: LocalRulesAppendResponse;
  app: T;
  renamedGroups: RenamedRuleGroup[];
}

/**
 * 设备 JSON-RPC 业务错误。GKD 用 HTTP 200 + { code, message } 表示业务失败，
 * 这里保留 errorCode，让调用方（如 deleteSnapshot）能按错误码分支处理。
 */
export class DeviceApiRpcError extends Error {
  readonly code: string;

  constructor(message: string, code: string) {
    super(message);
    this.name = "DeviceApiRpcError";
    this.code = code;
  }
}
