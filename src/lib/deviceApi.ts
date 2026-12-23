/**
 * GKD HTTP 服务的 API 客户端。
 * 负责：连接设备、获取快照列表、加载快照数据、导入规则到 GKD 内存订阅或本地规则。
 * 所有方法返回的 / 接受的快照类型有多个层级：原始 → 摘要 → 解析后。
 */

export { DeviceApiRpcError } from "./deviceApiTypes";
export { createDeviceApiClient } from "./deviceApiClient";
export { runDeviceDiagnostics, extractDeviceOrigins, probeDeviceOrigin, formatSnapshotOption, formatServerTitle } from "./deviceApiDiagnostics";
export { normalizeDeviceOrigin } from "./deviceApiTransport";
export { isRuleNameDuplicateError, deduplicateAppGroupNames, appendLocalRulesWithUniqueNames } from "./deviceApiDedupe";
export type { DeviceDiagnosticStatus, DeviceDiagnosticStep, DeviceAddressProbe, LocalRulesAppendResponse, DeviceApiClient, RenamedRuleGroup, AppendLocalRulesUniqueResult } from "./deviceApiTypes";
