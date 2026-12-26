/** Derived state extracted from useAndroidLiteController; behavior preserved. */
import { useMemo, useRef } from "react";
import { resolveAndroidFlowCanvasSnapshots } from "../lib/androidLiteFlow";
import { buildFlowHelpPrompt, createFlowAppRuleDraft, stringifyFlowRuleDraft } from "../lib/flowDraft";
import { buildHelpPrompt } from "../lib/helpPrompt";
import { getActiveAiProfile } from "../lib/aiModel";
import { buildPresetSwipeDraft, evaluateGkdSwipeArg } from "../lib/swipeExpression";
import { buildCoordinateEnv, resolveSwipeDraftToArg } from "../lib/swipeGuardrails";
import { generateRegionSelectorCandidates } from "../lib/regionCandidates";
import { snapshotOptionLabel } from "../lib/snapshotNames";
import { validateAiCandidateAgainstSnapshot } from "../lib/selectorMatcher";
import { createAppRuleDraft, selectFallbackCandidates } from "../lib/ruleDraft";
import { filterAiSessionsByMode } from "../lib/inlineRuleTesting";
import { getCandidatePrimarySwipeArg } from "../lib/androidLite/candidates";
import { controlKeyForPick, resolveSnapshotNodeById, sessionMatchesCurrentAiContext } from "../lib/androidLite/snapshot";
import { nodeLabel } from "../types/gkdSnapshot";
import type { NormalizedSnapshotNode, ParsedGkdSnapshot } from "../types/gkdSnapshot";
import type { GkdSwipeArg, PromptScenarioInfo, SelectorValidation, SwipeDraftConfig } from "../types/ruleDraft";
import { draftFromSwipeArg } from "./SwipeTrajectoryBar";
import { rulePrimarySelectorsForCheck } from "./AndroidAiShared";
import { CUSTOM_SCENARIO_OPTION_ID } from "../lib/androidLite/uiConstants";
import { resolvePromptScenarioInfo } from "../lib/promptScenarioInfo";
import type { useAndroidShellState } from "./android/useAndroidShellState";
import type { useAndroidConnectionState } from "./android/useAndroidConnectionState";
import type { useAndroidAiState } from "./android/useAndroidAiState";
import type { useAndroidWorkspaceState } from "./android/useAndroidWorkspaceState";

type AndroidLiteBaseScope = ReturnType<typeof useAndroidShellState> & ReturnType<typeof useAndroidConnectionState> & ReturnType<typeof useAndroidAiState> & ReturnType<typeof useAndroidWorkspaceState>;
export type AndroidLiteDerivedScope = AndroidLiteBaseScope & {
  pushedWorkspaceHistoryRef: { current: boolean };
  aiMessageTimerRef: { current: number | null };
  mainMessageTimerRef: { current: number | null };
  externalAiMessageTimerRef: { current: number | null };
  prolongedMainRef: { current: boolean };
};

export function useAndroidLiteDerivedState(scope: AndroidLiteDerivedScope) {
  const { snapshots, selectedSnapshotIds, snapshot, snapshotNames, inlineTesting, aiProfileStore, aiCandidates, activeAiSessionId, aiPendingCount, externalAiCandidates, externalAiSessionId, pickResult, ruleSettings, scenarioId, aiSwipeDraftOverride, extraFeatureNodeIds, customScenarios, selectedCandidateId, candidateEdits, editingCandidate, editingPreview, selectedAiCandidateId, workspaceMode, flowName, flowDesc, flowSteps, activeFlowStepId } = scope;
  const activeFlowStep =
    flowSteps.find((step) => step.id === activeFlowStepId) ?? null;
  const effectiveRuleSettings =
    workspaceMode === "flow"
      ? activeFlowStep?.ruleSettings ?? ruleSettings
      : ruleSettings;

  const extraFeatureNodes = useMemo(() => {
    if (!snapshot || extraFeatureNodeIds.length === 0) return [];
    const primaryId = pickResult?.pickedNode.id ?? null;
    const nodes: NormalizedSnapshotNode[] = [];
    for (let i = 0; i < extraFeatureNodeIds.length; i += 1) {
      const id = extraFeatureNodeIds[i];
      if (id === primaryId) continue;
      const found = snapshot.nodeById.get(id);
      if (found) nodes.push(found);
    }
    return nodes;
  }, [snapshot, extraFeatureNodeIds, pickResult?.pickedNode.id]);

  const extraFeatureChipItems = useMemo(
    () => extraFeatureNodes.map((node) => ({ id: node.id, label: nodeLabel(node) })),
    [extraFeatureNodes],
  );

  const generatedCandidates = useMemo(() => {
    if (!snapshot || !pickResult) return [];
    return generateRegionSelectorCandidates({
      snapshot,
      ruleSettings: effectiveRuleSettings,
      pickResult,
      extraFeatureNodes,
    });
  }, [snapshot, pickResult, effectiveRuleSettings, extraFeatureNodes]);
  const candidateContext = `${snapshot?.id}|${pickResult?.pickedNode.id}|${extraFeatureNodeIds.join(",")}|${JSON.stringify(effectiveRuleSettings)}`;
  const candidates = useMemo(() => [
    ...(candidateEdits[candidateContext] ?? []), ...generatedCandidates,
  ], [candidateEdits, candidateContext, generatedCandidates]);
  const currentEditorCandidate = editingCandidate?.context === candidateContext
    ? editingCandidate.candidate : null;
  const selectedCandidate = useMemo(() => {
    if (currentEditorCandidate) return editingPreview;
    // 当 AI 候选被选中时，不要让普通候选回退到 candidates[0]，
    // 否则画布会同时显示普通候选的命中框而不是 AI 候选的。
    if (selectedCandidateId === null && selectedAiCandidateId !== null) {
      return null;
    }
    return (
      candidates.find((candidate) => candidate.id === selectedCandidateId) ??
      candidates[0] ??
      null
    );
  }, [candidates, selectedCandidateId, selectedAiCandidateId, currentEditorCandidate, editingPreview]);
  const selectedAiCandidate = selectedAiCandidateId
    ? (aiCandidates.find((c) => c.id === selectedAiCandidateId) ??
      externalAiCandidates.find((c) => c.id === selectedAiCandidateId) ??
      null)
    : null;
  const aiValidation = useMemo(() => {
    if (!selectedAiCandidate || !snapshot) return null;
    return validateAiCandidateAgainstSnapshot(selectedAiCandidate, snapshot);
  }, [selectedAiCandidate, snapshot]);
  const activeRuleDraft = useMemo(() => {
    if (selectedAiCandidate) return selectedAiCandidate.app;
    if (!snapshot || !selectedCandidate) return null;
    return createAppRuleDraft(snapshot, selectedCandidate,
      currentEditorCandidate ? [] : selectFallbackCandidates(selectedCandidate, candidates));
  }, [snapshot, selectedCandidate, selectedAiCandidate, candidates, currentEditorCandidate]);
  const activeRuleMatchSignature = useMemo(() => {
    if (!activeRuleDraft) return "";
    return JSON.stringify({
      id: activeRuleDraft.id,
      groups: activeRuleDraft.groups.map((g) => ({
        activityIds: g.activityIds,
        fastQuery: g.fastQuery,
        matchRoot: g.matchRoot,
        rules: g.rules.map((r) => ({
          activityIds: r.activityIds,
          fastQuery: r.fastQuery,
          matchRoot: r.matchRoot,
          matches: r.matches,
          anyMatches: r.anyMatches,
          excludeMatches: r.excludeMatches,
        })),
      })),
    });
  }, [activeRuleDraft]);
  const activeRuleDraftRef = useRef(activeRuleDraft);
  activeRuleDraftRef.current = activeRuleDraft;
  const activeRuleValidationCacheRef = useRef(
    new WeakMap<ParsedGkdSnapshot, Map<string, SelectorValidation>>(),
  );
  const activeRuleValidation = useMemo(() => {
    const draft = activeRuleDraftRef.current;
    if (!snapshot || !draft || !activeRuleMatchSignature) return null;
    let perSnapshot = activeRuleValidationCacheRef.current.get(snapshot);
    const cached = perSnapshot?.get(activeRuleMatchSignature);
    if (cached) return cached;
    const computed = validateAiCandidateAgainstSnapshot(
      { id: "preview", title: "", summary: "", risk: "", app: draft },
      snapshot,
    );
    if (!perSnapshot) {
      perSnapshot = new Map<string, SelectorValidation>();
      activeRuleValidationCacheRef.current.set(snapshot, perSnapshot);
    }
    if (perSnapshot.size >= 32) {
      const oldestKey = perSnapshot.keys().next().value;
      if (oldestKey !== undefined) perSnapshot.delete(oldestKey);
    }
    perSnapshot.set(activeRuleMatchSignature, computed);
    return computed;
  }, [snapshot, activeRuleMatchSignature]);
  const effectiveScenarioId =
    workspaceMode === "flow" && activeFlowStep
      ? activeFlowStep.scenarioId
      : scenarioId;
  const customScenarioEditorOpen =
    effectiveScenarioId === CUSTOM_SCENARIO_OPTION_ID;
  const scenarioInfo = useMemo(
    () => resolvePromptScenarioInfo(scenarioId, customScenarios),
    [scenarioId, customScenarios],
  );
  const stepScenarioInfos = useMemo(() => {
    const map: Record<string, PromptScenarioInfo | undefined> = {};
    for (const step of flowSteps) {
      map[step.id] = resolvePromptScenarioInfo(step.scenarioId, customScenarios);
    }
    return map;
  }, [flowSteps, customScenarios]);
  const flowDraft = useMemo(() => {
    return createFlowAppRuleDraft({ flowName, flowDesc, steps: flowSteps });
  }, [flowName, flowDesc, flowSteps]);
  const flowPreview = flowDraft ? stringifyFlowRuleDraft(flowDraft) : "";
  function getFlowPrompt(): string {
    return buildFlowHelpPrompt({
      flowName,
      flowDesc,
      steps: flowSteps,
      stepScenarios: stepScenarioInfos,
      audience: "builtin",
    });
  }
  function getSingleAiPrompt(): string {
    return buildHelpPrompt({
      snapshot,
      pickResult,
      ruleSettings,
      scenario: scenarioInfo,
      audience: "builtin",
      extraFeatureNodes,
    });
  }
  const selectedSnapshotList = useMemo(
    () => snapshots.filter((item) => selectedSnapshotIds.has(item.id)),
    [snapshots, selectedSnapshotIds],
  );
  const feedbackSnapshotOptions = useMemo(
    () =>
      snapshots.map((item) => ({
        id: item.id,
        label: snapshotOptionLabel(item, snapshotNames[String(item.id)] ?? null),
      })),
    [snapshots, snapshotNames],
  );
  const flowCanvasSnapshots = useMemo(
    () =>
      resolveAndroidFlowCanvasSnapshots({
        selectedSnapshots: selectedSnapshotList,
        availableSnapshots: snapshots,
        steps: flowSteps,
      }),
    [flowSteps, selectedSnapshotList, snapshots],
  );
  const activeSelectedSnapshotIndex = snapshot
    ? selectedSnapshotList.findIndex((item) => item.id === snapshot.id)
    : -1;
  const activeFlowSnapshotIndex = snapshot
    ? flowCanvasSnapshots.findIndex((item) => item.id === snapshot.id)
    : -1;
  const activeAiProfile = getActiveAiProfile(aiProfileStore);
  const aiLoading = aiPendingCount > 0;
  const currentAiSessionSnapshotId =
    workspaceMode === "flow" ? activeFlowStep?.snapshot.id : snapshot?.id;
  const currentAiSessionControlKey =
    workspaceMode === "flow"
      ? flowSteps.length > 0
        ? `flow:${flowSteps.map((step) => step.snapshot.id).join(",")}`
        : ""
      : controlKeyForPick(snapshot, pickResult);
  const currentAiSessionNodeId =
    workspaceMode === "flow"
      ? activeFlowStep?.pickResult?.pickedNode.id
      : pickResult?.pickedNode.id;
  const allModeAiSessions = filterAiSessionsByMode(inlineTesting, workspaceMode);
  const visibleAiSessions = allModeAiSessions.filter(
    (session) => session.source !== "external",
  );
  const externalAiSession =
    (externalAiSessionId
      ? inlineTesting.aiSessions.find((session) => session.id === externalAiSessionId)
      : undefined) ??
    allModeAiSessions.find(
      (session) =>
        session.source === "external" &&
        sessionMatchesCurrentAiContext(
          session,
          currentAiSessionSnapshotId,
          currentAiSessionControlKey,
          currentAiSessionNodeId,
        ),
    ) ??
    null;
  const activeAiSession =
    visibleAiSessions.find(
      (session) =>
        session.id === activeAiSessionId &&
        (!currentAiSessionSnapshotId ||
          sessionMatchesCurrentAiContext(
            session,
            currentAiSessionSnapshotId,
            currentAiSessionControlKey,
            currentAiSessionNodeId,
          )),
    ) ??
    visibleAiSessions.find((session) =>
      sessionMatchesCurrentAiContext(
        session,
        currentAiSessionSnapshotId,
        currentAiSessionControlKey,
        currentAiSessionNodeId,
      ),
    ) ??
    null;
  const activeTestingCount = inlineTesting.items.filter(
    (item) => item.status === "testing",
  ).length;
  const activeAiSessionHasTestingItem = activeAiSession
    ? inlineTesting.items.some(
        (item) =>
          item.aiSessionId === activeAiSession.id && item.status === "testing",
      )
    : false;
  const canGenerateAiRules =
    !activeAiSession ||
    (activeAiSession.candidates.length === 0 && !activeAiSessionHasTestingItem);

  const actionMode: "click" | "swipe" =
    effectiveRuleSettings.action === "swipe" ? "swipe" : "click";
  const selectedAiSwipeArg = selectedAiCandidate
    ? getCandidatePrimarySwipeArg(selectedAiCandidate)
    : null;
  const aiSwipeCandidate =
    selectedAiCandidate && selectedAiSwipeArg ? selectedAiCandidate : null;
  const aiSessionTriggerNode = useMemo(() => {
    if (!snapshot || !selectedAiCandidate) return null;
    const session = activeAiSession ?? externalAiSession;
    const fromSession = resolveSnapshotNodeById(snapshot, session?.nodeId);
    if (fromSession) return fromSession;
    if (workspaceMode === "flow" && activeFlowStep?.pickResult) {
      return activeFlowStep.pickResult.pickedNode;
    }
    return null;
  }, [
    activeAiSession,
    activeFlowStep,
    externalAiSession,
    selectedAiCandidate,
    snapshot,
    workspaceMode,
  ]);
  const activeTriggerNode = pickResult?.pickedNode ?? aiSessionTriggerNode;
  const showSwipeUi = actionMode === "swipe" || Boolean(aiSwipeCandidate);
  const localSwipeDraft: SwipeDraftConfig =
    effectiveRuleSettings.swipeDraft ??
    buildPresetSwipeDraft("up", "screen", 280);
  const aiDerivedSwipeDraft = useMemo(() => {
    if (!aiSwipeCandidate || !selectedAiSwipeArg || !snapshot) return null;
    return draftFromSwipeArg(selectedAiSwipeArg, snapshot, activeTriggerNode);
  }, [aiSwipeCandidate, activeTriggerNode, selectedAiSwipeArg, snapshot]);
  const activeSwipeDraft = aiDerivedSwipeDraft
    ? aiSwipeDraftOverride &&
      aiSwipeDraftOverride.candidateId === aiSwipeCandidate?.id
      ? aiSwipeDraftOverride.draft
      : aiDerivedSwipeDraft
    : localSwipeDraft;
  const resolvedLocalSwipeArg = useMemo(() => {
    const resolved = resolveSwipeDraftToArg(localSwipeDraft);
    return resolved.ok ? resolved.swipeArg : null;
  }, [localSwipeDraft]);
  const activeSwipeArg: GkdSwipeArg | null = aiSwipeCandidate
    ? selectedAiSwipeArg
    : resolvedLocalSwipeArg;
  const swipeEvaluation = useMemo(() => {
    if (!snapshot || !activeSwipeArg) return null;
    const result = evaluateGkdSwipeArg(
      activeSwipeArg,
      buildCoordinateEnv(snapshot, activeTriggerNode),
    );
    return result.ok ? result : null;
  }, [activeSwipeArg, activeTriggerNode, snapshot]);
  const activeGuardrailMatches = useMemo(() => {
    if (selectedAiCandidate) {
      const firstRule = selectedAiCandidate.app.groups[0]?.rules[0];
      return firstRule ? rulePrimarySelectorsForCheck(firstRule) : [];
    }
    return selectedCandidate?.rule.matches ?? [];
  }, [selectedAiCandidate, selectedCandidate]);
  const swipeGuardrailRule = useMemo(
    () => ({
      activityIds: effectiveRuleSettings.activityIds.trim()
        ? effectiveRuleSettings.activityIds
        : undefined,
      matchTime: effectiveRuleSettings.matchTime ?? undefined,
      actionMaximum: effectiveRuleSettings.actionMaximum ?? undefined,
      actionCd: effectiveRuleSettings.actionCd ?? undefined,
      matches: activeGuardrailMatches,
    }),
    [activeGuardrailMatches, effectiveRuleSettings],
  );
  const swipeTriggerSummary = useMemo(() => {
    if (activeTriggerNode) return nodeLabel(activeTriggerNode);
    if (aiSwipeCandidate) {
      const firstRule = aiSwipeCandidate.app.groups[0]?.rules[0];
      const matches = firstRule
        ? rulePrimarySelectorsForCheck(firstRule).join(" && ")
        : "";
      return matches || "AI 滑动候选";
    }
    return "";
  }, [activeTriggerNode, aiSwipeCandidate]);

  return { activeFlowStep, effectiveRuleSettings, extraFeatureNodes, extraFeatureChipItems, generatedCandidates, candidateContext, candidates, currentEditorCandidate, selectedCandidate, selectedAiCandidate, aiValidation, activeRuleDraft, activeRuleMatchSignature, activeRuleDraftRef, activeRuleValidationCacheRef, activeRuleValidation, effectiveScenarioId, customScenarioEditorOpen, scenarioInfo, stepScenarioInfos, flowDraft, flowPreview, getFlowPrompt, getSingleAiPrompt, selectedSnapshotList, feedbackSnapshotOptions, flowCanvasSnapshots, activeSelectedSnapshotIndex, activeFlowSnapshotIndex, activeAiProfile, aiLoading, currentAiSessionSnapshotId, currentAiSessionControlKey, currentAiSessionNodeId, allModeAiSessions, visibleAiSessions, externalAiSession, activeAiSession, activeTestingCount, activeAiSessionHasTestingItem, canGenerateAiRules, actionMode, selectedAiSwipeArg, aiSwipeCandidate, aiSessionTriggerNode, activeTriggerNode, showSwipeUi, localSwipeDraft, aiDerivedSwipeDraft, activeSwipeDraft, resolvedLocalSwipeArg, activeSwipeArg, swipeEvaluation, activeGuardrailMatches, swipeGuardrailRule, swipeTriggerSummary };
}
