import { type DeviceApiClient } from "../../lib/deviceApi";
import { pickExistingNode, pickNodeAtPoint } from "../../lib/nodePicker";
import { addAiSession, deleteAiSession, filterAiSessionsByMode, type InlineAiSession } from "../../lib/inlineRuleTesting";
import { createAiMultimodalImage, createSnapshotThumbnail } from "../../lib/androidLite/snapshotImage";
import { controlKeyForPick, formatSnapshotAppName, pointFromControlKey, sessionMatchesCurrentAiContext } from "../../lib/androidLite/snapshot";
import { nodeLabel } from "../../types/gkdSnapshot";
import { shortActivity } from "../../lib/androidLite/candidateText";
import type { AiScope } from "./actionScopeTypes";
import type { AndroidLiteActions, AiActions } from "./actionContracts";

// AiSession actions, split from createAiActions.ts. Cross-group calls go through the composed action registry.
export function createAiSessionActions(
  scope: AiScope,
  actions: AndroidLiteActions,
): Pick<AiActions, "createNewAiSession" | "selectAiSession" | "removeAiSession" | "formatCurrentAiSessionTitle" | "formatCurrentAiSessionContext" | "createSessionThumbnailForMode" | "createAiImageForMode" | "loadSnapshotForAiSession" | "createCurrentAiSessionInput"> {
  const { activeAiSession, activeAiSessionId, activeFlowStep, aiLoading, client, currentAiSessionControlKey, currentAiSessionNodeId, currentAiSessionSnapshotId, externalAiSession, externalAiSessionId, flowName, flowSteps, getFlowPrompt, getSingleAiPrompt, inlineTestingRef, pickResult, setActiveAiSessionId, setActiveTab, setAiCandidates, setAiGeneratedMode, setExternalAiCandidates, setExternalAiMode, setExternalAiSessionId, setMessage, setOpeningId, setPickResult, setSelectedAiCandidateId, setSelectedCandidateId, setSelectedSnapshotId, setWorkspaceMode, snapshot, workspaceMode } = scope;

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
    actions.commitInlineTestingState(nextState);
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
    actions.commitInlineTestingState(nextState);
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
      void actions.syncInlineTestsToGkd(nextState, "已删除 AI session 并同步 GKD");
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
        ? actions.resolveSnapshotNodeById(sourceSnapshot, nodeIdOverride)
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
      const exactNode = actions.resolveSnapshotNodeById(nextSnapshot, session.nodeId);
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

  return { createNewAiSession, selectAiSession, removeAiSession, formatCurrentAiSessionTitle, formatCurrentAiSessionContext, createSessionThumbnailForMode, createAiImageForMode, loadSnapshotForAiSession, createCurrentAiSessionInput };
}
