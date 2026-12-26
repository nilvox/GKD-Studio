import { ruleContentKey } from "../../lib/candidateIdentity";
import { debugLog } from "../../lib/debugLog";
import { appendLocalRulesWithUniqueNames } from "../../lib/deviceApi";
import { isSupportedGkdApp } from "../../lib/gkdTarget";
import { createAppRuleDraft, selectFallbackCandidates } from "../../lib/ruleDraft";
import { addAppDraftToTestSubscription, exportRawSubscription, markImportedAndClearBuffer } from "../../lib/testSubscription";
import { buildActiveTestSubscription, clearFinishedInlineTestItems, deleteInlineTestItem, endAllInlineTests, markInlineTestItemImported, markInlineTestItemResult, removeInlineTestItem, restartInlineTestItem, startOfflineCandidateTest, type InlineRuleTestItem, type InlineRuleTestingState, type InlineTestStatus } from "../../lib/inlineRuleTesting";
import { saveInlineTestingState } from "../../lib/androidLite/storage";
import { createSnapshotThumbnail } from "../../lib/androidLite/snapshotImage";
import { controlKeyForPick, formatSnapshotAppName, isInlineItemImported, selectorDisplayIndex } from "../../lib/androidLite/snapshot";
import type { SelectorCandidate } from "../../types/ruleDraft";
import { inlineStatusLabel } from "../../lib/inlineTestStatusLabels";
import { buildLibraryTestSubscription } from "../../lib/subscriptionTesting";
import { libraryContentKey } from "../../lib/subscriptionLibrary";
import type { LibrarySelection, LibraryTest } from "../../types/subscriptionLibrary";
import { humanStrategyTitle } from "../../lib/androidLite/candidateText";
import type { AiScope } from "./actionScopeTypes";
import type { AndroidLiteActions, AiActions } from "./actionContracts";

// AiTesting actions, split from createAiActions.ts. Cross-group calls go through the composed action registry.
export function createAiTestingActions(
  scope: AiScope,
  actions: AndroidLiteActions,
): Pick<AiActions, "commitInlineTestingState" | "startCandidateInlineTest" | "startFlowInlineTest" | "syncInlineTestsToGkd" | "runSyncToGkd" | "commitLibraryTest" | "startLibraryTest" | "finishLibraryTest" | "endInlineTest" | "restartInlineTest" | "endAllActiveInlineTests" | "clearFinishedInlineTests" | "deleteInlineTestRecord" | "markInlineTestResult" | "importInlineItem" | "saveInlineItemToLocalRules"> {
  const { activeFlowStep, activeTriggerNode, beginLoading, candidates, client, clientRef, endLoading, flowDraft, flowName, flowSteps, importingItemIdsRef, inlineTestingRef, libraryTestRef, pickResult, setImportingItemIds, setInlineSyncError, setInlineTesting, setLibraryTests, setMessage, setTestSubscription, snapshot, syncQueueRef, testSubscription, workspaceMode } = scope;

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
        ? actions.resolveSnapshotNodeById(itemSnapshot, item.nodeId)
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

  return { commitInlineTestingState, startCandidateInlineTest, startFlowInlineTest, syncInlineTestsToGkd, runSyncToGkd, commitLibraryTest, startLibraryTest, finishLibraryTest, endInlineTest, restartInlineTest, endAllActiveInlineTests, clearFinishedInlineTests, deleteInlineTestRecord, markInlineTestResult, importInlineItem, saveInlineItemToLocalRules };
}
