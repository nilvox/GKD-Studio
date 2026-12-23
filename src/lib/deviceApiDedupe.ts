/** Split from deviceApi.ts — behavior preserved; public API is re-exported by ./deviceApi. */
import type { AppRuleDraft } from "../types/ruleDraft";
import type { SubscriptionApp } from "../types/subscriptionLibrary";
import { AppendLocalRulesUniqueResult, DeviceApiClient, DeviceApiRpcError, RenamedRuleGroup } from "./deviceApiTypes";

/**
 * 删除快照时「快照已不存在」的判定。
 * GKD 源码里 deleteSnapshot 对缺失快照抛 SnapshotMissingOrDeleted，其 errorCode 是
 * SNAPSHOT_NOT_FOUND，文案由本地化资源提供；两路都检查，避免依赖单一语言。
 */
export function isSnapshotMissingOrDeleted(cause: unknown): boolean {
  if (!(cause instanceof Error)) return false;
  const code = cause instanceof DeviceApiRpcError ? cause.code.trim().toUpperCase() : "";
  const message = cause.message;
  const text = `${code} ${message}`.toUpperCase();
  return (
    code === "SNAPSHOT_NOT_FOUND" ||
    text.includes("SNAPSHOT_NOT_FOUND") ||
    text.includes("SNAPSHOT_MISSING_OR_DELETED") ||
    text.includes("SNAPSHOTMISSINGORDELETED") ||
    (message.includes("快照") &&
      (message.includes("不存在") || message.includes("已删除")))
  );
}

/**
 * 判定是否为 GKD `appendRules` 返回的「同应用下规则组重名」业务拒绝错误。
 */
export function isRuleNameDuplicateError(cause: unknown): boolean {
  if (!(cause instanceof Error)) return false;
  const code = cause instanceof DeviceApiRpcError ? cause.code.trim().toUpperCase() : "";
  const message = cause.message;
  const text = `${code} ${message}`.toUpperCase();
  return (
    code === "RULE_NAME_DUPLICATE" ||
    text.includes("RULE_NAME_DUPLICATE") ||
    text.includes("RULENAMEDUPLICATE") ||
    message.includes("已存在同名") ||
    /already exists/i.test(message)
  );
}

export function extractDuplicateGroupNames(message: string): string[] {
  const names = new Set<string>();
  const patterns = [/「([^」]+)」/g, /[“"]([^”"]+)[”"]/g];
  for (const pattern of patterns) {
    for (const match of message.matchAll(pattern)) {
      const name = match[1]?.trim();
      if (name) names.add(name);
    }
  }
  return [...names];
}

export async function refreshKnownGroupNames(
  client: Pick<DeviceApiClient, "getLocalGroupNames">,
  appId: string,
  knownNames: Set<string>,
): Promise<string[] | null> {
  if (typeof client.getLocalGroupNames !== "function") return null;
  try {
    const existing = await client.getLocalGroupNames(appId);
    const names: string[] = [];
    for (const name of existing) {
      const trimmed = name.trim();
      if (trimmed) {
        knownNames.add(trimmed);
        names.push(trimmed);
      }
    }
    return names;
  } catch {
    return null;
  }
}

/**
 * 针对同一应用下的规则组名称去重：若目标名称已存在，自动顺延为 `名称 (2)`、`名称 (3)`。
 */
export function deduplicateAppGroupNames<T extends AppRuleDraft | SubscriptionApp>(
  app: T,
  existingNames: Iterable<string>,
): { app: T; renamedGroups: RenamedRuleGroup[] } {
  const used = new Set<string>();
  for (const name of existingNames) {
    const trimmed = name.trim();
    if (trimmed) used.add(trimmed);
  }

  const renamedGroups: RenamedRuleGroup[] = [];
  const nextGroups = app.groups.map((group) => {
    const originalName = typeof group.name === "string" ? group.name.trim() : "";
    const baseName = originalName || "自动生成规则";
    let candidate = baseName;

    if (used.has(candidate)) {
      const stem = baseName.replace(/\s*\(\d+\)$/, "").trim() || baseName;
      let seq = 2;
      while (used.has(`${stem} (${seq})`)) {
        seq += 1;
      }
      candidate = `${stem} (${seq})`;
      renamedGroups.push({ from: originalName || baseName, to: candidate });
    }

    used.add(candidate);
    return candidate === group.name ? group : { ...group, name: candidate };
  });

  return {
    app: { ...app, groups: nextGroups } as T,
    renamedGroups,
  };
}

/**
 * 导入 GKD 本地规则前先查询已有规则组名并自动消歧重名；若遇到竞态重名拒绝则顺延序号重试。
 */
export async function appendLocalRulesWithUniqueNames<
  T extends AppRuleDraft | SubscriptionApp,
>(
  client: Pick<DeviceApiClient, "appendLocalRules" | "getLocalGroupNames">,
  app: T,
): Promise<AppendLocalRulesUniqueResult<T>> {
  const knownNames = new Set<string>();
  // 旧版或测试桩未实现 getRules 时直接跳过预检，走下方重名兜底。
  await refreshKnownGroupNames(client, app.id, knownNames);

  let prepared = deduplicateAppGroupNames(app, knownNames);
  const maxAttempts = 5;

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    try {
      const result = await client.appendLocalRules(prepared.app);
      return {
        result,
        app: prepared.app,
        renamedGroups: prepared.renamedGroups,
      };
    } catch (cause) {
      if (!isRuleNameDuplicateError(cause) || attempt === maxAttempts - 1) {
        throw cause;
      }
      const refreshed = await refreshKnownGroupNames(client, app.id, knownNames);
      const conflicts = extractDuplicateGroupNames(
        cause instanceof Error ? cause.message : String(cause),
      );
      if (conflicts.length > 0) {
        // 只把错误消息点名的冲突组加入 knownNames，避免同批未冲突组被顺延。
        for (const name of conflicts) knownNames.add(name);
      } else if (!refreshed || refreshed.length === 0) {
        // 无法定位冲突组时保守回退，至少保证下一次尝试不会提交完全相同的一组名称。
        for (const group of prepared.app.groups) {
          const trimmed = typeof group.name === "string" ? group.name.trim() : "";
          if (trimmed) knownNames.add(trimmed);
        }
      }
      prepared = deduplicateAppGroupNames(app, knownNames);
    }
  }

  throw new Error("导入本地规则失败：规则组名称冲突");
}
