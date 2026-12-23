import { redactSecrets } from "../../lib/secretRedaction";
import { applyAiProfileAutoTune, aiMessagesHaveImage, deleteAiProfile, getActiveAiProfile, isSameAiModelTarget, loadAiProfileStore, mergeSavedAiProfileConfig, normalizeAiConfig, pickAiAutoTunePatch, requestAiCandidates, saveAiProfileStore, setActiveAiProfile, shouldRetryTextOnlyAfterMultimodalError, stripAiMessageImages, testAiConnection, upsertAiProfile, type AiChatMessage, type AiConnectionStatus, type AiModelConfig, type AiModelProfile, type AiModelProfileStore, type AiRuleCandidate, saveConnectionStatus, categorizeAiError } from "../../lib/aiModel";
import { createEmptyAiModelConfig, formatAiError, type AiOperation } from "../AndroidAiShared";
import type { AiScope } from "./actionScopeTypes";
import type { AndroidLiteActions, AiActions } from "./actionContracts";

// AiConfig actions, split from createAiActions.ts. Cross-group calls go through the composed action registry.
export function createAiConfigActions(
  scope: AiScope,
  actions: AndroidLiteActions,
): Pick<AiActions, "commitAiProfileStore" | "clearCurrentAiConfigLocal" | "saveAiProfileLocal" | "applyAiConfigAdjustment" | "selectAiProfileLocal" | "deleteAiProfileLocal" | "testAiConfigLocal" | "startAiOperation" | "requestAiCandidatesWithTextFallback" | "finishAiOperation"> {
  const { aiConfig, aiProfileStore, setAiConfig, setAiConnectionStatus, setAiElapsedSeconds, setAiOperation, setAiPendingCount, setAiProfileStore, setAiRequestStartedAt } = scope;

function commitAiProfileStore(
    nextStore: AiModelProfileStore,
    failLabel: string,
  ): boolean {
    try {
      // 持久化成功后再更新界面状态，避免存储空间不足时内存态与磁盘分叉。
      saveAiProfileStore(nextStore);
    } catch {
      actions.setAiErrorMessage(`${failLabel}失败，请检查设备存储空间后重试。`);
      return false;
    }
    const active = getActiveAiProfile(nextStore);
    setAiProfileStore(nextStore);
    if (active) setAiConfig(active.config);
    return true;
  }

function clearCurrentAiConfigLocal(profile: AiModelProfile): void {
    const latestStore = loadAiProfileStore();
    const nextProfile: AiModelProfile = {
      ...profile,
      config: createEmptyAiModelConfig(profile.config),
    };
    const nextStore = upsertAiProfile(latestStore, nextProfile);
    if (!commitAiProfileStore(nextStore, "清空模型配置")) return;
    actions.showAiTransient("当前模型配置已清空");
  }

function saveAiProfileLocal(profile: AiModelProfile): void {
    const latestStore = loadAiProfileStore();
    const existing =
      latestStore.profiles.find((item) => item.id === profile.id) ??
      aiProfileStore.profiles.find((item) => item.id === profile.id);
    const nextProfile: AiModelProfile = existing
      ? {
          ...profile,
          config: mergeSavedAiProfileConfig(existing.config, profile.config),
        }
      : profile;
    const nextStore = upsertAiProfile(latestStore, nextProfile);
    if (!commitAiProfileStore(nextStore, "保存模型配置")) return;
    const active = getActiveAiProfile(nextStore);
    actions.showAiTransient(`模型配置已保存：${active?.name ?? nextProfile.name}`);
  }

function applyAiConfigAdjustment(
    targetProfileId: string,
    originConfig: AiModelConfig,
    patch: Partial<AiModelConfig>,
  ): void {
    const currentStore = loadAiProfileStore();
    const { store: nextStore, updatedProfile, skippedReason } =
      applyAiProfileAutoTune(currentStore, targetProfileId, originConfig, patch);
    if (skippedReason === "empty-patch") return;
    if (!updatedProfile) {
      actions.appendAiDebugLog(
        `config:adjustment-skipped reason=${skippedReason ?? "unknown"} id=${targetProfileId}`,
      );
      return;
    }

    setAiProfileStore(nextStore);
    try {
      saveAiProfileStore(nextStore);
    } catch {
      // 后台自愈写盘失败时保留本次内存状态，不中断主请求返回。
    }

    if (currentStore.activeId === targetProfileId) {
      setAiConfig((current) =>
        isSameAiModelTarget(current, originConfig)
          ? updatedProfile.config
          : current,
      );
    }
    actions.appendAiDebugLog(
      `config:adjusted profile=${targetProfileId} ${redactSecrets(JSON.stringify(pickAiAutoTunePatch(patch)))}`,
      [updatedProfile.config.apiKey],
    );
  }

function selectAiProfileLocal(profileId: string): void {
    const latestStore = loadAiProfileStore();
    const nextStore = setActiveAiProfile(latestStore, profileId);
    if (!commitAiProfileStore(nextStore, "切换模型配置")) return;
    actions.clearAiMessage();
  }

function deleteAiProfileLocal(profileId: string): void {
    const latestStore = loadAiProfileStore();
    const nextStore = deleteAiProfile(latestStore, profileId);
    if (!commitAiProfileStore(nextStore, "删除模型配置")) return;
    actions.showAiTransient("模型配置已删除");
  }

async function testAiConfigLocal(configOverride?: AiModelConfig): Promise<void> {
    const targetConfig = normalizeAiConfig(configOverride ?? aiConfig);
    startAiOperation("test");
    actions.clearAiMessage();
    setAiConnectionStatus({ status: "testing" });
    try {
      actions.appendAiDebugLog("test:start", [targetConfig.apiKey]);
      const result = await testAiConnection(targetConfig, (line) =>
        actions.appendAiDebugLog(line, [targetConfig.apiKey]),
      );
      actions.showAiTransient(result);
      actions.appendAiDebugLog(`test:done ${result}`, [targetConfig.apiKey]);
      saveConnectionStatus({ status: "connected", lastTested: Date.now() });
      setAiConnectionStatus({ status: "connected", lastTested: Date.now() });
    } catch (cause) {
      const errMsg = formatAiError(cause, targetConfig.apiKey);
      actions.setAiErrorMessage(errMsg);
      actions.appendAiDebugLog(`test:error ${errMsg}`, [targetConfig.apiKey]);
      const diagnosis = categorizeAiError(cause);
      const failedStatus: AiConnectionStatus = {
        status: "failed",
        error: diagnosis.message,
        category: diagnosis.category,
        lastTested: Date.now(),
      };
      saveConnectionStatus(failedStatus);
      setAiConnectionStatus(failedStatus);
    } finally {
      finishAiOperation();
    }
  }

function startAiOperation(operation: Exclude<AiOperation, null>): void {
    setAiOperation(operation);
    setAiRequestStartedAt(Date.now());
    setAiElapsedSeconds(0);
    setAiPendingCount((current) => current + 1);
  }

async function requestAiCandidatesWithTextFallback({
    config,
    messages,
    phase,
    onDebugLog,
    onConfigAdjusted,
  }: {
    config: AiModelConfig;
    messages: AiChatMessage[];
    phase: "generate" | "feedback";
    onDebugLog: (line: string) => void;
    onConfigAdjusted?: (patch: Partial<AiModelConfig>) => void;
  }): Promise<AiRuleCandidate[]> {
    try {
      return await requestAiCandidates({
        config,
        messages,
        onDebugLog,
        onConfigAdjusted,
      });
    } catch (cause) {
      if (!aiMessagesHaveImage(messages) || !shouldRetryTextOnlyAfterMultimodalError(cause)) {
        throw cause;
      }
      const textOnlyMessages = stripAiMessageImages(messages);
      onDebugLog(
        `${phase}:multimodal:fallback text-only reason=${formatAiError(cause, config.apiKey)}`,
      );
      return requestAiCandidates({
        config,
        messages: textOnlyMessages,
        onDebugLog,
        onConfigAdjusted,
      });
    }
  }

function finishAiOperation(): void {
    setAiPendingCount((current) => {
      const next = Math.max(0, current - 1);
      if (next === 0) {
        setAiOperation(null);
        setAiRequestStartedAt(null);
      }
      return next;
    });
  }

  return { commitAiProfileStore, clearCurrentAiConfigLocal, saveAiProfileLocal, applyAiConfigAdjustment, selectAiProfileLocal, deleteAiProfileLocal, testAiConfigLocal, startAiOperation, requestAiCandidatesWithTextFallback, finishAiOperation };
}
