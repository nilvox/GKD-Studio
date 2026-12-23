import type { AiScope } from "./actionScopeTypes";
import type { AndroidLiteActions, AiActions } from "./actionContracts";
/**
 * 安卓版主壳，负责首页和工作区的状态编排与组合。
 * 首页：连接手机 → 勾选快照 → 进入工作区
 * 工作区：截图画布 + 底部 5 个标签页（场景/候选/Prompt/步骤/AI）+ 弹出层（测试管理/session 管理/调试报告）
 * 独立面板已拆至 ./android/；主壳仍保留状态与流程编排，后续继续按职责拆分。
 * @see ScreenshotCanvas 放大镜交互
 * @see deviceApi HTTP 通信
 */














import { describeRulePreview } from "../../lib/authoringPreview";



import { ruleContentKey } from "../../lib/candidateIdentity";

import { copyTextToClipboard } from "../../lib/clipboard";





import { redactSecrets } from "../../lib/secretRedaction";

import {
  debugLog,
  } from "../../lib/debugLog";

import {
  appendLocalRulesWithUniqueNames,
  type DeviceApiClient,
} from "../../lib/deviceApi";

import {
  isSupportedGkdApp,
} from "../../lib/gkdTarget";





import {
  applyAiProfileAutoTune,
  buildAiAutoRepairMessages,
  buildAiBatchFeedbackMessages,
  buildExternalFeedbackPrompt,
  buildAiGenerateMessages,
  collectCandidateSwipeSummaries,
  aiMessageTextContent,
  aiMessagesHaveImage,
  deleteAiProfile,
  getActiveAiProfile,
  isSameAiModelTarget,
  loadAiProfileStore,
  mergeSavedAiProfileConfig,
  normalizeAiConfig,
  parseAiCandidates,
  pickAiAutoTunePatch,
  requestAiCandidates,
  saveAiProfileStore,
  setActiveAiProfile,
  shouldRetryTextOnlyAfterMultimodalError,
  stripAiMessageImages,
  testAiConnection,
  upsertAiProfile,
  withAiGenerationTimeout,
  type AiCandidateFeedback,
  type AiChatMessage,
  type AiConnectionStatus,
  type AiModelConfig,
  type AiModelProfile,
  type AiModelProfileStore,
  type AiRuleCandidate,
  saveConnectionStatus,
  categorizeAiError,
} from "../../lib/aiModel";



import {
  collectAppDraftSwipeHardErrors,
  } from "../../lib/swipeGuardrails";

import { pickExistingNode, pickNodeAtPoint } from "../../lib/nodePicker";













import {
  assessAiAutoRepairNeed,
  verifyAiCandidates,
  rerankAiCandidates,
  buildAiStaticFailurePrompt,
  runAiAutoRepairLoop,
} from "../../lib/aiCandidateVerification";

import { validateAiCandidateAgainstSnapshot } from "../../lib/selectorMatcher";

import {
  createAppRuleDraft,
  selectFallbackCandidates,
  } from "../../lib/ruleDraft";

import {
  addAppDraftToTestSubscription,
  exportRawSubscription,
  markImportedAndClearBuffer,
  } from "../../lib/testSubscription";

import {
  addAiSession,
  aiCandidateSourceKey,
  appendAiSessionFeedback,
  buildActiveTestSubscription,
  clearFinishedInlineTestItems,
  deleteAiSession,
  deleteInlineTestItem,
  endAllInlineTests,
  filterAiSessionsByMode,
  markInlineTestItemImported,
  markInlineTestItemResult,
  removeInlineTestItem,
  restartInlineTestItem,
  setAiSessionCandidates,
  startAiCandidateTest,
  startOfflineCandidateTest,
  type InlineAiFeedbackHistoryEntry,
  type InlineAiFeedbackHistoryItem,
  type InlineAiSession,
  type InlineRuleTestItem,
  type InlineRuleTestingState,
  type InlineTestStatus,
} from "../../lib/inlineRuleTesting";





import {
  saveInlineTestingState,
  } from "../../lib/androidLite/storage";

import {
  createAiMultimodalImage,
  createSnapshotThumbnail,
} from "../../lib/androidLite/snapshotImage";

import {
  controlKeyForPick,
  formatSnapshotAppName,
  isInlineItemImported,
  pointFromControlKey,
  selectorDisplayIndex,
  sessionMatchesCurrentAiContext,
} from "../../lib/androidLite/snapshot";

import { nodeLabel } from "../../types/gkdSnapshot";

import type {
  NormalizedSnapshotNode,
  ParsedGkdSnapshot,
} from "../../types/gkdSnapshot";



import type {
  SelectorCandidate,
  } from "../../types/ruleDraft";




























































import {
  collectAiCandidateSelectors,
  createEmptyAiModelConfig,
  formatAiError,
  type AiOperation,
  } from "../AndroidAiShared";

import { inlineStatusLabel } from "../AndroidInlineActions";





import { buildLibraryTestSubscription } from "../../lib/subscriptionTesting";

import { libraryContentKey } from "../../lib/subscriptionLibrary";

import type { LibrarySelection, LibraryTest } from "../../types/subscriptionLibrary";






















import { humanStrategyTitle, shortActivity } from "../../lib/androidLite/candidateText";



export function createAiActions(
  scope: AiScope,
  actions: AndroidLiteActions,
): AiActions {
  const { actionMode, activeAiSession, activeAiSessionId, activeFlowStep, activeTriggerNode, aiCandidates, aiConfig, aiGeneratedMode, aiLoading, aiPasteText, aiProfileStore, aiRequestSeqRef, beginLoading, canGenerateAiRules, candidates, client, clientRef, currentAiSessionControlKey, currentAiSessionNodeId, currentAiSessionSnapshotId, effectiveRuleSettings, endLoading, externalAiCandidates, externalAiSession, externalAiSessionId, flowDraft, flowName, flowSteps, generatedCandidates, getFlowPrompt, getSingleAiPrompt, importingItemIdsRef, inlineTestingRef, libraryTestRef, pickResult, setActiveAiSessionId, setActiveTab, setAiCandidates, setAiConfig, setAiConnectionStatus, setAiElapsedSeconds, setAiGeneratedMode, setAiOperation, setAiPasteText, setAiPendingCount, setAiProfileStore, setAiRequestStartedAt, setExternalAiCandidates, setExternalAiMode, setExternalAiSessionId, setExternalAiStaticFailurePrompt, setImportingItemIds, setInlineSyncError, setInlineTesting, setLibraryTests, setMessage, setOpeningId, setPickResult, setSelectedAiCandidateId, setSelectedCandidateId, setSelectedSnapshotId, setTestSubscription, setWorkspaceMode, snapshot, syncQueueRef, testSubscription, workspaceMode } = scope;

function commitInlineTestingState(nextState: InlineRuleTestingState): void {
    inlineTestingRef.current = nextState;
    setInlineTesting(nextState);
    saveInlineTestingState(nextState);
  }

  async function startCandidateInlineTest(candidate: SelectorCandidate): Promise<void> {
    if (!snapshot) {
      setMessage("请先打开一个快照");
      return;
    }
    if (!actions.validateCurrentSwipeDraftBeforeAction(setMessage)) {
      return;
    }

    const draft = createAppRuleDraft(
      snapshot,
      candidate,
      selectFallbackCandidates(candidate, candidates),
    );
    if (!actions.validateSwipeDraftForApp(draft, snapshot, activeTriggerNode, setMessage)) {
      return;
    }
    const nextState = startOfflineCandidateTest(inlineTestingRef.current, {
      mode: workspaceMode,
      snapshotId: snapshot.id,
      controlKey: controlKeyForPick(snapshot, pickResult),
      sourceKey: ruleContentKey(draft),
      title: humanStrategyTitle(candidate.strategyName),
      summary: candidate.title,
      appName: formatSnapshotAppName(snapshot),
      nodeId: pickResult?.pickedNode.id,
      selectorIndex: selectorDisplayIndex(candidates, candidate),
      thumbnailUrl: await createSnapshotThumbnail(snapshot),
      app: draft,
    });
    commitInlineTestingState(nextState);
    debugLog("candidate", "test:add", `${candidate.strategyName} score=${candidate.risk.finalScore}`, {
      strategy: candidate.strategyName,
      score: candidate.risk.finalScore,
      risk: candidate.risk.level,
      matches: candidate.rule.matches,
      sourceKey: candidate.rule.matches.join("\n"),
    });
    void syncInlineTestsToGkd(nextState, "已加入当前测试集合并同步到 GKD 测试");
  }

  async function startFlowInlineTest(): Promise<void> {
    if (!flowDraft) {
      setMessage("流程里还没有可测试的 selector");
      return;
    }
    if (!actions.validateFlowSwipeStepsBeforeAction(setMessage)) {
      return;
    }
    if (
      !actions.validateSwipeDraftForApp(
        flowDraft,
        activeFlowStep?.snapshot ?? snapshot,
        activeFlowStep?.pickResult?.pickedNode ?? null,
        setMessage,
      )
    ) {
      return;
    }

    const nextState = startOfflineCandidateTest(inlineTestingRef.current, {
      mode: "flow",
      snapshotId: activeFlowStep?.snapshot.id ?? snapshot?.id,
      controlKey: `flow:${flowSteps.map((step) => step.snapshot.id).join(",")}`,
      sourceKey: flowDraft.groups
        .flatMap((group) => group.rules.flatMap((rule) => rule.matches))
        .join("\n"),
      title: flowName,
      summary: `${flowSteps.length} 步流程`,
      appName: formatSnapshotAppName(activeFlowStep?.snapshot ?? snapshot),
      nodeId: activeFlowStep?.pickResult?.pickedNode.id,
      thumbnailUrl: activeFlowStep?.snapshot
        ? await createSnapshotThumbnail(activeFlowStep.snapshot)
        : snapshot
          ? await createSnapshotThumbnail(snapshot)
          : undefined,
      app: flowDraft,
    });
    commitInlineTestingState(nextState);
    void syncInlineTestsToGkd(nextState, "已将流程加入当前测试集合并同步到 GKD 测试");
  }

  function syncInlineTestsToGkd(
    _state = inlineTestingRef.current,
    successMessage = "当前测试集合已同步到 GKD 测试",
  ): Promise<boolean> {
    // All writers use the latest complete set when their turn starts, including library groups.
    const queued = syncQueueRef.current.catch(() => false).then(() =>
      runSyncToGkd(inlineTestingRef.current, successMessage),
    );
    syncQueueRef.current = queued;
    return queued;
  }

  async function runSyncToGkd(
    state: InlineRuleTestingState,
    successMessage: string,
  ): Promise<boolean> {
    const device = clientRef.current;
    const libraryAtStart = libraryTestRef.current;
    if (!device || !isSupportedGkdApp(device.serverInfo.gkdAppInfo)) {
      const offlineMsg = "未连接 GKD 1.13+ HTTP 服务，测试变更尚未同步到 GKD";
      setMessage(offlineMsg);
      setInlineSyncError(offlineMsg);
      if (libraryAtStart && libraryTestRef.current === libraryAtStart) {
        commitLibraryTest({ ...libraryAtStart, error: "未连接 GKD，测试变更尚未同步；请连接后同步。" });
      }
      return false;
    }

    const draft = buildActiveTestSubscription(state);
    const payload = buildLibraryTestSubscription(exportRawSubscription(draft),
      libraryAtStart && ["syncing", "testing", "failed"].includes(libraryAtStart.status) ? libraryAtStart : null);
    const globalGroupCount = payload.globalGroups?.length ?? 0;
    const globalRuleCount = (payload.globalGroups ?? []).reduce(
      (sum, group) => sum + group.rules.length,
      0,
    );
    const summary = {
      appCount: payload.apps.length,
      groupCount: payload.apps.reduce((sum, app) => sum + app.groups.length, 0),
      ruleCount: payload.apps.reduce((sum, app) => sum + app.groups.reduce((n, group) => n + group.rules.length, 0), 0) + globalRuleCount,
      globalGroupCount,
      globalRuleCount,
    };

    if (summary.ruleCount === 0) {
      // Still send empty subscription to clear GKD's in-memory rules.
    }

    beginLoading();
    setMessage(null);
    try {
      await device.updateSubscription(payload);
      const stillCurrent = device === clientRef.current && libraryTestRef.current === libraryAtStart;
      setInlineSyncError(null);
      if (libraryAtStart && stillCurrent) {
        commitLibraryTest({ ...libraryAtStart, error: undefined,
          status: ["syncing", "failed"].includes(libraryAtStart.status) ? "testing" : libraryAtStart.status });
      }
      if (stillCurrent) setLibraryTests((current) => current.map((test) => ({ ...test, error: undefined })));
      actions.showMainTransient(
        stillCurrent ? `${successMessage}：${summary.ruleCount} 条规则` : "先前连接的测试已发送；当前目标或测试已变化，请同步当前集合。",
      );
      debugLog("sync", "gkd:ok", `${summary.ruleCount} rules`, {
        ruleCount: summary.ruleCount,
        appCount: summary.appCount,
        groupCount: summary.groupCount,
      });
      return true;
    } catch (cause) {
      const msg = cause instanceof Error ? cause.message : "导入到 GKD 失败";
      debugLog("error", "gkd:fail", msg);
      setMessage(msg);
      setInlineSyncError(`同步到 GKD 失败：${msg}。GKD 可能仍在运行上一次测试，请重试同步。`);
      if (libraryAtStart && libraryTestRef.current === libraryAtStart) {
        commitLibraryTest({ ...libraryAtStart,
          status: ["syncing", "testing"].includes(libraryAtStart.status) ? "failed" : libraryAtStart.status,
          error: `同步失败：${msg}。GKD 可能仍在运行上一次测试，请重试同步。` });
      }
      return false;
    } finally {
      endLoading();
    }
  }

  function commitLibraryTest(test: LibraryTest): void {
    libraryTestRef.current = test;
    setLibraryTests((current) => [test, ...current.filter((item) =>
      item.version !== test.version || libraryContentKey(item) !== libraryContentKey(test))]);
  }

  async function startLibraryTest(selection: LibrarySelection): Promise<void> {
    if (!clientRef.current || !isSupportedGkdApp(clientRef.current.serverInfo.gkdAppInfo)) {
      setMessage("请先连接 GKD 1.13+ HTTP 服务");
      return;
    }
    const previous = libraryTestRef.current;
    if (previous && ["syncing", "testing", "failed"].includes(previous.status)) {
      commitLibraryTest({ ...previous, status: "ended", error: undefined });
    }
    commitLibraryTest({ ...selection, status: "syncing" });
    await syncInlineTestsToGkd(inlineTestingRef.current, "所选规则组已发送，请在应用中测试");
  }

  async function finishLibraryTest(status: "ended" | "valid" | "invalid"): Promise<void> {
    const current = libraryTestRef.current;
    if (!current) return;
    commitLibraryTest({ ...current, status, error: undefined });
    await syncInlineTestsToGkd(inlineTestingRef.current, "已记录结果并结束规则库测试");
  }

  function endInlineTest(itemId: string): void {
    const nextState = removeInlineTestItem(inlineTestingRef.current, itemId);
    commitInlineTestingState(nextState);
    void syncInlineTestsToGkd(nextState, "已结束这条测试并同步 GKD");
  }

  function restartInlineTest(itemId: string): void {
    const nextState = restartInlineTestItem(inlineTestingRef.current, itemId);
    commitInlineTestingState(nextState);
    void syncInlineTestsToGkd(nextState, "已重新加入当前测试集合并同步 GKD");
  }

  function endAllActiveInlineTests(): void {
    const nextState = endAllInlineTests(inlineTestingRef.current);
    commitInlineTestingState(nextState);
    void syncInlineTestsToGkd(nextState, "已结束全部当前测试并同步 GKD");
  }

  function clearFinishedInlineTests(): void {
    const nextState = clearFinishedInlineTestItems(inlineTestingRef.current);
    commitInlineTestingState(nextState);
    actions.showMainTransient("已清理已完成/无效的测试记录");
  }

  function deleteInlineTestRecord(itemId: string): void {
    const wasTesting = inlineTestingRef.current.items.some(
      (item) => item.id === itemId && item.status === "testing",
    );
    const nextState = deleteInlineTestItem(inlineTestingRef.current, itemId);
    commitInlineTestingState(nextState);
    if (wasTesting) {
      void syncInlineTestsToGkd(nextState, "已删除测试记录并同步 GKD");
    } else {
      actions.showMainTransient("已删除测试记录");
    }
  }

  function markInlineTestResult(
    itemId: string,
    status: Exclude<InlineTestStatus, "idle" | "testing">,
    note?: string,
  ): void {
    const wasTesting = inlineTestingRef.current.items.some(
      (item) => item.id === itemId && item.status === "testing",
    );
    const nextState = markInlineTestItemResult(
      inlineTestingRef.current,
      itemId,
      status,
      Date.now(),
      note,
    );
    commitInlineTestingState(nextState);
    if (wasTesting) {
      void syncInlineTestsToGkd(nextState, "已记录测试结果并同步 GKD");
    } else {
      actions.showMainTransient(`已标记为${inlineStatusLabel(status)}`);
    }
  }

  async function importInlineItem(item: InlineRuleTestItem): Promise<void> {
    if (!item.canImport) {
      setMessage("请先把这条规则标记为有效");
      return;
    }
    const itemSnapshot =
      snapshot &&
      item.snapshotId !== undefined &&
      String(item.snapshotId) === String(snapshot.id)
        ? snapshot
        : null;
    const itemNode =
      itemSnapshot && item.nodeId !== undefined
        ? resolveSnapshotNodeById(itemSnapshot, item.nodeId)
        : null;
    if (!actions.validateSwipeDraftForApp(item.app, itemSnapshot, itemNode, setMessage)) {
      return;
    }
    if (isInlineItemImported(testSubscription, item)) {
      actions.showMainTransient("该规则已导入过 GKD 本地规则，无需重复导入");
      return;
    }
    await saveInlineItemToLocalRules(item);
  }

  async function saveInlineItemToLocalRules(item: InlineRuleTestItem): Promise<void> {
    if (!client || !isSupportedGkdApp(client.serverInfo.gkdAppInfo)) {
      setMessage("请先连接 GKD 1.13+ HTTP 服务");
      return;
    }

    if (!item.canImport) {
      setMessage("请先把这条规则标记为有效，再导入");
      return;
    }

    if (importingItemIdsRef.current.has(item.id)) {
      return;
    }

    importingItemIdsRef.current.add(item.id);
    setImportingItemIds(new Set(importingItemIdsRef.current));
    beginLoading();
    setMessage(null);
    try {
      const { result, app: importedApp, renamedGroups } =
        await appendLocalRulesWithUniqueNames(client, item.app);
      setTestSubscription((current) =>
        markImportedAndClearBuffer(addAppDraftToTestSubscription(current, importedApp)),
      );
      const nextTestingState = markInlineTestItemImported(
        inlineTestingRef.current,
        item.id,
      );
      commitInlineTestingState(nextTestingState);
      const renameNote =
        renamedGroups.length > 0
          ? `（同名已自动命名为「${renamedGroups.map((group) => group.to).join("、")}」）`
          : "";
      actions.showMainTransient(
        `已保存到 GKD 本地规则：新增 ${result.addedRules} 条${renameNote}`,
      );
    } catch (cause) {
      const detail = cause instanceof Error ? cause.message : "保存到 GKD 本地规则失败";
      setMessage(`${detail}。请先在 GKD 核对是否已写入，勿直接重复导入`);
    } finally {
      importingItemIdsRef.current.delete(item.id);
      setImportingItemIds(new Set(importingItemIdsRef.current));
      endLoading();
    }
  }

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

  async function generateAiRules(): Promise<void> {
    const mode = workspaceMode;
    if (mode === "single" && (!snapshot || !pickResult)) {
      actions.setAiNoticeMessage("请先在截图上选择目标控件");
      return;
    }
    if (mode === "flow" && flowSteps.length === 0) {
      actions.setAiNoticeMessage("流程里还没有步骤");
      return;
    }
    if (!canGenerateAiRules) {
      actions.setAiNoticeMessage("当前 session 已有候选或正在测试，请先开启新 session");
      setActiveTab("ai");
      return;
    }

    const requestSeq = ++aiRequestSeqRef.current;
    const targetProfileId = aiProfileStore.activeId;
    const originConfig = normalizeAiConfig(aiConfig);
    let requestConfig = withAiGenerationTimeout(aiConfig);
    const handleConfigAdjusted = (patch: Partial<AiModelConfig>): void => {
      const autoTunePatch = pickAiAutoTunePatch(patch);
      if (Object.keys(autoTunePatch).length > 0) {
        requestConfig = normalizeAiConfig({ ...requestConfig, ...autoTunePatch });
      }
      applyAiConfigAdjustment(targetProfileId, originConfig, patch);
    };
    const logAiRequest = (line: string): void => {
      actions.appendAiDebugLog(line, [originConfig.apiKey]);
    };
    startAiOperation("generate");
    actions.clearAiMessage();
    debugLog("ai", "generate:start", `mode=${mode}`, {
      mode,
      snapshotId: mode === "flow" ? activeFlowStep?.snapshot.id : snapshot?.id,
      multimodal: originConfig.supportsMultimodal,
      model: originConfig.model,
    });
    try {
      logAiRequest(`generate:start mode=${mode}`);
      const originalPrompt = mode === "flow" ? getFlowPrompt() : getSingleAiPrompt();
      const imageUrl = originConfig.supportsMultimodal
        ? await createAiImageForMode(mode).catch(() => undefined)
        : undefined;
      const messages = buildAiGenerateMessages({
        mode,
        prompt: originalPrompt,
        imageUrl,
      });
      logAiRequest(
        `generate:messages count=${messages.length} chars=${messages.reduce(
          (sum, item) => sum + aiMessageTextContent(item.content).length,
          0,
        )} multimodal=${Boolean(imageUrl)}`,
      );
      logAiRequest(
        `generate:timeout savedMs=${originConfig.timeoutMs} effectiveMs=${requestConfig.timeoutMs}`,
      );
      const nextCandidates = await requestAiCandidatesWithTextFallback({
        config: requestConfig,
        messages,
        phase: "generate",
        onDebugLog: logAiRequest,
        onConfigAdjusted: handleConfigAdjusted,
      });
      const sessionInput = {
        mode,
        snapshotId: mode === "flow" ? activeFlowStep?.snapshot.id : snapshot?.id,
        controlKey:
          mode === "flow"
            ? `flow:${flowSteps.map((step) => step.snapshot.id).join(",")}`
            : controlKeyForPick(snapshot, pickResult),
        title:
          mode === "flow"
            ? `${flowName || "流程规则"}`
            : nodeLabel(pickResult!.pickedNode),
        originalPrompt,
        contextSummary:
          mode === "flow"
            ? `${flowSteps.length} 个步骤`
            : `${nodeLabel(pickResult!.pickedNode)} / ${snapshot?.activityId ?? ""}`,
        appName: formatSnapshotAppName(mode === "flow" ? activeFlowStep?.snapshot ?? snapshot : snapshot),
        nodeId: mode === "flow" ? activeFlowStep?.pickResult?.pickedNode.id : pickResult?.pickedNode.id,
        thumbnailUrl: await createSessionThumbnailForMode(mode).catch(() => undefined),
      } satisfies Parameters<typeof addAiSession>[1];
      const allowActionDelay =
        effectiveRuleSettings.actionDelay !== null &&
        effectiveRuleSettings.actionDelay !== undefined &&
        effectiveRuleSettings.actionDelay >= 1000;
      let finalCandidates = nextCandidates;
      let autoRepaired = false;
      if (snapshot && mode === "single") {
        const machineBest = generatedCandidates.find(
          (c) =>
            c.validation.status === "satisfied" &&
            c.validation.hitCount === 1 &&
            c.risk.finalScore >= 70,
        );
        const loopResult = await runAiAutoRepairLoop({
          snapshot,
          pickedNode: pickResult?.pickedNode ?? null,
          initialCandidates: nextCandidates,
          machineHint: machineBest
            ? {
                matches: machineBest.rule.matches,
                action: machineBest.rule.action,
                swipeArg: machineBest.rule.swipeArg,
              }
            : null,
          options: { allowActionDelay },
          requestRepairCandidates: async (failurePrompt) => {
            logAiRequest("generate:auto-repair:start");
            return requestAiCandidatesWithTextFallback({
              config: requestConfig,
              messages: buildAiAutoRepairMessages({
                originalPrompt,
                failurePrompt,
                imageUrl,
              }),
              phase: "generate",
              onDebugLog: logAiRequest,
              onConfigAdjusted: handleConfigAdjusted,
            });
          },
        });
        finalCandidates = loopResult.rankedCandidates;
        autoRepaired = loopResult.autoRepairTriggered && loopResult.autoRepairSucceeded;
        if (loopResult.autoRepairError) {
          actions.appendAiDebugLog(
            `generate:auto-repair:error ${loopResult.autoRepairError}`,
          );
          actions.setAiErrorMessage(`自动返修未完成：${loopResult.autoRepairError}`);
        }
        if (loopResult.repairedCount > 0) {
          actions.appendAiDebugLog(`generate:auto-repaired count=${loopResult.repairedCount}`);
        }
        if (loopResult.autoRepairTriggered) {
          actions.appendAiDebugLog(
            `generate:auto-repair:done improved=${loopResult.autoRepairSucceeded} reasons=${loopResult.autoRepairReasons.join(";")}`,
          );
        }
      }

      // 等返修完成后再基于最新的 inlineTestingRef.current 创建/复用 session，避免覆盖等待期间的用户操作
      const latestTestingState = inlineTestingRef.current;
      const latestActiveSession = activeAiSession
        ? latestTestingState.aiSessions.find((s) => s.id === activeAiSession.id) ?? null
        : null;
      const reusableSession =
        latestActiveSession &&
        latestActiveSession.mode === sessionInput.mode &&
        String(latestActiveSession.snapshotId ?? "") === String(sessionInput.snapshotId ?? "") &&
        latestActiveSession.controlKey === sessionInput.controlKey &&
        latestActiveSession.candidates.length === 0
          ? latestActiveSession
          : latestTestingState.aiSessions.find(
              (s) =>
                s.source !== "external" &&
                s.mode === sessionInput.mode &&
                String(s.snapshotId ?? "") === String(sessionInput.snapshotId ?? "") &&
                s.controlKey === sessionInput.controlKey &&
                s.candidates.length === 0 &&
                s.candidateIds.length === 0 &&
                s.feedbackHistory.length === 0,
            ) ?? null;
      const withSession = reusableSession
        ? latestTestingState
        : addAiSession(latestTestingState, sessionInput);
      const sessionId = reusableSession?.id ?? withSession.aiSessions[0]?.id ?? null;
      const withCandidates = sessionId
        ? setAiSessionCandidates(withSession, sessionId, finalCandidates)
        : withSession;
      commitInlineTestingState(withCandidates);
      if (requestSeq === aiRequestSeqRef.current) {
        setActiveAiSessionId(sessionId);
        setAiCandidates(finalCandidates);
        setSelectedAiCandidateId(finalCandidates[0]?.id ?? null);
        setAiGeneratedMode(mode);
        setActiveTab("ai");
        actions.showAiTransient(
          autoRepaired
            ? `AI 返回 ${finalCandidates.length} 个候选（已自动验靶返修并重排）`
            : `AI 返回 ${finalCandidates.length} 个候选（已按静态置信度排序）`,
        );
      } else {
        actions.showAiTransient(`后台 AI 生成已完成（${finalCandidates.length} 个候选已写入原 session）`);
      }
      logAiRequest(`generate:done candidates=${finalCandidates.length}`);
      debugLog("ai", "generate:ok", `${nextCandidates.length} candidates`, {
        mode,
        candidateCount: nextCandidates.length,
        sessionId,
      });
    } catch (cause) {
      const errMsg = formatAiError(cause, originConfig.apiKey);
      if (requestSeq === aiRequestSeqRef.current) {
        actions.setAiErrorMessage(errMsg);
      }
      logAiRequest(`generate:error ${errMsg}`);
      debugLog("error", "ai:generate:fail", errMsg, { mode });
    } finally {
      finishAiOperation();
    }
  }

  async function createNewAiSession(): Promise<void> {
    if (aiLoading) {
      actions.setAiNoticeMessage("正在等待 AI 响应，请稍候再开启新 session");
      return;
    }
    const input = createCurrentAiSessionInput(
      true,
      await createSessionThumbnailForMode(workspaceMode).catch(() => undefined),
    );
    if (!input) return;

    // 若当前已有同快照同控件的空白新 session，直接复用，避免连续点击产生多条 0 候选空会话
    const existingEmptySession = inlineTestingRef.current.aiSessions.find(
      (session) =>
        session.source !== "external" &&
        session.mode === input.mode &&
        String(session.snapshotId ?? "") === String(input.snapshotId ?? "") &&
        session.controlKey === input.controlKey &&
        session.candidates.length === 0 &&
        session.candidateIds.length === 0 &&
        session.feedbackHistory.length === 0,
    );
    if (existingEmptySession) {
      setActiveAiSessionId(existingEmptySession.id);
      setAiCandidates([]);
      setSelectedAiCandidateId(null);
      setAiGeneratedMode(input.mode);
      setActiveTab("ai");
      actions.showAiTransient("已切换到空白新 session，可直接点击生成");
      return;
    }

    const nextState = addAiSession(inlineTestingRef.current, input);
    const sessionId = nextState.aiSessions[0]?.id ?? null;
    commitInlineTestingState(nextState);
    setActiveAiSessionId(sessionId);
    setAiCandidates([]);
    setSelectedAiCandidateId(null);
    setAiGeneratedMode(input.mode);
    setActiveTab("ai");
    actions.showAiTransient("已开启新的 AI session");
  }

  async function selectAiSession(sessionId: string): Promise<void> {
    if (aiLoading) {
      actions.setAiNoticeMessage("正在等待 AI 响应，请稍候切换 session");
      return;
    }
    const session = inlineTestingRef.current.aiSessions.find((item) => item.id === sessionId);
    if (!session) return;

    const isExternal = session.source === "external";
    if (isExternal) {
      setExternalAiSessionId(session.id);
      setExternalAiCandidates(session.candidates);
      setExternalAiMode(session.mode);
    } else {
      setActiveAiSessionId(session.id);
      setAiCandidates(session.candidates);
      setAiGeneratedMode(session.mode);
    }
    setSelectedAiCandidateId(session.candidates[0]?.id ?? null);
    setWorkspaceMode(session.mode);
    if (session.mode === "single" && session.snapshotId && client) {
      await loadSnapshotForAiSession(session, client);
    } else if (session.mode === "flow" && session.snapshotId && client) {
      await actions.loadFlowCanvasSnapshot(session.snapshotId, client);
    }
    if (isExternal) {
      setExternalAiSessionId(session.id);
      setExternalAiCandidates(session.candidates);
      setExternalAiMode(session.mode);
      setSelectedAiCandidateId(session.candidates[0]?.id ?? null);
      setWorkspaceMode(session.mode);
      setActiveTab("prompt");
    } else {
      // 加载快照会经 openSnapshot → clearAiCandidateState 清空候选与 activeAiSessionId，
      // 这里必须恢复回该 session 的候选，否则用户选中 session 后看到空候选、
      // 生成按钮被禁用。
      setActiveAiSessionId(session.id);
      setAiCandidates(session.candidates);
      setSelectedAiCandidateId(session.candidates[0]?.id ?? null);
      setAiGeneratedMode(session.mode);
      setWorkspaceMode(session.mode);
      setActiveTab("ai");
    }
  }

  function removeAiSession(sessionId: string): void {
    const targetSession = inlineTestingRef.current.aiSessions.find(
      (item) => item.id === sessionId,
    );
    const linkedItems = inlineTestingRef.current.items.filter(
      (item) => item.aiSessionId === sessionId,
    );
    if (
      targetSession &&
      (targetSession.candidates.length > 0 || linkedItems.length > 0) &&
      typeof window !== "undefined" &&
      typeof window.confirm === "function" &&
      !window.confirm(
        `确定删除该 AI session 吗？\n将同时移除 ${targetSession.candidates.length} 个候选及 ${linkedItems.length} 条关联测试记录。`,
      )
    ) {
      return;
    }
    const hadTestingItems = linkedItems.some((item) => item.status === "testing");
    const nextState = deleteAiSession(inlineTestingRef.current, sessionId);
    commitInlineTestingState(nextState);
    if (externalAiSessionId === sessionId || externalAiSession?.id === sessionId) {
      setExternalAiSessionId(null);
      setExternalAiCandidates([]);
      setExternalAiMode(null);
      setSelectedAiCandidateId(null);
    }
    if (activeAiSessionId === sessionId || activeAiSession?.id === sessionId) {
      const nextSession =
        filterAiSessionsByMode(nextState, workspaceMode)
          .filter((session) => session.source !== "external")
          .find((session) =>
            sessionMatchesCurrentAiContext(
              session,
              currentAiSessionSnapshotId,
              currentAiSessionControlKey,
              currentAiSessionNodeId,
            ),
          ) ?? null;
      setActiveAiSessionId(nextSession?.id ?? null);
      setAiCandidates(nextSession?.candidates ?? []);
      setSelectedAiCandidateId(nextSession?.candidates[0]?.id ?? null);
      setAiGeneratedMode(nextSession?.mode ?? null);
    }
    if (hadTestingItems) {
      void syncInlineTestsToGkd(nextState, "已删除 AI session 并同步 GKD");
    } else {
      actions.showAiTransient("已删除 AI session");
    }
  }

  function formatCurrentAiSessionTitle(): string {
    if (workspaceMode === "flow") {
      const stepCount = flowSteps.length;
      const snapshotIds = flowSteps.map((step) => step.snapshot.id).join(",");
      return `${flowName || "流程规则"} / ${stepCount} 步 / 快照 ${snapshotIds || "-"}`;
    }
    if (!snapshot || !pickResult) return "单步规则";
    return [
      `快照 ${snapshot.id}`,
      shortActivity(snapshot.activityId),
      nodeLabel(pickResult.pickedNode),
    ].join(" / ");
  }

  function formatCurrentAiSessionContext(): string {
    if (workspaceMode === "flow") {
      return flowSteps
        .map((step, index) => `步骤 ${index + 1}: 快照 ${step.snapshot.id} ${shortActivity(step.snapshot.activityId)}`)
        .join(" | ");
    }
    if (!snapshot || !pickResult) return "";
    const node = pickResult.pickedNode;
    const parts = [
      snapshot.sourceName || `快照 ${snapshot.id}`,
      snapshot.activityId ?? "未知页面",
      `#${node.id} ${nodeLabel(node)}`,
    ];
    return parts.join(" / ");
  }

  async function createSessionThumbnailForMode(
    mode: "single" | "flow",
  ): Promise<string | undefined> {
    const sourceSnapshot = mode === "flow" ? activeFlowStep?.snapshot ?? snapshot : snapshot;
    return sourceSnapshot ? createSnapshotThumbnail(sourceSnapshot) : undefined;
  }

  async function createAiImageForMode(
    mode: "single" | "flow",
    nodeIdOverride?: number | string | null,
  ): Promise<string | undefined> {
    const sourceSnapshot = mode === "flow" ? activeFlowStep?.snapshot ?? null : snapshot;
    if (!sourceSnapshot) return undefined;
    const overrideNode =
      nodeIdOverride !== undefined && nodeIdOverride !== null
        ? resolveSnapshotNodeById(sourceSnapshot, nodeIdOverride)
        : null;
    const highlightNode =
      overrideNode ??
      (mode === "flow"
        ? activeFlowStep?.pickResult?.pickedNode ?? null
        : pickResult?.pickedNode ?? null);
    return createAiMultimodalImage(sourceSnapshot, highlightNode);
  }

  async function loadSnapshotForAiSession(
    session: InlineAiSession,
    targetClient: DeviceApiClient,
  ): Promise<void> {
    if (!session.snapshotId) return;

    const numericId = Number(session.snapshotId);
    setOpeningId(numericId);
    setMessage(null);
    try {
      const nextSnapshot =
        snapshot?.id === numericId ? snapshot : await targetClient.loadSnapshot(numericId);
      actions.openSnapshot(nextSnapshot);
      const point = pointFromControlKey(session.controlKey);
      const exactNode = resolveSnapshotNodeById(nextSnapshot, session.nodeId);
      const nextPick = exactNode
        ? {
            ...pickExistingNode(nextSnapshot, exactNode),
            ...(point ? { point } : {}),
          }
        : point
          ? pickNodeAtPoint(nextSnapshot, point)
          : null;
      setWorkspaceMode("single");
      setSelectedSnapshotId(String(numericId));
      setPickResult(nextPick);
      setSelectedCandidateId(null);
      if (!nextPick) {
        setMessage("已跳转到 session 快照，请重新选择目标控件");
      }
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : "加载 session 快照失败");
    } finally {
      setOpeningId(null);
    }
  }

  async function importPastedAiResult(): Promise<void> {
    const text = aiPasteText.trim();
    if (!text) {
      actions.setPersistentExternalAiMessage("请先粘贴 AI 返回内容");
      return;
    }

    const input = createCurrentAiSessionInput(
      false,
      await createSessionThumbnailForMode(workspaceMode).catch(() => undefined),
      actions.setPersistentExternalAiMessage,
    );
    if (!input) return;

    try {
      const rawCandidates = parseAiCandidates(text);
      if (rawCandidates.length === 0) {
        actions.setPersistentExternalAiMessage("没有提取到可用规则");
        return;
      }

      const allowActionDelay =
        effectiveRuleSettings.actionDelay !== null &&
        effectiveRuleSettings.actionDelay !== undefined &&
        effectiveRuleSettings.actionDelay >= 1000;
      let nextCandidates = rawCandidates;
      if (snapshot && input.mode === "single") {
        const pickedNode = pickResult?.pickedNode ?? null;
        const reranked = rerankAiCandidates(
          snapshot,
          rawCandidates,
          pickedNode,
          { allowActionDelay },
        );
        nextCandidates = reranked.rankedCandidates;
        const assessment = assessAiAutoRepairNeed(
          snapshot,
          reranked,
          pickedNode,
          { allowActionDelay },
        );
        const machineBest = generatedCandidates.find(
          (c) =>
            c.validation.status === "satisfied" &&
            c.validation.hitCount === 1 &&
            c.risk.finalScore >= 70,
        );
        const machineHint = machineBest
          ? { matches: machineBest.rule.matches, action: machineBest.rule.action }
          : null;

        if (!reranked.bestPassed || assessment.needsRepair) {
          const failurePrompt = buildAiStaticFailurePrompt({
            snapshot,
            candidates: reranked.rankedCandidates,
            verifications: reranked.verifications,
            pickedNode,
            qualityReasons: assessment.reasons,
            machineHint,
            audience: "external",
            options: { allowActionDelay },
          });
          setExternalAiStaticFailurePrompt(failurePrompt);
          actions.setPersistentExternalAiMessage(
            !reranked.bestPassed
              ? "⚠️ 提示：候选未通过快照静态验靶（0命中、错靶或存在高危规则）。可点击下方按钮一键复制诊断提示词贴回 AI 修正。"
              : `⚠️ 提示：候选存在稳定性隐患（${assessment.reasons[0] ?? "需按诊断加固"}）。可点击下方按钮一键复制诊断提示词贴回 AI 修正。`,
          );
        } else {
          setExternalAiStaticFailurePrompt(null);
          if (reranked.repairedCount > 0) {
            actions.showExternalAiTransient(
              `已提取 ${nextCandidates.length} 个规则（已自动纠偏 ${reranked.repairedCount} 处机械错误并按静态置信度排序）`,
            );
          } else {
            actions.showExternalAiTransient(`已提取 ${nextCandidates.length} 个外部 AI 规则候选（已按静态置信度排序）`);
          }
        }
      } else {
        setExternalAiStaticFailurePrompt(null);
        actions.showExternalAiTransient(`已提取 ${nextCandidates.length} 个外部 AI 规则候选`);
      }

      const reusableExternalSession =
        externalAiSessionId
          ? inlineTestingRef.current.aiSessions.find(
              (session) =>
                session.id === externalAiSessionId &&
                session.mode === input.mode &&
                String(session.snapshotId ?? "") === String(input.snapshotId ?? "") &&
                session.controlKey === input.controlKey,
            ) ?? null
          : null;
      const hadActiveTestsInSession = reusableExternalSession
        ? inlineTestingRef.current.items.some(
            (item) =>
              item.aiSessionId === reusableExternalSession.id &&
              item.status === "testing",
          )
        : false;
      const withSession = reusableExternalSession
        ? inlineTestingRef.current
        : addAiSession(inlineTestingRef.current, {
            ...input,
            source: "external",
            title: `外部 AI / ${input.title}`,
          });
      const sessionId = reusableExternalSession?.id ?? withSession.aiSessions[0]?.id ?? null;
      const nextState = sessionId
        ? setAiSessionCandidates(withSession, sessionId, nextCandidates)
        : withSession;
      commitInlineTestingState(nextState);
      if (hadActiveTestsInSession) {
        void syncInlineTestsToGkd(nextState, "已替换外部 AI 新一轮候选并停止上一轮测试");
      }
      setExternalAiSessionId(sessionId);
      setExternalAiCandidates(nextCandidates);
      setSelectedAiCandidateId(nextCandidates[0]?.id ?? null);
      setExternalAiMode(input.mode);
      setAiPasteText("");
    } catch (cause) {
      actions.setPersistentExternalAiMessage(cause instanceof Error ? cause.message : "解析 AI 返回内容失败");
    }
  }

  function resolveSnapshotNodeById(
    targetSnapshot: ParsedGkdSnapshot,
    nodeId: number | string | undefined,
  ): NormalizedSnapshotNode | null {
    if (nodeId === undefined || nodeId === "") return null;
    const numericId = typeof nodeId === "number" ? nodeId : Number(nodeId);
    if (!Number.isFinite(numericId)) return null;
    return targetSnapshot.nodeById.get(numericId) ?? null;
  }

  function verifyCandidateBeforeTestZone(
    candidate: AiRuleCandidate,
    reportError: (msg: string) => void,
    sessionSnapshotId?: number | string,
    sessionNodeId?: number | string,
    sessionMode?: "single" | "flow",
  ): boolean {
    const effectiveMode = sessionMode ?? workspaceMode;
    const snapshotMatches =
      Boolean(snapshot) &&
      (sessionSnapshotId === undefined ||
        String(sessionSnapshotId) === String(snapshot?.id));
    const targetNode =
      snapshot && snapshotMatches
        ? resolveSnapshotNodeById(snapshot, sessionNodeId) ??
          pickResult?.pickedNode ??
          null
        : null;
    const swipeHardErrors = collectAppDraftSwipeHardErrors(
      candidate.app,
      snapshotMatches ? snapshot : null,
      targetNode,
    );
    if (swipeHardErrors.length > 0) {
      if (actionMode === "swipe") {
        actions.triggerSwipeFormErrorFocus();
      }
      reportError(`无法加入测试：${candidate.title} ${swipeHardErrors[0]}`);
      return false;
    }
    if (effectiveMode !== "single" || !snapshot) return true;
    if (!snapshotMatches) {
      return true;
    }
    const verification = verifyAiCandidates(snapshot, [candidate], targetNode)[0];
    if (!verification) return true;
    if (verification.failureCodes.includes("invalid_selector")) {
      reportError(
        `无法加入测试：${candidate.title} 包含无效选择器（${verification.diagnostics[0] || "语法无法解析"}）`,
      );
      return false;
    }
    if (verification.failureCodes.includes("wrong_target")) {
      const confirmed = window.confirm(
        `⚠️ 风险提示：${candidate.title} 在当前快照上命中了非目标节点（${verification.diagnostics[0] || "错靶"}）。\n\n确定仍要加入测试集合吗？`,
      );
      if (!confirmed) {
        reportError(`已取消加入测试：${candidate.title} 存在错靶风险`);
        return false;
      }
    }
    return true;
  }

  function addExternalAiCandidateToTestZone(candidate: AiRuleCandidate): void {
    if (!externalAiSessionId) {
      actions.setPersistentExternalAiMessage("请先提取外部 AI 规则");
      return;
    }
    if (
      !verifyCandidateBeforeTestZone(
        candidate,
        actions.setPersistentExternalAiMessage,
        externalAiSession?.snapshotId,
        externalAiSession?.nodeId,
        externalAiSession?.mode,
      )
    ) {
      return;
    }
    const nextState = startAiCandidateTest(
      inlineTestingRef.current,
      externalAiSessionId,
      candidate,
    );
    commitInlineTestingState(nextState);
    void syncInlineTestsToGkd(nextState, `${candidate.title} 已加入当前测试集合`);
  }

  function createCurrentAiSessionInput(
    focusAiTabOnError = true,
    thumbnailUrl?: string,
    onError: (msg: string) => void = actions.setAiNoticeMessage,
  ): Parameters<typeof addAiSession>[1] | null {
    const mode = workspaceMode;
    if (mode === "single" && (!snapshot || !pickResult)) {
      onError("请先在截图上选择目标控件");
      if (focusAiTabOnError) setActiveTab("ai");
      return null;
    }
    if (mode === "flow" && flowSteps.length === 0) {
      onError("流程里还没有步骤");
      if (focusAiTabOnError) setActiveTab("ai");
      return null;
    }

    const originalPrompt = mode === "flow" ? getFlowPrompt() : getSingleAiPrompt();
    return {
      mode,
      snapshotId: mode === "flow" ? activeFlowStep?.snapshot.id : snapshot?.id,
      controlKey:
        mode === "flow"
          ? `flow:${flowSteps.map((step) => step.snapshot.id).join(",")}`
          : controlKeyForPick(snapshot, pickResult),
      title: formatCurrentAiSessionTitle(),
      originalPrompt,
      contextSummary: formatCurrentAiSessionContext(),
      appName: formatSnapshotAppName(mode === "flow" ? activeFlowStep?.snapshot ?? snapshot : snapshot),
      nodeId: mode === "flow" ? activeFlowStep?.pickResult?.pickedNode.id : pickResult?.pickedNode.id,
      thumbnailUrl,
    };
  }

  function addAiCandidateToTestZone(candidate: AiRuleCandidate): void {
    if (!activeAiSession) {
      actions.setAiNoticeMessage("请先生成一个 AI 会话");
      return;
    }
    if (
      !verifyCandidateBeforeTestZone(
        candidate,
        actions.setAiNoticeMessage,
        activeAiSession.snapshotId,
        activeAiSession.nodeId,
        activeAiSession.mode,
      )
    ) {
      return;
    }
    const nextState = startAiCandidateTest(
      inlineTestingRef.current,
      activeAiSession.id,
      candidate,
    );
    commitInlineTestingState(nextState);
    void syncInlineTestsToGkd(nextState, `${candidate.title} 已加入当前测试集合`);
  }

  function buildAiFeedbackHistoryItems(
    feedbacks: AiCandidateFeedback[],
  ): InlineAiFeedbackHistoryItem[] {
    return feedbacks.map((f) => {
      const swipeSummary = collectCandidateSwipeSummaries(f.candidate)[0];
      const firstGroup = f.candidate.app.groups[0];
      const firstRule = firstGroup?.rules[0];
      const action =
        swipeSummary?.action ?? firstRule?.action ?? firstGroup?.action;
      const actionCd =
        swipeSummary?.actionCd ?? firstRule?.actionCd ?? firstGroup?.actionCd;
      const actionDelay =
        swipeSummary?.actionDelay ??
        firstRule?.actionDelay;
      return {
        candidateId: f.candidate.id,
        title: f.candidate.title,
        result: String(f.category ?? f.result),
        note: f.note.trim(),
        selectors: collectAiCandidateSelectors(f.candidate).slice(0, 4),
        ...(action ? { action } : {}),
        ...(swipeSummary?.swipeArg ? { swipeArg: swipeSummary.swipeArg } : {}),
        ...(typeof actionCd === "number" ? { actionCd } : {}),
        ...(typeof actionDelay === "number" ? { actionDelay } : {}),
      };
    });
  }

  function enrichCurrentFeedback(feedbacks: AiCandidateFeedback[]): AiCandidateFeedback[] {
    return feedbacks.map((feedback) => {
      const sourceSession = aiCandidates.includes(feedback.candidate) ? activeAiSession
        : externalAiCandidates.includes(feedback.candidate) ? externalAiSession : null;
      const snapshotId = feedback.snapshotId ?? sourceSession?.snapshotId ?? snapshot?.id;
      if (!snapshot || String(snapshotId) !== String(snapshot.id)
        || feedback.candidate.app.id !== snapshot.appId) {
        return { ...feedback, snapshotId, appId: feedback.candidate.app.id,
          staticValidation: "unknown", knownLimitations: ["当前工作区快照不属于该反馈会话，未重新验证。"] };
      }
      const validation = validateAiCandidateAgainstSnapshot(feedback.candidate, snapshot);
      return { ...feedback, snapshotId: snapshot.id, appId: snapshot.appId,
        staticValidation: validation.status === "invalid" ? "unknown" : validation.status,
        diagnostics: validation.diagnostics,
        knownLimitations: describeRulePreview(feedback.candidate.app, snapshot, validation).unknowns };
    });
  }

  async function copyAiFeedbackPrompt(
    feedbacks: AiCandidateFeedback[],
    modeOverride?: "single" | "flow" | null,
  ): Promise<void> {
    if (feedbacks.length === 0) {
      actions.setPersistentExternalAiMessage("请先填写至少一条测试反馈");
      return;
    }
    const mode = modeOverride ?? aiGeneratedMode ?? workspaceMode;
    actions.setPersistentExternalAiMessage(null);
    try {
      const session = externalAiSession;
      const enriched = enrichCurrentFeedback(feedbacks);
      await copyTextToClipboard(
        buildExternalFeedbackPrompt(enriched, mode === "flow", session?.feedbackHistory),
      );
      if (session) {
        const feedbackEntry: InlineAiFeedbackHistoryEntry = {
          at: Date.now(),
          generation: session.generation > 0 ? session.generation : 1,
          note: feedbacks
            .map((f) => `${f.candidate.title}: ${f.result}${f.note.trim() ? ` (${f.note.trim()})` : ""}`)
            .join("；"),
          items: buildAiFeedbackHistoryItems(feedbacks),
        };
        commitInlineTestingState(
          appendAiSessionFeedback(inlineTestingRef.current, session.id, feedbackEntry),
        );
      }
      actions.showExternalAiTransient("已复制测试反馈 prompt，可粘贴给外部 AI 修正规则");
      actions.appendAiDebugLog(`feedback:copied mode=${mode} count=${feedbacks.length}`);
    } catch (cause) {
      actions.setPersistentExternalAiMessage(cause instanceof Error ? cause.message : "复制测试反馈失败");
      actions.appendAiDebugLog(`feedback:error ${cause instanceof Error ? cause.message : "copy failed"}`);
    }
  }

  async function sendAiFeedback(feedbacks: AiCandidateFeedback[]): Promise<void> {
    if (feedbacks.length === 0) {
      actions.setAiNoticeMessage("请先填写至少一条测试反馈");
      return;
    }
    const requestSeq = ++aiRequestSeqRef.current;
    const mode = aiGeneratedMode ?? workspaceMode;
    let session = activeAiSession;
    if (!session) {
      const fallbackInput = createCurrentAiSessionInput(false);
      if (fallbackInput) {
        const createdState = addAiSession(inlineTestingRef.current, fallbackInput);
        commitInlineTestingState(createdState);
        session = createdState.aiSessions[0] ?? null;
        if (session) {
          setActiveAiSessionId(session.id);
        }
      }
    }
    const originSessionId = session?.id ?? null;
    const originRound = session?.generation && session.generation > 0 ? session.generation : 1;
    const snapshotMatchesSession = Boolean(
      snapshot &&
        (session?.snapshotId === undefined ||
          String(session.snapshotId) === String(snapshot.id)),
    );
    const originalPrompt =
      session?.originalPrompt ?? (mode === "flow" ? getFlowPrompt() : getSingleAiPrompt());
    const targetProfileId = aiProfileStore.activeId;
    const originConfig = normalizeAiConfig(aiConfig);
    let requestConfig = withAiGenerationTimeout(aiConfig);
    const handleConfigAdjusted = (patch: Partial<AiModelConfig>): void => {
      const autoTunePatch = pickAiAutoTunePatch(patch);
      if (Object.keys(autoTunePatch).length > 0) {
        requestConfig = normalizeAiConfig({ ...requestConfig, ...autoTunePatch });
      }
      applyAiConfigAdjustment(targetProfileId, originConfig, patch);
    };
    const logAiRequest = (line: string): void => {
      actions.appendAiDebugLog(line, [originConfig.apiKey]);
    };
    startAiOperation("feedback");
    actions.clearAiMessage();
    try {
      const canAttachImage =
        originConfig.supportsMultimodal && (mode === "flow" || snapshotMatchesSession);
      const imageUrl = canAttachImage
        ? await createAiImageForMode(mode, session?.nodeId ?? null).catch(() => undefined)
        : undefined;
      const enrichedFeedbacks = enrichCurrentFeedback(feedbacks);
      const messages = buildAiBatchFeedbackMessages({
        mode,
        originalPrompt,
        feedbacks: enrichedFeedbacks,
        imageUrl,
        feedbackHistory: session?.feedbackHistory,
      });
      logAiRequest(
        `feedback:start mode=${mode} round=${originRound} count=${feedbacks.length} multimodal=${Boolean(imageUrl)} snapshotMatch=${snapshotMatchesSession}`,
      );
      const nextCandidates = await requestAiCandidatesWithTextFallback({
        config: requestConfig,
        messages,
        phase: "feedback",
        onDebugLog: logAiRequest,
        onConfigAdjusted: handleConfigAdjusted,
      });
      let finalCandidates = nextCandidates;
      let autoRepaired = false;
      if (snapshot && mode === "single" && snapshotMatchesSession) {
        const feedbackPickedNode =
          resolveSnapshotNodeById(snapshot, session?.nodeId) ??
          pickResult?.pickedNode ??
          null;
        const machineBest =
          feedbackPickedNode && pickResult?.pickedNode.id === feedbackPickedNode.id
            ? generatedCandidates.find(
                (c) =>
                  c.validation.status === "satisfied" &&
                  c.validation.hitCount === 1 &&
                  c.risk.finalScore >= 70,
              )
            : undefined;
        const allowActionDelay =
          (effectiveRuleSettings.actionDelay !== null &&
            effectiveRuleSettings.actionDelay !== undefined &&
            effectiveRuleSettings.actionDelay >= 1000) ||
          feedbacks.some((feedback) => {
            const rawResult = String(feedback.result);
            const rawCategory = String(feedback.category ?? "");
            return (
              rawResult === "triggered-no-close" ||
              rawCategory === "triggered-no-close" ||
              rawResult === "action-or-target-failed" ||
              rawCategory === "action-or-target-failed"
            );
          });
        const loopResult = await runAiAutoRepairLoop({
          snapshot,
          pickedNode: feedbackPickedNode,
          initialCandidates: nextCandidates,
          maxRepairRounds: 1,
          machineHint: machineBest
            ? {
                matches: machineBest.rule.matches,
                action: machineBest.rule.action,
                swipeArg: machineBest.rule.swipeArg,
              }
            : null,
          options: { allowActionDelay },
          requestRepairCandidates: async (failurePrompt) => {
            logAiRequest("feedback:auto-repair:start");
            return requestAiCandidatesWithTextFallback({
              config: requestConfig,
              messages: buildAiAutoRepairMessages({
                originalPrompt,
                failurePrompt,
                imageUrl,
              }),
              phase: "feedback",
              onDebugLog: logAiRequest,
              onConfigAdjusted: handleConfigAdjusted,
            });
          },
        });
        finalCandidates = loopResult.rankedCandidates;
        autoRepaired = loopResult.autoRepairTriggered && loopResult.autoRepairSucceeded;
        if (loopResult.autoRepairError) {
          actions.appendAiDebugLog(
            `feedback:auto-repair:error ${loopResult.autoRepairError}`,
          );
          actions.setAiErrorMessage(`自动返修未完成：${loopResult.autoRepairError}`);
        }
        if (loopResult.repairedCount > 0) {
          actions.appendAiDebugLog(`feedback:auto-repaired count=${loopResult.repairedCount}`);
        }
        if (loopResult.autoRepairTriggered) {
          actions.appendAiDebugLog(
            `feedback:auto-repair:done improved=${loopResult.autoRepairSucceeded} reasons=${loopResult.autoRepairReasons.join(";")}`,
          );
        }
      } else if (mode === "single" && !snapshotMatchesSession) {
        actions.appendAiDebugLog("feedback:skip-rerank reason=snapshot-mismatch");
      }

      const feedbackEntry: InlineAiFeedbackHistoryEntry = {
        at: Date.now(),
        generation: originRound,
        note: feedbacks
          .map((f) => `${f.candidate.title}: ${f.result}${f.note.trim() ? ` (${f.note.trim()})` : ""}`)
          .join("；"),
        items: buildAiFeedbackHistoryItems(feedbacks),
      };

      let hadActiveTestsInSession = false;
      if (originSessionId) {
        let stateBeforeNextRound = inlineTestingRef.current;
        hadActiveTestsInSession = stateBeforeNextRound.items.some(
          (item) =>
            item.aiSessionId === originSessionId && item.status === "testing",
        );
        // 把本轮已提交失败反馈的候选对应测试项标记为 invalid / mistouch，避免旧轮次测试状态仍停留在 testing/tested
        for (const fb of feedbacks) {
          const itemKey = aiCandidateSourceKey(
            originSessionId,
            fb.candidate.id,
            session?.generation ?? 0,
          );
          const matchedItem = stateBeforeNextRound.items.find(
            (item) =>
              item.aiSessionId === originSessionId && item.sourceKey === itemKey,
          );
          if (matchedItem && matchedItem.status !== "valid") {
            const failureStatus: Exclude<InlineTestStatus, "idle" | "testing"> =
              fb.result === "mistouch" || fb.result === "swipe-mistouch"
                ? "mistouch"
                : "invalid";
            stateBeforeNextRound = markInlineTestItemResult(
              stateBeforeNextRound,
              matchedItem.id,
              failureStatus,
              Date.now(),
              fb.note.trim() || undefined,
            );
          }
        }
        const nextState = setAiSessionCandidates(
          stateBeforeNextRound,
          originSessionId,
          finalCandidates,
          Date.now(),
          feedbackEntry,
        );
        commitInlineTestingState(nextState);
        if (hadActiveTestsInSession) {
          void syncInlineTestsToGkd(
            nextState,
            `已进入第 ${originRound + 1} 轮候选并停止上一轮测试`,
          );
        }
      }
      if (requestSeq === aiRequestSeqRef.current) {
        setAiCandidates(finalCandidates);
        setSelectedAiCandidateId(finalCandidates[0]?.id ?? null);
        setAiGeneratedMode(mode);
        setActiveTab("ai");
        actions.showAiTransient(
          autoRepaired
            ? `第 ${originRound + 1} 轮反馈已返回 ${finalCandidates.length} 个候选（已自动验靶返修并重排）`
            : `第 ${originRound + 1} 轮反馈已返回 ${finalCandidates.length} 个候选`,
        );
      } else {
        actions.showAiTransient(
          `后台第 ${originRound + 1} 轮反馈已完成（${finalCandidates.length} 个候选已写入原 session）`,
        );
      }
      logAiRequest(`feedback:done round=${originRound + 1} candidates=${finalCandidates.length}`);
    } catch (cause) {
      const errMsg = formatAiError(cause, originConfig.apiKey);
      if (requestSeq === aiRequestSeqRef.current) {
        actions.setAiErrorMessage(errMsg);
      }
      logAiRequest(`feedback:error ${errMsg}`);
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
  return { commitInlineTestingState, startCandidateInlineTest, startFlowInlineTest, syncInlineTestsToGkd, runSyncToGkd, commitLibraryTest, startLibraryTest, finishLibraryTest, endInlineTest, restartInlineTest, endAllActiveInlineTests, clearFinishedInlineTests, deleteInlineTestRecord, markInlineTestResult, importInlineItem, saveInlineItemToLocalRules, commitAiProfileStore, clearCurrentAiConfigLocal, saveAiProfileLocal, applyAiConfigAdjustment, selectAiProfileLocal, deleteAiProfileLocal, testAiConfigLocal, generateAiRules, createNewAiSession, selectAiSession, removeAiSession, formatCurrentAiSessionTitle, formatCurrentAiSessionContext, createSessionThumbnailForMode, createAiImageForMode, loadSnapshotForAiSession, importPastedAiResult, resolveSnapshotNodeById, verifyCandidateBeforeTestZone, addExternalAiCandidateToTestZone, createCurrentAiSessionInput, addAiCandidateToTestZone, buildAiFeedbackHistoryItems, enrichCurrentFeedback, copyAiFeedbackPrompt, sendAiFeedback, startAiOperation, requestAiCandidatesWithTextFallback, finishAiOperation };
}
