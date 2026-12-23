import { DEFAULT_RULE_SETTINGS, DEFAULT_SWIPE_PRESET_ID, RULE_SETTINGS_PRESETS } from "../../data/ruleSettings";
import { buildCustomScenarioPrompt, resolveCustomScenarioSettings } from "../../lib/customScenario";
import { copyTextToClipboard } from "../../lib/clipboard";
import { buildHelpPrompt } from "../../lib/helpPrompt";
import { overrideAiCandidateSwipeArg, restoreAiCandidateSwipeArg, type AiRuleCandidate } from "../../lib/aiModel";
import { detectSwipeAnchor, pixelsToSwipeArg } from "../../lib/swipeExpression";
import { buildCoordinateEnv, collectAppDraftSwipeHardErrors, evaluateSwipeGuardrails, resolveSwipeDraftToArg } from "../../lib/swipeGuardrails";
import { stringifyRuleDraft } from "../../lib/ruleDraft";
import { applyScenarioToCandidates, getCandidatePrimarySwipeArg, resolveSwipeArgDirection, sameSwipeArg } from "../../lib/androidLite/candidates";
import type { NormalizedSnapshotNode, ParsedGkdSnapshot } from "../../types/gkdSnapshot";
import type { AppRuleDraft, RuleSettings, SwipeDraftConfig } from "../../types/ruleDraft";
import { parseSwipeDraftDuration } from "../SwipeTrajectoryBar";
import { CUSTOM_SCENARIO_OPTION_ID } from "../../lib/androidLite/uiConstants";
import type { WorkspaceScope } from "./actionScopeTypes";
import type { AndroidLiteActions, WorkspaceActions } from "./actionContracts";

// Workspace swipe and scenario actions, split from createWorkspaceActions.ts. Cross-group calls go through the composed action registry.
export function createWorkspaceSwipeActions(
  scope: WorkspaceScope,
  actions: AndroidLiteActions,
): Pick<WorkspaceActions, "selectScenario" | "handleStepScenarioChange" | "applyLocalSwipeDraft" | "applyAiCandidateUpdate" | "handleSwipeDraftChange" | "handleSwipePixelsChange" | "handleRestoreAiSwipe" | "switchActionMode" | "copyScenePrompt" | "copyCurrentSwipeRule" | "copyRulePrompt" | "triggerSwipeFormErrorFocus" | "validateCurrentSwipeDraftBeforeAction" | "validateSwipeDraftForApp" | "validateFlowSwipeStepsBeforeAction"> {
  const { actionMode, activeFlowStep, activeRuleDraft, activeSwipeDraft, activeTriggerNode, aiSwipeCandidate, candidates, customScenarios, effectiveRuleSettings, extraFeatureNodes, flowSteps, inlineTestingRef, lastClickScenarioIdRef, lastSwipeScenarioIdRef, localSwipeDraft, pickResult, ruleSettings, scenarioId, scenarioInfo, selectedAiSwipeArg, selectedCandidateId, setAiCandidates, setAiSwipeDraftOverride, setCanvasPickIntent, setExternalAiCandidates, setMessage, setRuleSettings, setScenarioId, setSelectedCandidateId, setSwipeErrorFocusTick, snapshot, swipeGuardrailRule, workspaceMode } = scope;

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
      actions.updateFlowStep(activeFlowStep.id, {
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
    actions.updateFlowStep(stepId, {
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
      actions.updateFlowStep(activeFlowStep.id, {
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
      actions.updateFlowStep(activeFlowStep.id, {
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

  return { selectScenario, handleStepScenarioChange, applyLocalSwipeDraft, applyAiCandidateUpdate, handleSwipeDraftChange, handleSwipePixelsChange, handleRestoreAiSwipe, switchActionMode, copyScenePrompt, copyCurrentSwipeRule, copyRulePrompt, triggerSwipeFormErrorFocus, validateCurrentSwipeDraftBeforeAction, validateSwipeDraftForApp, validateFlowSwipeStepsBeforeAction };
}
