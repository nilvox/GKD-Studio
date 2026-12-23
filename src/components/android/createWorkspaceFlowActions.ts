import { parseCustomScenario, resolveCustomScenarioSettings, saveCustomScenarios } from "../../lib/customScenario";
import { createAndroidFlowSteps, reassignAndroidFlowStepSnapshot, resolveAndroidSnapshotOpenMode, shouldShowSnapshotOpeningState } from "../../lib/androidLiteFlow";
import { copyTextToClipboard } from "../../lib/clipboard";
import { buildFlowHelpPrompt } from "../../lib/flowDraft";
import type { ParsedGkdSnapshot } from "../../types/gkdSnapshot";
import type { FlowRuleStep } from "../../types/flowDraft";
import type { WorkspaceScope } from "./actionScopeTypes";
import type { AndroidLiteActions, WorkspaceActions } from "./actionContracts";

// Workspace flow actions, split from createWorkspaceActions.ts. Cross-group calls go through the composed action registry.
export function createWorkspaceFlowActions(
  scope: WorkspaceScope,
  actions: AndroidLiteActions,
): Pick<WorkspaceActions, "copyFlowDraft" | "copyFlowPrompt" | "openSelectedSnapshots" | "importCustomScenario" | "deleteCustomScenario" | "addCurrentSnapshotToFlow" | "selectFlowStep" | "selectAdjacentFlowSnapshot" | "selectAdjacentSingleSnapshot" | "loadFlowCanvasSnapshot" | "switchToFlowMode" | "updateFlowStep" | "removeFlowStep" | "reorderFlowStep" | "syncActiveFlowStep"> {
  const { activeFlowSnapshotIndex, activeFlowStep, activeFlowStepId, activeSelectedSnapshotIndex, changeMainView, client, customScenarioName, customScenarioText, customScenarios, flowCanvasSnapshots, flowDesc, flowDraft, flowName, flowPreparing, flowPreview, flowSteps, ruleSettings, scenarioId, selectedSnapshotIds, selectedSnapshotList, setActiveFlowStepId, setActiveTab, setCustomScenarioName, setCustomScenarioText, setCustomScenarios, setFlowDesc, setFlowName, setFlowPreparing, setFlowSteps, setMessage, setOpeningFlow, setOpeningId, setPickResult, setRuleSettings, setScenarioId, setSelectedCandidateId, setSelectedSnapshotId, setSnapshot, setWorkspaceMode, snapshot, snapshots, stepScenarioInfos, workspaceMode } = scope;

async function copyFlowDraft(): Promise<void> {
    if (!flowPreview || !flowDraft) return;
    if (!actions.validateFlowSwipeStepsBeforeAction(setMessage)) return;
    if (!actions.validateSwipeDraftForApp(flowDraft, activeFlowStep?.snapshot ?? snapshot, activeFlowStep?.pickResult?.pickedNode ?? null, setMessage)) {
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
    await actions.loadDeviceSnapshot(openMode.ids[0], client);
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
    actions.clearAiCandidateState();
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
    await actions.loadDeviceSnapshot(next.id, client);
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
        actions.clearAiCandidateState();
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

  return { copyFlowDraft, copyFlowPrompt, openSelectedSnapshots, importCustomScenario, deleteCustomScenario, addCurrentSnapshotToFlow, selectFlowStep, selectAdjacentFlowSnapshot, selectAdjacentSingleSnapshot, loadFlowCanvasSnapshot, switchToFlowMode, updateFlowStep, removeFlowStep, reorderFlowStep, syncActiveFlowStep };
}
