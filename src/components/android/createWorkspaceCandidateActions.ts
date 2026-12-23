import { debugLog } from "../../lib/debugLog";
import { pickExistingNode, pickNodeAtPoint } from "../../lib/nodePicker";
import { filterAiSessionsByMode } from "../../lib/inlineRuleTesting";
import { composeSwipeFromGkd } from "../../lib/androidLite/swipe";
import { buildCandidates } from "../../lib/androidLite/candidates";
import { controlKeyForPick, sessionMatchesCurrentAiContext } from "../../lib/androidLite/snapshot";
import { nodeLabel } from "../../types/gkdSnapshot";
import type { NormalizedSnapshotNode, NodePoint } from "../../types/gkdSnapshot";
import type { SelectorCandidate } from "../../types/ruleDraft";
import { createComposeStep } from "../../lib/ruleComposer";
import { applyComposeDefaults } from "../../lib/composeDefaults";
import { GKD_ACTION_VALUES } from "../../data/composeCapabilities";
import type { ComposeStep } from "../../types/ruleComposer";
import type { WorkspaceScope } from "./actionScopeTypes";
import type { AndroidLiteActions, WorkspaceActions } from "./actionContracts";

// Workspace candidate selection actions, split from createWorkspaceActions.ts. Cross-group calls go through the composed action registry.
export function createWorkspaceCandidateActions(
  scope: WorkspaceScope,
  actions: AndroidLiteActions,
): Pick<WorkspaceActions, "handleRemoveExtraFeature" | "handlePointSelected" | "openComposePanel" | "handleCandidateSelect" | "revealSelectedSnapshotCanvas" | "handleAiCandidateSelect"> {
  const { candidates, canvasPickIntent, effectiveRuleSettings, extraFeatureNodeIds, extraFeatureNodes, inlineTestingRef, pickResult, selectedCandidateId, setActiveAiSessionId, setActiveTab, setAiCandidates, setAiGeneratedMode, setAiSwipeDraftOverride, setCanvasPickIntent, setComposePanel, setEditingCandidate, setEditingPreview, setExtraFeatureNodeIds, setMessage, setPickResult, setSelectedAiCandidateId, setSelectedCandidateId, setSnapshotMemory, snapshot, workspaceMode } = scope;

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
      actions.syncActiveFlowStep({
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
    actions.syncActiveFlowStep({
      snapshot,
      pickResult: nextPick,
      candidates: nextCandidates,
      selectedCandidate: nextSelectedCandidate,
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
    actions.syncActiveFlowStep({
      candidates,
      selectedCandidate: candidate,
    });
  }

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

  return { handleRemoveExtraFeature, handlePointSelected, openComposePanel, handleCandidateSelect, revealSelectedSnapshotCanvas, handleAiCandidateSelect };
}
