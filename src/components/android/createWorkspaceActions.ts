import type { WorkspaceScope } from "./actionScopeTypes";
import type { AndroidLiteActions, WorkspaceActions } from "./actionContracts";
/**
 * 安卓版主壳，负责首页和工作区的状态编排与组合。
 * 首页：连接手机 → 勾选快照 → 进入工作区
 * 工作区：截图画布 + 底部 5 个标签页（场景/候选/Prompt/步骤/AI）+ 弹出层（测试管理/session 管理/调试报告）
 * 独立面板已拆至 ./android/；主壳仍保留状态与流程编排，后续继续按职责拆分。
 * @see ScreenshotCanvas 放大镜交互
 * @see deviceApi HTTP 通信
 */







import {
  DEFAULT_RULE_SETTINGS,
  DEFAULT_SWIPE_PRESET_ID,
  RULE_SETTINGS_PRESETS,
  } from "../../data/ruleSettings";

import {
  buildCustomScenarioPrompt,
  parseCustomScenario,
  resolveCustomScenarioSettings,
  saveCustomScenarios,
  } from "../../lib/customScenario";

import {
  createAndroidFlowSteps,
  reassignAndroidFlowStepSnapshot,
  resolveAndroidSnapshotOpenMode,
  shouldShowSnapshotOpeningState,
} from "../../lib/androidLiteFlow";








import { copyTextToClipboard } from "../../lib/clipboard";







import {
  debugLog,
  } from "../../lib/debugLog";

import {
  createDeviceApiClient,
  extractDeviceOrigins,
  } from "../../lib/deviceApi";



import {
  buildFlowHelpPrompt,
  } from "../../lib/flowDraft";

import { buildHelpPrompt } from "../../lib/helpPrompt";

import {
  overrideAiCandidateSwipeArg,
  restoreAiCandidateSwipeArg,
  type AiRuleCandidate,
  } from "../../lib/aiModel";

import {
  detectSwipeAnchor,
  pixelsToSwipeArg,
} from "../../lib/swipeExpression";

import {
  buildCoordinateEnv,
  collectAppDraftSwipeHardErrors,
  evaluateSwipeGuardrails,
  resolveSwipeDraftToArg,
} from "../../lib/swipeGuardrails";

import { pickExistingNode, pickNodeAtPoint } from "../../lib/nodePicker";



import { normalizeSnapshot } from "../../lib/snapshotNormalize";

import { screenshotMimeType } from "../../lib/screenshotFormat";

import { buildSnapshotExport, saveExportedFile } from "../../lib/snapshotExport";

import {
  persistSnapshotNames,
  } from "../../lib/snapshotNames";

import { writeMirroredPref } from "../../lib/nativePrefs";





import {
  stringifyRuleDraft,
} from "../../lib/ruleDraft";



import {
  filterAiSessionsByMode,
  } from "../../lib/inlineRuleTesting";

import { composeSwipeFromGkd } from "../../lib/androidLite/swipe";

import {
  applyScenarioToCandidates,
  buildCandidates,
  getCandidatePrimarySwipeArg,
  resolveSwipeArgDirection,
  sameSwipeArg,
} from "../../lib/androidLite/candidates";





import {
  controlKeyForPick,
  sessionMatchesCurrentAiContext,
} from "../../lib/androidLite/snapshot";

import { nodeLabel } from "../../types/gkdSnapshot";

import type {
  DeviceSnapshotSummary,
  NormalizedSnapshotNode,
  NodePoint,
  ParsedGkdSnapshot,
} from "../../types/gkdSnapshot";

import type { FlowRuleStep } from "../../types/flowDraft";

import type {
  AppRuleDraft,
  RuleSettings,
  SelectorCandidate,
  SwipeDraftConfig,
} from "../../types/ruleDraft";



import {
  parseSwipeDraftDuration,
} from "../SwipeTrajectoryBar";



















import { createComposeStep } from "../../lib/ruleComposer";

import { applyComposeDefaults } from "../../lib/composeDefaults";

import { GKD_ACTION_VALUES } from "../../data/composeCapabilities";

import type { ComposeStep } from "../../types/ruleComposer";















































import { CUSTOM_SCENARIO_OPTION_ID } from "../../lib/androidLite/uiConstants";

















import { reconcileActivity } from "../../lib/androidLite/candidateText";



export function createWorkspaceActions(
  scope: WorkspaceScope,
  actions: AndroidLiteActions,
): WorkspaceActions {
  const { BROWSER_PREVIEW, actionMode, activeFlowSnapshotIndex, activeFlowStep, activeFlowStepId, activeRuleDraft, activeSelectedSnapshotIndex, activeSwipeDraft, activeTriggerNode, aiSwipeCandidate, beginLoading, candidates, canvasPickIntent, changeMainView, client, clientRef, connectInputRef, connectionAttemptRef, customScenarioName, customScenarioText, customScenarios, deviceUrl, effectiveRuleSettings, endLoading, exportingSnapshotId, extraFeatureNodeIds, extraFeatureNodes, flowCanvasSnapshots, flowDesc, flowDraft, flowName, flowPreparing, flowPreview, flowSteps, inlineSyncError, inlineTestingRef, lastClickScenarioIdRef, lastSwipeScenarioIdRef, libraryTestRef, localSwipeDraft, pickResult, renameDraft, ruleSettings, scenarioId, scenarioInfo, selectedAiSwipeArg, selectedCandidateId, selectedSnapshotId, selectedSnapshotIds, selectedSnapshotList, setActiveAiSessionId, setActiveFlowStepId, setActiveTab, setAiCandidates, setAiGeneratedMode, setAiSwipeDraftOverride, setCanvasPickIntent, setClient, setComposePanel, setConnectEditorOpen, setConnectError, setCustomScenarioName, setCustomScenarioText, setCustomScenarios, setDeviceUrl, setEditingCandidate, setEditingPreview, setExportingSnapshotId, setExternalAiCandidates, setExternalAiMode, setExternalAiSessionId, setExtraFeatureNodeIds, setFlowDesc, setFlowName, setFlowPreparing, setFlowSteps, setLocalDeleteTarget, setLocalSnapshots, setMessage, setOpeningFlow, setOpeningId, setPickResult, setRenameDraft, setRenamingSnapshotId, setRuleSettings, setScenarioId, setSelectedAiCandidateId, setSelectedCandidateId, setSelectedSnapshotId, setSelectedSnapshotIds, setSnapshot, setSnapshotImportOpen, setSnapshotMemory, setSnapshotNames, setSnapshots, setSwipeErrorFocusTick, setWorkspaceMode, snapshot, snapshotLoadSeqRef, snapshotMemory, snapshotNames, snapshots, stepScenarioInfos, swipeGuardrailRule, workspaceMode } = scope;

async function connect(): Promise<void> {
    const trimmedUrl = deviceUrl.trim();
    if (!trimmedUrl) {
      setConnectError("请填写 GKD HTTP 服务地址，例如 127.0.0.1:8888");
      window.requestAnimationFrame(() => connectInputRef.current?.focus());
      return;
    }
    const origins = extractDeviceOrigins(trimmedUrl);
    if (origins.length === 0) {
      setConnectError("地址格式无效，请输入如 127.0.0.1:8888 或完整 http:// 地址");
      window.requestAnimationFrame(() => connectInputRef.current?.focus());
      return;
    }
    const origin = origins[0];
    setConnectError("");

    const attempt = ++connectionAttemptRef.current;
    beginLoading();
    setMessage(null);
    clientRef.current = null;
    setClient(null);
    try {
      const nextClient = await createDeviceApiClient(origin);
      const nextSnapshots = await nextClient.getSnapshots();
      if (attempt !== connectionAttemptRef.current) return;
      clientRef.current = nextClient;
      setClient(nextClient);
      setSnapshots(nextSnapshots);
      setSelectedSnapshotId(nextSnapshots[0]?.id ? String(nextSnapshots[0].id) : "");
      setSelectedSnapshotIds(new Set());
      setDeviceUrl(nextClient.origin);
      setConnectEditorOpen(false);
      setConnectError("");
      if (!BROWSER_PREVIEW.fixtureUrl) {
        try {
          writeMirroredPref("gkd-rule-builder-device-url", nextClient.origin);
        } catch {
          // 记住设备地址失败不阻断已建立的连接。
        }
      }
      const connectedVersion = nextClient.serverInfo.gkdAppInfo?.versionName;
      actions.showMainTransient(connectedVersion ? `已连接 GKD ${connectedVersion}` : "已连接 GKD");
      debugLog("network", "connect:ok", nextClient.origin, {
        serverInfo: nextClient.serverInfo,
        snapshotCount: nextSnapshots.length,
      });
      if (
        libraryTestRef.current ||
        inlineTestingRef.current.items.some((item) => item.status === "testing") ||
        inlineSyncError !== null
      ) {
        void actions.syncInlineTestsToGkd(inlineTestingRef.current);
      }
    } catch (cause) {
      if (attempt !== connectionAttemptRef.current) return;
      const msg = cause instanceof Error ? cause.message : "连接设备失败";
      debugLog("error", "connect:fail", msg);
      setMessage(msg);
    } finally {
      endLoading();
    }
  }

  async function refreshSnapshots(): Promise<void> {
    if (!client) {
      await connect();
      return;
    }

    beginLoading();
    setMessage(null);
    try {
      const nextSnapshots = await client.getSnapshots();
      setSnapshots(nextSnapshots);
      setSelectedSnapshotId((current) => {
        if (nextSnapshots.some((item) => String(item.id) === current)) return current;
        return nextSnapshots[0]?.id ? String(nextSnapshots[0].id) : "";
      });
      setSelectedSnapshotIds((current) => {
        const availableIds = new Set(nextSnapshots.map((item) => item.id));
        return new Set([...current].filter((id) => availableIds.has(id)));
      });
      actions.showMainTransient(`刷新成功：${nextSnapshots.length} 条快照`);
      debugLog("snapshot", "refresh:ok", `${nextSnapshots.length} snapshots`, {
        snapshotCount: nextSnapshots.length,
        selectedSnapshotId: selectedSnapshotId,
      });
    } catch (cause) {
      const msg = cause instanceof Error ? cause.message : "刷新快照失败";
      debugLog("error", "refresh:fail", msg);
      setMessage(msg);
    } finally {
      endLoading();
    }
  }

  /** 首页导出：保存 Markdown 文档和原格式截图。 */
  async function exportSnapshotFromHome(item: DeviceSnapshotSummary): Promise<void> {
    if (!client || exportingSnapshotId !== null) return;

    setExportingSnapshotId(item.id);
    setMessage(null);
    try {
      const [raw, screenshot] = await Promise.all([
        client.getSnapshot(item.id),
        client.getScreenshot(item.id),
      ]);
      const parsed = normalizeSnapshot(raw, "", `设备快照 ${item.id}`);
      const screenshotType = screenshotMimeType(new Uint8Array(screenshot));
      const files = buildSnapshotExport(
        parsed,
        new Date(),
        snapshotNames[String(item.id)],
        screenshotType,
      );
      await saveExportedFile(
        files.screenshotName,
        new Blob([screenshot], { type: screenshotType }),
      );
      await saveExportedFile(
        files.markdownName,
        new Blob([files.markdownContent], { type: "text/markdown" }),
      );
      actions.showMainTransient(`已导出：${files.markdownName} + 截图`);
      debugLog("snapshot", "export:ok", `id=${item.id}`, {
        id: item.id,
        appId: parsed.appId,
        nodeCount: parsed.nodes.length,
      });
    } catch (cause) {
      const msg = cause instanceof Error ? cause.message : "导出快照失败";
      debugLog("error", "export:fail", msg, { id: item.id });
      setMessage(msg);
    } finally {
      setExportingSnapshotId(null);
    }
  }

  async function loadDeviceSnapshot(
    id: number | string = selectedSnapshotId,
    targetClient = client,
  ): Promise<void> {
    if (!targetClient || !id) return;

    const requestSeq = ++snapshotLoadSeqRef.current;
    const numericId = Number(id);
    if (shouldShowSnapshotOpeningState("flow-canvas")) {
      setOpeningId(numericId);
    }
    setMessage(null);
    try {
      const nextSnapshot = await targetClient.loadSnapshot(numericId);
      if (requestSeq !== snapshotLoadSeqRef.current) {
        URL.revokeObjectURL(nextSnapshot.screenshotUrl);
        return;
      }
      openSnapshot(nextSnapshot);
      setSelectedSnapshotId(String(numericId));
      setMessage(null);
      debugLog("snapshot", "load:ok", `id=${numericId} appId=${nextSnapshot.appId}`, {
        id: numericId,
        appId: nextSnapshot.appId,
        activityId: nextSnapshot.activityId,
        nodeCount: nextSnapshot.nodes.length,
      });
    } catch (cause) {
      if (requestSeq !== snapshotLoadSeqRef.current) return;
      const msg = cause instanceof Error ? cause.message : "加载快照失败";
      debugLog("error", "load:fail", msg, { id });
      setMessage(msg);
    } finally {
      if (requestSeq === snapshotLoadSeqRef.current) setOpeningId(null);
    }
  }

  function deleteLocalSnapshot(target: ParsedGkdSnapshot): void {
    setLocalSnapshots((current) => current.filter((item) => item.id !== target.id));
    setSnapshotMemory((current) => {
      const next = { ...current };
      delete next[String(target.id)];
      return next;
    });
    if (snapshot?.id === target.id) {
      setSnapshot((previous) => {
        if (previous) URL.revokeObjectURL(previous.screenshotUrl);
        return null;
      });
      setPickResult(null);
      setSelectedCandidateId(null);
      changeMainView("home");
    } else {
      URL.revokeObjectURL(target.screenshotUrl);
    }
    setLocalDeleteTarget(null);
    actions.showMainTransient("已删除本地快照");
  }

  function handleImportedSnapshots(snapshots: ParsedGkdSnapshot[]): void {
    setLocalSnapshots((current) => {
      const importedIds = new Set(snapshots.map((next) => next.id));
      current.forEach((item) => {
        if (importedIds.has(item.id) && item.screenshotUrl) {
          URL.revokeObjectURL(item.screenshotUrl);
        }
      });
      return [
        ...snapshots,
        ...current.filter((item) => !importedIds.has(item.id)),
      ];
    });
    setSnapshotImportOpen(false);
    openSnapshot(snapshots[0]);
    actions.showMainTransient(`已导入 ${snapshots.length} 条快照`);
  }

  function openSnapshot(nextSnapshot: ParsedGkdSnapshot): void {
    const previousSnapshot = snapshot;
    if (previousSnapshot) {
      setSnapshotMemory((current) => ({
        ...current,
        [String(previousSnapshot.id)]: {
          point: pickResult?.point ?? null,
          nodeId: pickResult?.pickedNode.id,
          selectedCandidateId,
        },
      }));
    }
    const remembered = snapshotMemory[String(nextSnapshot.id)] ?? null;
    const rememberedNode = remembered?.nodeId === undefined ? undefined
      : nextSnapshot.nodeById.get(remembered.nodeId);
    const rememberedPick = rememberedNode ? pickExistingNode(nextSnapshot, rememberedNode)
      : remembered?.point ? pickNodeAtPoint(nextSnapshot, remembered.point) : null;
    setSnapshot((previous) => {
      if (
        previous &&
        !previous.sourceName.startsWith("本地导入") &&
        !previous.sourceName.startsWith("分享快照")
      ) {
        URL.revokeObjectURL(previous.screenshotUrl);
      }
      return nextSnapshot;
    });
    setPickResult(rememberedPick);
    setSelectedCandidateId(remembered?.selectedCandidateId ?? null);
    // 切到新快照时清掉上一张快照残留的 AI 候选 / 选区，避免旧 AI 提示还停在新画布上。
    clearAiCandidateState();
    actions.clearAllTransientMessages();
    setWorkspaceMode("single");
    changeMainView("workspace");
    setActiveTab("scene");
    setRuleSettings((current) => {
      const nextPreset = RULE_SETTINGS_PRESETS.find((item) => item.id === scenarioId);
      if (nextPreset) {
        const built = nextPreset.build(nextSnapshot);
        return current.swipeDraft
          ? { ...built, swipeDraft: current.swipeDraft }
          : built;
      }
      const customScenario = customScenarios.find((item) => item.id === scenarioId);
      if (customScenario) {
        const built = resolveCustomScenarioSettings(customScenario, nextSnapshot);
        return built.action !== "swipe" && !built.swipeDraft && current.swipeDraft
          ? { ...built, swipeDraft: current.swipeDraft }
          : built;
      }
      return reconcileActivity(current, previousSnapshot, nextSnapshot);
    });
  }

  function handleRemoveExtraFeature(nodeId: number): void {
    setExtraFeatureNodeIds((current) => current.filter((id) => id !== nodeId));
  }

  function handlePointSelected(point: NodePoint, explicitNode?: NormalizedSnapshotNode): void {
    if (!snapshot) return;
    const nextPick = explicitNode ? { ...pickExistingNode(snapshot, explicitNode), point }
      : pickNodeAtPoint(snapshot, point);

    if (canvasPickIntent === "addFeature" && pickResult) {
      if (!nextPick) {
        setMessage("点击位置没有可见节点，请重新拖动放大镜瞄准");
        return;
      }
      if (nextPick.pickedNode.id === pickResult.pickedNode.id) {
        setMessage("这个节点已经是主目标了，请选择页面上另一个特征节点");
        return;
      }
      if (extraFeatureNodeIds.includes(nextPick.pickedNode.id)) {
        setCanvasPickIntent("normal");
        setMessage(`特征「${nodeLabel(nextPick.pickedNode)}」已在列表中`);
        return;
      }
      if (extraFeatureNodeIds.length >= 4) {
        setCanvasPickIntent("normal");
        setMessage("最多添加 4 个补充特征节点");
        return;
      }
      setExtraFeatureNodeIds((current) => [...current, nextPick.pickedNode.id]);
      setCanvasPickIntent("normal");
      setMessage(`已添加联合特征：${nodeLabel(nextPick.pickedNode)}（需同时出现才触发）`);
      return;
    }

    setEditingCandidate(null);
    setEditingPreview(null);
    setAiSwipeDraftOverride(null);
    if (nextPick) {
      setCanvasPickIntent("normal");
      setExtraFeatureNodeIds((current) =>
        current.filter((id) => id !== nextPick.pickedNode.id),
      );
    }
    setPickResult(nextPick);
    if (!nextPick) {
      setSelectedCandidateId(null);
      setSelectedAiCandidateId(null);
      setSnapshotMemory((current) => ({
        ...current,
        [String(snapshot.id)]: {
          point,
          selectedCandidateId: null,
        },
      }));
      setMessage("点击位置没有可见节点");
      debugLog("pick", "tap:miss", `point=(${point.x},${point.y}) snapshot=${snapshot.id}`, {
        point,
        snapshotId: snapshot.id,
      });
      syncActiveFlowStep({
        pickResult: null,
        candidates: [],
        selectedCandidate: null,
      });
      return;
    }
    debugLog("pick", "tap:hit", `node=#${nextPick.pickedNode.id} ${nodeLabel(nextPick.pickedNode)}`, {
      point,
      nodeId: nextPick.pickedNode.id,
      nodeLabel: nodeLabel(nextPick.pickedNode),
      ancestors: nextPick.ancestors.map((n) => ({ id: n.id, label: nodeLabel(n) })),
      clickableAncestor: nextPick.clickableAncestor?.id,
    });
    const keptExtraNodes = extraFeatureNodes.filter(
      (node) => node.id !== nextPick.pickedNode.id,
    );
    const nextCandidates = buildCandidates(
      snapshot,
      effectiveRuleSettings,
      nextPick,
      keptExtraNodes,
    );
    // 保留用户之前手动选的卡：在同一组候选中按 matches 匹配，不过度覆盖用户的意图
    const previousSelected = candidates.find(
      (c) => c.id === selectedCandidateId,
    );
    const previousMatchesKey =
      previousSelected?.rule.matches.join(" && ") ?? null;
    let nextSelectedCandidate = nextCandidates[0] ?? null;
    if (previousMatchesKey) {
      const kept = nextCandidates.find(
        (c) => c.rule.matches.join(" && ") === previousMatchesKey,
      );
      if (kept) nextSelectedCandidate = kept;
    }
    setSelectedCandidateId(nextSelectedCandidate?.id ?? null);
    setSelectedAiCandidateId(null);
    // 滑动模式重新选点时：按屏幕基准保持原轨迹；按节点基准的占比表达式
    // （width/height * ratio）沿用同一草稿即可随新触发节点边界等比重算。
    if (workspaceMode === "single") {
      const nextControlKey = controlKeyForPick(snapshot, nextPick);
      const matchingSession =
        filterAiSessionsByMode(inlineTestingRef.current, "single")
          .filter((item) => item.source !== "external")
          .find((item) =>
            sessionMatchesCurrentAiContext(
              item,
              snapshot.id,
              nextControlKey,
              nextPick.pickedNode.id,
            ),
          ) ?? null;
      setActiveAiSessionId(matchingSession?.id ?? null);
      setAiCandidates(matchingSession?.candidates ?? []);
      setAiGeneratedMode(matchingSession?.mode ?? null);
    }
    setSnapshotMemory((current) => ({
      ...current,
      [String(snapshot.id)]: {
        point,
        nodeId: nextPick.pickedNode.id,
        selectedCandidateId: nextSelectedCandidate?.id ?? null,
      },
    }));
    setActiveTab("candidates");
    debugLog("candidate", "generated", `${nextCandidates.length} candidates`, {
      count: nextCandidates.length,
      top: nextCandidates.slice(0, 3).map((c) => ({
        strategy: c.strategyName,
        score: c.risk.finalScore,
        matches: c.rule.matches.join(" && "),
      })),
    });
    setMessage(null);
    syncActiveFlowStep({
      snapshot,
      pickResult: nextPick,
      candidates: nextCandidates,
      selectedCandidate: nextSelectedCandidate,
    });
  }

  function selectScenario(nextScenarioId: string): void {
    setScenarioId(nextScenarioId);
    if (nextScenarioId === CUSTOM_SCENARIO_OPTION_ID) return;

    const preset = RULE_SETTINGS_PRESETS.find((item) => item.id === nextScenarioId);
    const custom = customScenarios.find((item) => item.id === nextScenarioId);
    let nextSettings =
      preset?.build(snapshot) ??
      (custom ? resolveCustomScenarioSettings(custom, snapshot) : undefined);
    if (!nextSettings) return;
    const previousSettings =
      workspaceMode === "flow" && activeFlowStep
        ? activeFlowStep.ruleSettings
        : ruleSettings;
    if (nextSettings.action !== "swipe" && previousSettings.swipeDraft) {
      nextSettings = { ...nextSettings, swipeDraft: previousSettings.swipeDraft };
    }
    if (nextSettings.action === "swipe") {
      lastSwipeScenarioIdRef.current = nextScenarioId;
    } else {
      lastClickScenarioIdRef.current = nextScenarioId;
    }

    if (workspaceMode === "flow" && activeFlowStep) {
      // flow 模式：场景参数写入当前激活步骤，候选重算后写回 step
      const { nextCandidates, nextSelected } = applyScenarioToCandidates({
        nextSettings,
        snapshot: activeFlowStep.snapshot,
        pickResult: activeFlowStep.pickResult,
        previousCandidates: activeFlowStep.candidates,
        previousSelectedId: activeFlowStep.selectedCandidate?.id ?? null,
        extraFeatureNodes,
      });
      updateFlowStep(activeFlowStep.id, {
        ruleSettings: nextSettings,
        scenarioId: nextScenarioId,
        candidates: nextCandidates,
        selectedCandidate: nextSelected,
      });
      // 如果当前画布就是该步骤的快照，同步本地候选状态
      if (snapshot?.id === activeFlowStep.snapshot.id) {
        setSelectedCandidateId(nextSelected?.id ?? null);
      }
    } else {
      // single 模式：写全局 ruleSettings + 本地候选
      setRuleSettings(nextSettings);
      if (snapshot && pickResult) {
        const { nextSelected } = applyScenarioToCandidates({
          nextSettings,
          snapshot,
          pickResult,
          previousCandidates: candidates,
          previousSelectedId: selectedCandidateId,
          extraFeatureNodes,
        });
        setSelectedCandidateId(nextSelected?.id ?? null);
        // 不调 syncActiveFlowStep（single 模式无需同步到步骤）
      }
    }
  }

  /** flow 模式：在步骤编辑器中切换场景 → 更新该步骤的 ruleSettings 并重算候选。 */
  function handleStepScenarioChange(
    stepId: string,
    nextScenarioId: string,
  ): void {
    const step = flowSteps.find((s) => s.id === stepId);
    if (!step) return;

    const preset = RULE_SETTINGS_PRESETS.find(
      (item) => item.id === nextScenarioId,
    );
    const custom = customScenarios.find(
      (item) => item.id === nextScenarioId,
    );
    let nextSettings =
      preset?.build(step.snapshot) ??
      (custom
        ? resolveCustomScenarioSettings(custom, step.snapshot)
        : undefined);
    if (!nextSettings) return;
    if (nextSettings.action !== "swipe" && step.ruleSettings.swipeDraft) {
      nextSettings = {
        ...nextSettings,
        swipeDraft: step.ruleSettings.swipeDraft,
      };
    }
    if (nextSettings.action === "swipe") {
      lastSwipeScenarioIdRef.current = nextScenarioId;
    } else {
      lastClickScenarioIdRef.current = nextScenarioId;
    }

    const { nextCandidates, nextSelected } = applyScenarioToCandidates({
      nextSettings,
      snapshot: step.snapshot,
      pickResult: step.pickResult,
      previousCandidates: step.candidates,
      previousSelectedId: step.selectedCandidate?.id ?? null,
    });
    updateFlowStep(stepId, {
      ruleSettings: nextSettings,
      scenarioId: nextScenarioId,
      candidates: nextCandidates,
      selectedCandidate: nextSelected,
    });
    // 如果当前画布就是该步骤的快照，同步本地候选状态
    if (snapshot?.id === step.snapshot.id) {
      setSelectedCandidateId(nextSelected?.id ?? null);
    }
  }

  function applyLocalSwipeDraft(nextDraft: SwipeDraftConfig): void {
    if (!snapshot) return;
    const nextSettings: RuleSettings = {
      ...effectiveRuleSettings,
      swipeDraft: nextDraft,
    };
    if (workspaceMode === "flow" && activeFlowStep) {
      const { nextCandidates, nextSelected } = applyScenarioToCandidates({
        nextSettings,
        snapshot: activeFlowStep.snapshot,
        pickResult: activeFlowStep.pickResult,
        previousCandidates: activeFlowStep.candidates,
        previousSelectedId: activeFlowStep.selectedCandidate?.id ?? null,
        extraFeatureNodes,
      });
      updateFlowStep(activeFlowStep.id, {
        ruleSettings: nextSettings,
        candidates: nextCandidates,
        selectedCandidate: nextSelected,
      });
      if (snapshot.id === activeFlowStep.snapshot.id) {
        setSelectedCandidateId(nextSelected?.id ?? null);
      }
      return;
    }
    setRuleSettings(nextSettings);
  }

  function applyAiCandidateUpdate(
    candidateId: string,
    updater: (candidate: AiRuleCandidate) => AiRuleCandidate,
  ): void {
    setAiCandidates((current) =>
      current.some((candidate) => candidate.id === candidateId)
        ? current.map((candidate) =>
            candidate.id === candidateId ? updater(candidate) : candidate,
          )
        : current,
    );
    setExternalAiCandidates((current) =>
      current.some((candidate) => candidate.id === candidateId)
        ? current.map((candidate) =>
            candidate.id === candidateId ? updater(candidate) : candidate,
          )
        : current,
    );
    const state = inlineTestingRef.current;
    if (
      !state.aiSessions.some((session) =>
        session.candidates.some((candidate) => candidate.id === candidateId),
      )
    ) {
      return;
    }
    actions.commitInlineTestingState({
      ...state,
      aiSessions: state.aiSessions.map((session) =>
        session.candidates.some((candidate) => candidate.id === candidateId)
          ? {
              ...session,
              candidates: session.candidates.map((candidate) =>
                candidate.id === candidateId ? updater(candidate) : candidate,
              ),
            }
          : session,
      ),
    });
  }

  function handleSwipeDraftChange(nextDraft: SwipeDraftConfig): void {
    if (aiSwipeCandidate) {
      setAiSwipeDraftOverride({
        candidateId: aiSwipeCandidate.id,
        draft: nextDraft,
      });
      const resolved = resolveSwipeDraftToArg(nextDraft);
      if (!resolved.ok) return;
      const previousArg = getCandidatePrimarySwipeArg(aiSwipeCandidate);
      if (
        previousArg &&
        sameSwipeArg(previousArg, resolved.swipeArg)
      ) {
        return;
      }
      const nextArg = resolved.swipeArg;
      applyAiCandidateUpdate(aiSwipeCandidate.id, (candidate) =>
        overrideAiCandidateSwipeArg(candidate, nextArg),
      );
      return;
    }
    applyLocalSwipeDraft(nextDraft);
  }

  function handleSwipePixelsChange(points: {
    startX: number;
    startY: number;
    endX: number;
    endY: number;
  }): void {
    if (!snapshot) return;
    const env = buildCoordinateEnv(snapshot, activeTriggerNode);
    if (aiSwipeCandidate && selectedAiSwipeArg) {
      const anchor: "screen" | "node" =
        detectSwipeAnchor(selectedAiSwipeArg) === "node" ? "node" : "screen";
      const nextArg = pixelsToSwipeArg(
        points,
        anchor,
        env,
        selectedAiSwipeArg.duration,
      );
      if (
        sameSwipeArg(nextArg, selectedAiSwipeArg)
      ) {
        return;
      }
      setAiSwipeDraftOverride(null);
      applyAiCandidateUpdate(aiSwipeCandidate.id, (candidate) =>
        overrideAiCandidateSwipeArg(candidate, nextArg),
      );
      return;
    }
    const draft = localSwipeDraft;
    const anchor: "screen" | "node" =
      draft.anchor === "node" ? "node" : "screen";
    const duration =
      parseSwipeDraftDuration(draft) ?? (anchor === "screen" ? 280 : 200);
    const nextArg = pixelsToSwipeArg(points, anchor, env, duration);
    applyLocalSwipeDraft({
      anchor,
      direction: resolveSwipeArgDirection(nextArg, snapshot, activeTriggerNode),
      start: nextArg.start,
      end: nextArg.end ?? {},
      duration: nextArg.duration,
    });
  }

  function handleRestoreAiSwipe(candidateId: string): void {
    setAiSwipeDraftOverride(null);
    applyAiCandidateUpdate(candidateId, (candidate) =>
      restoreAiCandidateSwipeArg(candidate),
    );
  }

  function switchActionMode(nextMode: "click" | "swipe"): void {
    if (nextMode === actionMode) return;
    const targetSnapshot =
      workspaceMode === "flow"
        ? activeFlowStep?.snapshot ?? snapshot
        : snapshot;
    const currentScenarioId =
      workspaceMode === "flow" && activeFlowStep
        ? activeFlowStep.scenarioId
        : scenarioId;
    if (actionMode === "swipe") {
      lastSwipeScenarioIdRef.current = currentScenarioId;
    } else {
      lastClickScenarioIdRef.current = currentScenarioId;
    }

    let nextScenarioId: string;
    let nextSettings: RuleSettings;
    if (nextMode === "swipe") {
      const savedSwipeId = lastSwipeScenarioIdRef.current;
      const savedCustom = savedSwipeId
        ? customScenarios.find(
            (item) =>
              item.id === savedSwipeId && item.settings.action === "swipe",
          )
        : undefined;
      const preset =
        (savedSwipeId
          ? RULE_SETTINGS_PRESETS.find(
              (item) => item.id === savedSwipeId && item.mode === "swipe",
            )
          : undefined) ??
        RULE_SETTINGS_PRESETS.find(
          (item) => item.id === DEFAULT_SWIPE_PRESET_ID && item.mode === "swipe",
        );
      if (!savedCustom && !preset) return;
      nextScenarioId = savedCustom ? savedCustom.id : preset!.id;
      nextSettings = savedCustom
        ? resolveCustomScenarioSettings(savedCustom, targetSnapshot)
        : preset!.build(targetSnapshot);
      if (!targetSnapshot?.activityId && effectiveRuleSettings.activityIds) {
        nextSettings = {
          ...nextSettings,
          activityIds: effectiveRuleSettings.activityIds,
        };
      }
      if (effectiveRuleSettings.swipeDraft) {
        nextSettings = {
          ...nextSettings,
          swipeDraft: effectiveRuleSettings.swipeDraft,
        };
      }
      lastSwipeScenarioIdRef.current = nextScenarioId;
    } else {
      const savedClickId = lastClickScenarioIdRef.current || "splash";
      const savedCustom = customScenarios.find(
        (item) =>
          item.id === savedClickId && item.settings.action !== "swipe",
      );
      const preset =
        RULE_SETTINGS_PRESETS.find(
          (item) =>
            item.id === savedClickId && (item.mode ?? "click") === "click",
        ) ?? RULE_SETTINGS_PRESETS.find((item) => item.id === "splash");
      nextScenarioId = savedCustom ? savedCustom.id : preset?.id ?? "splash";
      nextSettings = savedCustom
        ? resolveCustomScenarioSettings(savedCustom, targetSnapshot)
        : preset
          ? preset.build(targetSnapshot)
          : { ...DEFAULT_RULE_SETTINGS };
      if (effectiveRuleSettings.swipeDraft) {
        nextSettings = {
          ...nextSettings,
          swipeDraft: effectiveRuleSettings.swipeDraft,
        };
      }
      lastClickScenarioIdRef.current = nextScenarioId;
    }
    setAiSwipeDraftOverride(null);
    setCanvasPickIntent("normal");

    if (workspaceMode === "flow" && activeFlowStep) {
      const { nextCandidates, nextSelected } = applyScenarioToCandidates({
        nextSettings,
        snapshot: activeFlowStep.snapshot,
        pickResult: activeFlowStep.pickResult,
        previousCandidates: activeFlowStep.candidates,
        previousSelectedId: activeFlowStep.selectedCandidate?.id ?? null,
        extraFeatureNodes,
      });
      updateFlowStep(activeFlowStep.id, {
        ruleSettings: nextSettings,
        scenarioId: nextScenarioId,
        candidates: nextCandidates,
        selectedCandidate: nextSelected,
      });
      if (snapshot?.id === activeFlowStep.snapshot.id) {
        setSelectedCandidateId(nextSelected?.id ?? null);
      }
      return;
    }
    setScenarioId(nextScenarioId);
    setRuleSettings(nextSettings);
    if (snapshot && pickResult) {
      const { nextSelected } = applyScenarioToCandidates({
        nextSettings,
        snapshot,
        pickResult,
        previousCandidates: candidates,
        previousSelectedId: selectedCandidateId,
        extraFeatureNodes,
      });
      setSelectedCandidateId(nextSelected?.id ?? null);
    }
  }

  async function copyScenePrompt(): Promise<void> {
    await copyTextToClipboard(buildCustomScenarioPrompt(snapshot));
    actions.markCopied("scene");
  }

  async function copyCurrentSwipeRule(): Promise<void> {
    if (!activeRuleDraft) {
      actions.showMainTransient("当前没有可复制的规则");
      return;
    }
    await copyTextToClipboard(stringifyRuleDraft(activeRuleDraft));
    actions.showMainTransient("已复制规则 JSON5");
  }

  async function copyRulePrompt(): Promise<void> {
    const prompt = buildHelpPrompt({
      snapshot,
      pickResult,
      ruleSettings,
      scenario: scenarioInfo,
      audience: "external",
      extraFeatureNodes,
    });
    await copyTextToClipboard(prompt);
    actions.markCopied("rule");
  }

  function triggerSwipeFormErrorFocus(): void {
    setSwipeErrorFocusTick((current) => current + 1);
  }

  function validateCurrentSwipeDraftBeforeAction(
    reportError: (msg: string) => void = setMessage,
  ): boolean {
    if (actionMode !== "swipe") return true;
    const resolved = resolveSwipeDraftToArg(activeSwipeDraft);
    if (!resolved.ok) {
      const firstError =
        Object.values(resolved.errors)[0] ?? "滑动轨迹草稿不完整，请先修正高级设置";
      triggerSwipeFormErrorFocus();
      reportError(`无法继续：${firstError}`);
      return false;
    }
    if (snapshot) {
      const report = evaluateSwipeGuardrails({
        swipeArg: resolved.swipeArg,
        snapshot,
        triggerNode: activeTriggerNode,
        rule: swipeGuardrailRule,
      });
      if (report.hardErrors.length > 0) {
        triggerSwipeFormErrorFocus();
        reportError(`无法继续：${report.hardErrors[0]}`);
        return false;
      }
    }
    return true;
  }

  function validateSwipeDraftForApp(
    app: AppRuleDraft,
    targetSnapshot: ParsedGkdSnapshot | null = snapshot,
    targetNode: NormalizedSnapshotNode | null = activeTriggerNode,
    reportError: (msg: string) => void = setMessage,
  ): boolean {
    const hardErrors = collectAppDraftSwipeHardErrors(
      app,
      targetSnapshot,
      targetNode,
    );
    if (hardErrors.length === 0) return true;
    if (actionMode === "swipe") {
      triggerSwipeFormErrorFocus();
    }
    reportError(`无法继续：${hardErrors[0]}`);
    return false;
  }

  function validateFlowSwipeStepsBeforeAction(
    reportError: (msg: string) => void = setMessage,
  ): boolean {
    for (let i = 0; i < flowSteps.length; i += 1) {
      const step = flowSteps[i];
      if (step.ruleSettings.action !== "swipe") continue;
      const stepDraft = step.ruleSettings.swipeDraft;
      if (!stepDraft) {
        reportError(`无法继续：第 ${i + 1} 步滑动规则缺少轨迹配置`);
        return false;
      }
      const resolved = resolveSwipeDraftToArg(stepDraft);
      if (!resolved.ok) {
        const firstError =
          Object.values(resolved.errors)[0] ?? "滑动轨迹草稿不完整";
        if (step.id === activeFlowStep?.id) {
          triggerSwipeFormErrorFocus();
        }
        reportError(`无法继续：第 ${i + 1} 步${firstError}`);
        return false;
      }
      const stepReport = evaluateSwipeGuardrails({
        swipeArg: resolved.swipeArg,
        snapshot: step.snapshot,
        triggerNode: step.pickResult?.pickedNode ?? null,
      });
      if (stepReport.hardErrors.length > 0) {
        if (step.id === activeFlowStep?.id) {
          triggerSwipeFormErrorFocus();
        }
        reportError(`无法继续：第 ${i + 1} 步${stepReport.hardErrors[0]}`);
        return false;
      }
    }
    return true;
  }

  async function copyFlowDraft(): Promise<void> {
    if (!flowPreview || !flowDraft) return;
    if (!validateFlowSwipeStepsBeforeAction(setMessage)) return;
    if (!validateSwipeDraftForApp(flowDraft, activeFlowStep?.snapshot ?? snapshot, activeFlowStep?.pickResult?.pickedNode ?? null, setMessage)) {
      return;
    }
    await copyTextToClipboard(flowPreview);
    actions.markCopied("flowDraft");
  }

  async function copyFlowPrompt(): Promise<void> {
    if (flowSteps.length === 0) return;
    const prompt = buildFlowHelpPrompt({
      flowName,
      flowDesc,
      steps: flowSteps,
      stepScenarios: stepScenarioInfos,
      audience: "external",
    });
    await copyTextToClipboard(prompt);
    actions.markCopied("flowPrompt");
  }

  async function openSelectedSnapshots(): Promise<void> {
    if (!client) return;

    const openMode = resolveAndroidSnapshotOpenMode(selectedSnapshotIds);
    if (openMode.mode === "none") return;
    if (openMode.mode === "flow" && openMode.ids.length >= 2) {
      setOpeningFlow(true);
      try {
        await switchToFlowMode();
      } finally {
        setOpeningFlow(false);
      }
      return;
    }
    await loadDeviceSnapshot(openMode.ids[0], client);
  }

  function importCustomScenario(): void {
    try {
      const scenario = parseCustomScenario(
        customScenarioText,
        snapshot,
        customScenarioName.trim(),
      );
      const shouldTrimScenarios = customScenarios.length >= 20;
      const nextScenarios = [scenario, ...customScenarios].slice(0, 20);
      if (shouldTrimScenarios) {
        actions.showMainTransient("自定义场景最多保留 20 条，已移除最早的一条");
      }
      setCustomScenarios(nextScenarios);
      saveCustomScenarios(nextScenarios);
      setScenarioId(scenario.id);
      setRuleSettings(resolveCustomScenarioSettings(scenario, snapshot));
      setCustomScenarioName("");
      setCustomScenarioText("");
      actions.showMainTransient(`已导入场景：${scenario.name}`);
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : "导入自定义场景失败");
    }
  }

  function deleteCustomScenario(scenarioId: string): void {
    const scenario = customScenarios.find((item) => item.id === scenarioId);
    if (!scenario || !window.confirm(
      `确定删除自定义场景「${scenario.name}」吗？\n仅删除场景模板，当前规则和流程步骤已应用的参数会保留。`,
    )) return;

    try {
      const nextScenarios = customScenarios.filter((item) => item.id !== scenarioId);
      // 持久化成功后再更新界面，写入失败时仍可重试。
      saveCustomScenarios(nextScenarios);
      setCustomScenarios(nextScenarios);
      actions.showMainTransient(`已删除场景：${scenario.name}，已应用的规则参数已保留`);
    } catch {
      actions.showMainTransient("删除场景失败，请检查设备存储空间后重试。");
    }
  }

  function addCurrentSnapshotToFlow(): void {
    if (!snapshot) {
      setMessage("请先打开一个快照");
      return;
    }

    // 新建步骤默认继承最后一步的场景（同屏多动作时省事）
    const lastStep = flowSteps.length > 0 ? flowSteps[flowSteps.length - 1] : null;
    const inheritedRuleSettings = lastStep?.ruleSettings ?? ruleSettings;
    const inheritedScenarioId = lastStep?.scenarioId ?? scenarioId;

    const nextStep: FlowRuleStep = {
      id: `android-flow-${snapshot.id}-${Date.now()}`,
      title: "",
      note: "",
      delayNote: "",
      ruleSettings: inheritedRuleSettings,
      scenarioId: inheritedScenarioId,
      snapshot,
      pickResult: null,
      candidates: [],
      selectedCandidate: null,
    };

    setFlowSteps((current) => [...current, nextStep]);
    setActiveFlowStepId(nextStep.id);
    setPickResult(null);
    setSelectedCandidateId(null);
    setWorkspaceMode("flow");
    setActiveTab("scene");
    actions.showMainTransient("已添加新步骤，请在当前快照上选择目标控件");
  }

  function selectFlowStep(stepId: string): void {
    const step = flowSteps.find((item) => item.id === stepId);
    if (!step) return;

    setActiveFlowStepId(step.id);
    setSnapshot(step.snapshot);
    setSelectedSnapshotId(String(step.snapshot.id));
    setPickResult(step.pickResult);
    setSelectedCandidateId(step.selectedCandidate?.id ?? null);
    clearAiCandidateState();
    setMessage(null);
  }

  async function selectAdjacentFlowSnapshot(direction: -1 | 1): Promise<void> {
    if (!client || flowCanvasSnapshots.length <= 1) return;
    const currentIndex = activeFlowSnapshotIndex >= 0 ? activeFlowSnapshotIndex : 0;
    const next = flowCanvasSnapshots[currentIndex + direction];
    if (!next) return;
    await loadFlowCanvasSnapshot(next.id, client);
  }

  async function selectAdjacentSingleSnapshot(direction: -1 | 1): Promise<void> {
    if (!client || selectedSnapshotList.length <= 1) return;
    const currentIndex = activeSelectedSnapshotIndex >= 0 ? activeSelectedSnapshotIndex : 0;
    const next = selectedSnapshotList[currentIndex + direction];
    if (!next) return;
    await loadDeviceSnapshot(next.id, client);
  }

  function clearAiCandidateState(): void {
    setSelectedAiCandidateId(null);
    setAiCandidates([]);
    setAiGeneratedMode(null);
    setActiveAiSessionId(null);
    setExternalAiCandidates([]);
    setExternalAiMode(null);
    setExternalAiSessionId(null);
    setAiSwipeDraftOverride(null);
  }

  async function loadFlowCanvasSnapshot(
    id: number | string,
    targetClient = client,
  ): Promise<void> {
    if (!targetClient || !id) return;

    const numericId = Number(id);
    if (shouldShowSnapshotOpeningState("flow-canvas")) {
      setOpeningId(numericId);
    }
    setMessage(null);
    try {
      const nextSnapshot =
        snapshot?.id === numericId ? snapshot : await targetClient.loadSnapshot(numericId);
      const activeStep =
        flowSteps.find((step) => step.id === activeFlowStepId) ?? null;
      const stepIsOnNextSnapshot = activeStep?.snapshot.id === nextSnapshot.id;
      setSnapshot(nextSnapshot);
      if (activeStep && !stepIsOnNextSnapshot) {
        // 当前步骤绑定的是另一张快照 → 直接改绑，清空旧选点和候选
        setFlowSteps((current) =>
          current.map((step) =>
            step.id === activeStep.id
              ? reassignAndroidFlowStepSnapshot(step, nextSnapshot)
              : step,
          ),
        );
        setPickResult(null);
        setSelectedCandidateId(null);
        clearAiCandidateState();
        actions.showMainTransient(`已切到快照 #${nextSnapshot.id}，请选择目标控件`);
      } else if (stepIsOnNextSnapshot) {
        // 当前步骤本来就绑定这张快照 → 恢复步骤上的选点
        setPickResult(activeStep?.pickResult ?? null);
        setSelectedCandidateId(
          activeStep?.selectedCandidate?.id ?? null,
        );
      } else {
        // 没有激活步骤 → 清空
        setPickResult(null);
        setSelectedCandidateId(null);
      }
      setSelectedSnapshotId(String(numericId));
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : "切换快照失败");
    } finally {
      if (shouldShowSnapshotOpeningState("flow-canvas")) {
        setOpeningId(null);
      }
    }
  }

  async function switchToFlowMode(): Promise<void> {
    if (!client || flowPreparing) return;
    const ids =
      selectedSnapshotIds.size > 0
        ? snapshots.filter((item) => selectedSnapshotIds.has(item.id)).map((item) => item.id)
        : snapshot
          ? [snapshot.id]
          : [];
    const flowStepIds = flowSteps.map((step) => step.snapshot.id);
    const canReuseFlow =
      flowSteps.length > 0 &&
      ids.length === flowStepIds.length &&
      ids.every((id, index) => id === flowStepIds[index]);

    if (canReuseFlow) {
      setWorkspaceMode("flow");
      changeMainView("workspace");
      setActiveTab("scene");
      return;
    }

    setFlowPreparing(true);
    setMessage(null);
    try {
      const loadedSnapshots: ParsedGkdSnapshot[] = [];
      for (const id of ids) {
        if (snapshot?.id === id) {
          loadedSnapshots.push(snapshot);
        } else {
          loadedSnapshots.push(await client.loadSnapshot(id));
        }
      }
      const steps = createAndroidFlowSteps(loadedSnapshots);
      const firstStep = steps[0] ?? null;
      if (!firstStep) {
        setMessage("请先打开快照");
        return;
      }
      setFlowSteps(steps);
      setActiveFlowStepId(firstStep.id);
      setFlowName(
        firstStep.snapshot.appInfo?.name
          ? `${firstStep.snapshot.appInfo.name}多步骤规则`
          : "多步骤规则",
      );
      setFlowDesc("");
      setSnapshot(firstStep.snapshot);
      setPickResult(firstStep.pickResult);
      setSelectedCandidateId(firstStep.selectedCandidate?.id ?? null);
      setSelectedSnapshotId(String(firstStep.snapshot.id));
      setWorkspaceMode("flow");
      changeMainView("workspace");
      setActiveTab("scene");
      setMessage(null);
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : "创建流程失败");
    } finally {
      setFlowPreparing(false);
    }
  }

  function updateFlowStep(
    stepId: string,
    patch: Partial<FlowRuleStep>,
  ): void {
    setFlowSteps((current) =>
      current.map((step) =>
        step.id === stepId
          ? {
              ...step,
              ...patch,
            }
          : step,
      ),
    );
  }

  function removeFlowStep(stepId: string): void {
    setFlowSteps((current) => current.filter((step) => step.id !== stepId));
    if (activeFlowStepId === stepId) {
      const nextStep = flowSteps.find((step) => step.id !== stepId) ?? null;
      if (nextStep) {
        selectFlowStep(nextStep.id);
      } else {
        setActiveFlowStepId(null);
      }
    }
  }

  function reorderFlowStep(sourceStepId: string, targetStepId: string): void {
    if (sourceStepId === targetStepId) return;

    setFlowSteps((current) => {
      const sourceIndex = current.findIndex((step) => step.id === sourceStepId);
      const targetIndex = current.findIndex((step) => step.id === targetStepId);
      if (sourceIndex < 0 || targetIndex < 0) return current;

      const next = [...current];
      const [sourceStep] = next.splice(sourceIndex, 1);
      if (!sourceStep) return current;
      next.splice(targetIndex, 0, sourceStep);
      return next;
    });
  }

  function syncActiveFlowStep(patch: Partial<FlowRuleStep>): void {
    if (workspaceMode !== "flow" || !activeFlowStepId) return;
    updateFlowStep(activeFlowStepId, patch);
  }

  function startRenameSnapshot(item: DeviceSnapshotSummary): void {
    setRenamingSnapshotId(item.id);
    setRenameDraft(snapshotNames[String(item.id)] ?? "");
  }

  function commitRenameSnapshot(id: number): void {
    const nextName = renameDraft.trim();
    const next = { ...snapshotNames };
    if (nextName) {
      next[String(id)] = nextName;
    } else {
      delete next[String(id)];
    }
    setSnapshotNames(next);
    persistSnapshotNames(next);
    setRenamingSnapshotId(null);
    setRenameDraft("");
    actions.showMainTransient(nextName ? `已命名为「${nextName}」` : "已恢复默认名称");
  }

  function cancelRenameSnapshot(): void {
    setRenamingSnapshotId(null);
    setRenameDraft("");
  }

  function toggleSnapshotSelection(id: number): void {
    setSelectedSnapshotIds((current) => {
      const next = new Set(current);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }


  function openComposePanel(candidate: SelectorCandidate): void {
    if (!snapshot) return;
    const targetNode =
      candidate.validation.clickNodes[0] ?? pickResult?.pickedNode ?? null;
    if (!targetNode) {
      actions.showMainTransient("无法确定该候选的点击节点，请先在截图上选点。");
      return;
    }
    const created = createComposeStep(snapshot, targetNode.id, "step-1");
    if (!created) {
      actions.showMainTransient("该节点缺少可用属性，无法组装规则。");
      return;
    }
    const step = created;
    const rule = candidate.rule;
    step.matchesOverride = rule.matches;
    step.ruleName = candidate.title;
    if (rule.action && GKD_ACTION_VALUES.has(rule.action)) {
      step.action = rule.action as ComposeStep["action"];
    } else {
      step.action = created.action;
    }
    step.actionDelay = rule.actionDelay ?? null;
    step.actionCd = rule.actionCd ?? null;
    step.actionMaximum = rule.actionMaximum ?? null;
    step.matchTime = rule.matchTime ?? null;
    step.resetMatch = rule.resetMatch ?? "";
    step.matchRoot = rule.matchRoot ?? null;
    step.fastQuery = rule.fastQuery ?? null;
    step.activityIds = Array.isArray(rule.activityIds)
      ? rule.activityIds
      : rule.activityIds
        ? [rule.activityIds]
        : [];
    if (step.activityIds.length === 0 && snapshot.activityId) {
      step.activityIds = [snapshot.activityId];
    }
    if (rule.position) step.position = rule.position;
    if (rule.action === "swipe" && rule.swipeArg) {
      step.swipeArg = composeSwipeFromGkd(rule.swipeArg, snapshot);
      step.swipeArgOverride = rule.swipeArg;
    }
    // 候选字段设置完成后再套用“上次选择”，否则记住的动作/延迟会被候选默认值覆盖。
    Object.assign(step, applyComposeDefaults(step));
    setComposePanel({ steps: [step], note: "来自候选：" + candidate.title });
  }

  function handleCandidateSelect(candidate: SelectorCandidate): void {
    setEditingCandidate(null);
    setEditingPreview(null);
    setSelectedCandidateId(candidate.id);
    setSelectedAiCandidateId(null);
    setAiSwipeDraftOverride(null);
    if (snapshot) {
      setSnapshotMemory((current) => ({
        ...current,
        [String(snapshot.id)]: {
          point: pickResult?.point ?? current[String(snapshot.id)]?.point ?? null,
          nodeId: pickResult?.pickedNode.id ?? current[String(snapshot.id)]?.nodeId,
          selectedCandidateId: candidate.id,
        },
      }));
    }
    syncActiveFlowStep({
      candidates,
      selectedCandidate: candidate,
    });
  }

  /** 把当前截图滚到可见位置；候选抽屉收矮时贴顶显示，避免被底部抽屉挡住。 */
  function revealSelectedSnapshotCanvas(collapsedDrawer = false): void {
    const reveal = () => {
      const stage = document.querySelector<HTMLElement>(".screenshot-stage");
      stage?.scrollIntoView({
        behavior: "smooth",
        block: collapsedDrawer ? "start" : "center",
      });
    };
    // 抽屉卸载与工作区重排完成后再定位；WebView 下双 rAF + 延时兜底。
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(reveal);
    });
    window.setTimeout(reveal, 80);
  }

  function handleAiCandidateSelect(candidateId: string): void {
    setEditingCandidate(null);
    setEditingPreview(null);
    setSelectedAiCandidateId(candidateId);
    setSelectedCandidateId(null);
    setAiSwipeDraftOverride(null);
  }
  return { connect, refreshSnapshots, exportSnapshotFromHome, loadDeviceSnapshot, deleteLocalSnapshot, handleImportedSnapshots, openSnapshot, handleRemoveExtraFeature, handlePointSelected, selectScenario, handleStepScenarioChange, applyLocalSwipeDraft, applyAiCandidateUpdate, handleSwipeDraftChange, handleSwipePixelsChange, handleRestoreAiSwipe, switchActionMode, copyScenePrompt, copyCurrentSwipeRule, copyRulePrompt, triggerSwipeFormErrorFocus, validateCurrentSwipeDraftBeforeAction, validateSwipeDraftForApp, validateFlowSwipeStepsBeforeAction, copyFlowDraft, copyFlowPrompt, openSelectedSnapshots, importCustomScenario, deleteCustomScenario, addCurrentSnapshotToFlow, selectFlowStep, selectAdjacentFlowSnapshot, selectAdjacentSingleSnapshot, clearAiCandidateState, loadFlowCanvasSnapshot, switchToFlowMode, updateFlowStep, removeFlowStep, reorderFlowStep, syncActiveFlowStep, startRenameSnapshot, commitRenameSnapshot, cancelRenameSnapshot, toggleSnapshotSelection, openComposePanel, handleCandidateSelect, revealSelectedSnapshotCanvas, handleAiCandidateSelect };
}
