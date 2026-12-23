/** Split from CopyRulePanel.tsx — behavior preserved; public API is re-exported by ./CopyRulePanel. */
import { useEffect, useMemo, useRef, useState } from "react";
import type { GlobalScopeValues } from "./GlobalScopeFields";
import type { MouseEvent } from "react";
import { ArrowDown, ArrowUp, Trash2 } from "lucide-react";
import type { NormalizedSnapshotNode } from "../types/gkdSnapshot";
import type { ComposeStep } from "../types/ruleComposer";
import { GKD_TEXT_FORMS, getGkdAction } from "../data/composeCapabilities";
import { applyComposeDefaults, saveComposeDefaults } from "../lib/composeDefaults";
import { useSheetResize } from "./hooks/useSheetResize";
import { composeAppRuleDraft, composeGlobalRuleGroup, composeStepHitCount, createBackStep, createComposeStep, stringifyRuleOutput, stringifyGlobalRuleOutput, type RuleOutputDepth } from "../lib/ruleComposer";
import type { ComposeRuleScope } from "../types/ruleComposer";
import { pickNodeAtPoint } from "../lib/nodePicker";
import { parseUrlText } from "../lib/composePanelText";
import { AdvancedControlValues, COMPOSE_EXAMPLE_URLS_KEY, COMPOSE_SNAPSHOT_URLS_KEY, CopyRulePanelProps, NODE_LIST_LIMIT, SCENARIOS, VALIDATION_LABELS, nodeLabelText, nodeSearchText, readComposeText } from "./copyRulePanelShared";
import { StepEditor } from "./copyRulePanelStepEditor";

export function useCopyRulePanelController({
  snapshot,
  initialSteps,
  groupName,
  onClose,
  onCopy,
}: CopyRulePanelProps) {
  const bodyScrollRef = useRef<HTMLDivElement | null>(null);
  const headerDragYRef = useRef<number | null>(null);
  const { panelRef, panelStyle, dragging, handleProps } = useSheetResize<HTMLDivElement>(
    true,
    80,
    { initialRatio: 0.92, collapseBelow: 150, onCollapse: onClose },
  );
  const [entered, setEntered] = useState(true);
  const [steps, setSteps] = useState<ComposeStep[]>(() => initialSteps.map((step) => ({ ...step })));

  useEffect(() => {
    const id = window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => setEntered(true));
    });
    return () => window.cancelAnimationFrame(id);
  }, []);

  // 背景滚动锁统一由 ModalLayer 管理，避免多层弹窗各自保存/还原造成死锁。
  const [expandedId, setExpandedId] = useState<string | null>(() => initialSteps[0]?.id ?? null);
  const [pickerMode, setPickerMode] = useState<"list" | "canvas">("list");
  const [query, setQuery] = useState("");
  const [scenario, setScenario] = useState("");
  const [groupNameDraft, setGroupNameDraft] = useState("");
  const [groupNameEdited, setGroupNameEdited] = useState(false);
  const [groupDesc, setGroupDesc] = useState("");
  const [groupDescEdited, setGroupDescEdited] = useState(false);
  const [groupAdvanced, setGroupAdvanced] = useState<AdvancedControlValues>({});
  const [ruleScope, setRuleScope] = useState<ComposeRuleScope>("app");
  const [globalScope, setGlobalScope] = useState<GlobalScopeValues>({});
  const [globalDisableIfAppGroupMatch, setGlobalDisableIfAppGroupMatch] = useState("");
  const [scopeValidity, setScopeValidity] = useState<Record<string, boolean>>({});
  const [snapshotUrlsText, setSnapshotUrlsText] = useState(() =>
    readComposeText(COMPOSE_SNAPSHOT_URLS_KEY),
  );
  const [exampleUrlsText, setExampleUrlsText] = useState(() =>
    readComposeText(COMPOSE_EXAMPLE_URLS_KEY),
  );
  const [addStatus, setAddStatus] = useState("");
  const [triggerPickerOpen, setTriggerPickerOpen] = useState(false);
  const [triggerQuery, setTriggerQuery] = useState("");
  const [triggerNodeId, setTriggerNodeId] = useState<number | null>(null);
  const [triggerActivityText, setTriggerActivityText] = useState("");
  const [triggerSelectorText, setTriggerSelectorText] = useState("");
  const [pickStatus, setPickStatus] = useState("");
  const [copyState, setCopyState] = useState<"idle" | "copying" | "ok" | "fail">("idle");
  const [outputDepth, setOutputDepth] = useState<RuleOutputDepth>("app");
  const lastCopyPointerRef = useRef(0);
  const [showJson, setShowJson] = useState(false);
  const idCounter = useRef(0);

  const autoNaming = useMemo(() => {
    const base = groupName.trim() || "规则组";
    const step = steps[0];
    if (!step) {
      return { name: `${base} 自动规则`, desc: "自动规则" };
    }
    const action = step.action ?? "click";
    const verb =
      action === "back"
        ? "自动返回"
        : action === "swipe"
          ? "自动滑动"
          : action === "none"
            ? "仅匹配"
            : action.startsWith("longClick")
              ? "自动长按"
              : "自动点击";
    // 名称/描述跟着“选中的节点/选择器目标”走；没有文本时退回候选名。
    const rawTarget = (step.nodeLabel ?? "").split("\n")[0].trim();
    const target =
      rawTarget && !rawTarget.startsWith("#") ? rawTarget : (step.ruleName ?? "").trim();
    const shortTarget = target.length > 16 ? target.slice(0, 16) + "…" : target;
    const formLabel = GKD_TEXT_FORMS.find((item) => item.value === step.selectorForm)?.label;
    const selectorHint = formLabel && formLabel !== "完整" ? `（${formLabel}）` : "";
    // 名称只放分类（如「开屏广告」「功能类」），后面的行为描述全部放 desc。
    return {
      name: base,
      desc: `${verb}${shortTarget ? `[${shortTarget}]` : ""}${selectorHint}`,
    };
  }, [groupName, steps]);
  const autoGroupName = autoNaming.name;
  const autoGroupDesc = autoNaming.desc;

  useEffect(() => {
    if (!groupNameEdited) setGroupNameDraft(autoGroupName);
  }, [autoGroupName, groupNameEdited]);

  useEffect(() => {
    if (!groupDescEdited) setGroupDesc(autoGroupDesc);
  }, [autoGroupDesc, groupDescEdited]);

  const effectiveGroupName = groupNameEdited ? groupNameDraft : autoGroupName;

  const result = useMemo(
    () =>
      (ruleScope === "global" ? composeGlobalRuleGroup : composeAppRuleDraft)({
        snapshot,
        steps,
        scope: ruleScope,
        group: {
          name: effectiveGroupName,
          desc: groupDesc,
          ...groupAdvanced,
          ...(ruleScope === "global"
            ? {
                ...globalScope,
                ...(globalDisableIfAppGroupMatch.trim()
                  ? { disableIfAppGroupMatch: globalDisableIfAppGroupMatch.trim() }
                  : {}),
              }
            : {}),
          snapshotUrls: parseUrlText(snapshotUrlsText),
          exampleUrls: parseUrlText(exampleUrlsText),
        },
      }),
    [
      snapshot, steps, effectiveGroupName, groupDesc, groupAdvanced,
      snapshotUrlsText, exampleUrlsText, ruleScope, globalScope, globalDisableIfAppGroupMatch,
    ],
  );
  const outputText = useMemo(
    () => {
      if (!result.json5) return "";
      if (ruleScope === "global" && result.globalGroup) {
        return stringifyGlobalRuleOutput(result.globalGroup, outputDepth);
      }
      return result.draft ? stringifyRuleOutput(result.draft, outputDepth) : "";
    },
    [result.draft, result.globalGroup, result.json5, outputDepth, ruleScope],
  );

  const stepResultById = useMemo(
    () => new Map(result.steps.map((stepResult) => [stepResult.stepId, stepResult])),
    [result],
  );

  const visibleNodes = useMemo(
    () =>
      snapshot.nodes.filter(
        (node) => node.attr.visibleToUser && node.attr.width > 0 && node.attr.height > 0,
      ),
    [snapshot],
  );

  const triggerCandidates = useMemo(() => {
    const keyword = triggerQuery.trim().toLowerCase();
    return snapshot.nodes
      .filter((node) => {
        if (!node.attr.clickable) return false;
        if (!node.attr.visibleToUser || node.attr.width <= 0 || node.attr.height <= 0) return false;
        if (!keyword) return true;
        return [node.attr.text, node.attr.desc, node.attr.vid, node.attr.id, node.attr.name]
          .filter(Boolean)
          .some((value) => String(value).toLowerCase().includes(keyword));
      })
      .slice(0, 200);
  }, [snapshot, triggerQuery]);

  const filteredNodes = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    if (!keyword) return visibleNodes;
    return visibleNodes.filter((node) => nodeSearchText(node).includes(keyword));
  }, [visibleNodes, query]);

  const shownNodes = filteredNodes.slice(0, NODE_LIST_LIMIT);

  const selectedNodeIds = useMemo(
    () => new Set(steps.map((step) => step.nodeId).filter((id): id is number => id !== null)),
    [steps],
  );

  const previewIssues = useMemo(() => {
    const issues = [...result.issues];
    result.steps.forEach((stepResult, index) => {
      stepResult.issues.forEach((issue) => issues.push("第 " + (index + 1) + " 步：" + issue));
    });
    return [...new Set(issues)];
  }, [result]);

  const hasEmptyRule = result.steps.some((stepResult) => !stepResult.rule);
  const hasUnsatisfied = result.steps.some(
    (stepResult) =>
      Boolean(stepResult.validation?.status) && stepResult.validation?.status !== "satisfied",
  );
  const hasDraft = ruleScope === "global"
    ? Boolean(result.globalGroup)
    : Boolean(result.draft);
  const globalScopeValid = ruleScope !== "global" ||
    Object.values(scopeValidity).every(Boolean);
  const copyDisabled =
    !hasDraft ||
    !outputText.trim() ||
    !globalScopeValid ||
    steps.length === 0 ||
    hasEmptyRule ||
    hasUnsatisfied ||
    copyState === "copying";
  const copyBlockReason = !hasDraft
    ? "没有可用步骤，无法生成规则"
    : !globalScopeValid
      ? "全局 apps 文本有错误，请先修正或恢复"
    : !outputText.trim()
      ? "规则未通过字段校验，暂时不能复制"
      : hasEmptyRule
        ? "有步骤无法生成选择器，请先修正"
        : hasUnsatisfied
          ? "有步骤在当前快照未满足验证，请先修正"
          : "";
  const draftForTest = ruleScope === "app" && result.json5 ? result.draft : null;

  useEffect(() => {
    setCopyState("idle");
  }, [outputText]);

  function nextStepId(): string {
    idCounter.current += 1;
    return "crp-step-" + idCounter.current + "-" + Math.random().toString(36).slice(2, 6);
  }

  function patchStep(id: string, patch: Partial<ComposeStep>) {
    setSteps((prev) => {
      const next = prev.map((step) => (step.id === id ? { ...step, ...patch } : step));
      const target = next.find((step) => step.id === id);
      if (target) saveComposeDefaults(target);
      return next;
    });
  }

  function scrollStepIntoView(stepId: string): void {
    window.setTimeout(() => {
      document
        .querySelector(`[data-step-id="${stepId}"]`)
        ?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }, 0);
  }

  function openTriggerPicker(): void {
    setTriggerPickerOpen(true);
    setTriggerQuery("");
    setTriggerNodeId(null);
    setTriggerActivityText(snapshot.activityId ?? "");
    setTriggerSelectorText("");
  }

  function parseActivityIds(text: string): string[] {
    return [...new Set(
      text
        .split(/[\s,，]+/g)
        .map((item) => item.trim())
        .filter(Boolean),
    )];
  }

  function addTriggerFromPicker(): void {
    if (triggerNodeId === null) return;
    const created = createComposeStep(snapshot, triggerNodeId, nextStepId());
    if (!created) {
      setAddStatus("该节点已不在快照里，无法添加触发");
      return;
    }
    const step = applyComposeDefaults(created);
    const ids = parseActivityIds(triggerActivityText);
    step.activityIds = ids.length > 0 ? ids : snapshot.activityId ? [snapshot.activityId] : [];
    const customSelector = triggerSelectorText.trim();
    if (customSelector) step.selectorOverride = customSelector;
    setSteps((prev) => [...prev, step]);
    setExpandedId(step.id);
    setTriggerPickerOpen(false);
    setAddStatus("已添加第 " + (steps.length + 1) + " 步：" + (step.nodeLabel ?? "#" + step.nodeId));
    scrollStepIntoView(step.id);
  }

  function addNodeStep(node: NormalizedSnapshotNode) {
    const created = createComposeStep(snapshot, node.id, nextStepId());
    const step = created ? applyComposeDefaults(created) : null;
    if (!step) {
      setAddStatus("该节点已不在快照里，无法生成步骤");
      return;
    }
    setSteps((prev) => [...prev, step]);
    setExpandedId(step.id);
    setAddStatus("已添加第 " + (steps.length + 1) + " 步：" + (step.nodeLabel ?? "#" + node.id));
    scrollStepIntoView(step.id);
  }

  function addBackStep() {
    const step = createBackStep(nextStepId());
    if (snapshot.activityId) step.activityIds = [snapshot.activityId];
    setSteps((prev) => [...prev, step]);
    setExpandedId(step.id);
    setAddStatus("已添加第 " + (steps.length + 1) + " 步：返回（根节点触发）");
  }

  function removeStep(id: string) {
    const index = steps.findIndex((step) => step.id === id);
    const next = steps.filter((step) => step.id !== id);
    setSteps(next);
    if (expandedId === id) {
      const fallback = next[Math.min(Math.max(index, 0), next.length - 1)];
      setExpandedId(fallback ? fallback.id : null);
    }
  }

  function moveStep(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= steps.length) return;
    const next = [...steps];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    setSteps(next);
  }

  function clearStepLimits(): void {
    setSteps((prev) =>
      prev.map((step) => ({
        ...step,
        matchTime: null,
        actionMaximum: null,
        resetMatch: "",
      })),
    );
  }

  function applyScenario(key: string) {
    const preset = SCENARIOS.find((item) => item.key === key);
    setScenario(preset ? preset.key : "");
    if (!preset) return;
    setSteps((prev) =>
      prev.map((step) => ({
        ...step,
        matchTime: preset.matchTime,
        actionMaximum: preset.actionMaximum,
        resetMatch: preset.resetMatch,
      })),
    );
    setAddStatus("已套用「" + preset.label + "」到 " + steps.length + " 个步骤");
  }

  function handleCanvasClick(event: MouseEvent<HTMLDivElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const point = {
      x: ((event.clientX - rect.left) / rect.width) * snapshot.screenWidth,
      y: ((event.clientY - rect.top) / rect.height) * snapshot.screenHeight,
    };
    const picked = pickNodeAtPoint(snapshot, point);
    if (!picked) {
      setPickStatus("该位置没有可命中的可见节点，试试点文字、图标或按钮中心");
      return;
    }
    addNodeStep(picked.pickedNode);
    setPickStatus(
      "命中 (" +
        Math.round(point.x) +
        ", " +
        Math.round(point.y) +
        ") → #" +
        picked.pickedNode.id +
        " " +
        nodeLabelText(picked.pickedNode),
    );
  }

  async function handleCopy() {
    if (copyDisabled) return;
    setCopyState("copying");
    try {
      const copied = await onCopy(outputText);
      setCopyState(copied ? "ok" : "fail");
      if (copied) {
        window.setTimeout(() => setCopyState("idle"), 1200);
      }
    } catch {
      setCopyState("fail");
      window.setTimeout(() => setCopyState("idle"), 2200);
    }
  }

  const widthBase = snapshot.screenWidth || 1;
  const heightBase = snapshot.screenHeight || 1;

  function renderStepItem(step: ComposeStep, index: number) {
    const expanded = expandedId === step.id;
    const stepResult = stepResultById.get(step.id);
    const hit = stepResult ? composeStepHitCount(stepResult) : null;
    const status = stepResult?.validation?.status;
    const action = getGkdAction(step.action);
    const label = step.nodeLabel ?? (step.nodeId === null ? "返回步骤" : "#" + step.nodeId);

    return (
      <li
        key={step.id}
        data-step-id={step.id}
        className={"copy-rule-panel-step" + (expanded ? " expanded" : "")}
      >
        <div className="copy-rule-panel-step-head">
          <button
            type="button"
            className="copy-rule-panel-step-toggle"
            aria-expanded={expanded}
            onClick={() => setExpandedId(expanded ? null : step.id)}
          >
            <span className="copy-rule-panel-step-index">{index + 1}</span>
            <span className="copy-rule-panel-step-main">
              <span className="copy-rule-panel-step-label">{label}</span>
              <span className="copy-rule-panel-step-meta">
                <span>{steps.length > 1 ? `key ${index + 1}` : "单条动作 · 无 rule key"}</span>
                <span>{action ? action.label + "（" + action.value + "）" : step.action}</span>
                <span>{hit === null ? "命中数未知" : "命中 " + hit}</span>
                {status ? (
                  <span className={"copy-rule-panel-status status-" + status}>
                    {VALIDATION_LABELS[status] ?? status}
                  </span>
                ) : null}
              </span>
            </span>
          </button>
          <div className="copy-rule-panel-step-tools">
            <button
              type="button"
              className="copy-rule-panel-icon-button"
              aria-label={"上移第 " + (index + 1) + " 步"}
              disabled={index === 0}
              onClick={() => moveStep(index, -1)}
            >
              <ArrowUp size={14} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="copy-rule-panel-icon-button"
              aria-label={"下移第 " + (index + 1) + " 步"}
              disabled={index === steps.length - 1}
              onClick={() => moveStep(index, 1)}
            >
              <ArrowDown size={14} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="copy-rule-panel-icon-button danger"
              aria-label={"删除第 " + (index + 1) + " 步"}
              onClick={() => removeStep(step.id)}
            >
              <Trash2 size={14} aria-hidden="true" />
            </button>
          </div>
        </div>
        {expanded ? (
          <StepEditor
            step={step}
            index={index}
            snapshot={snapshot}
            issues={stepResult?.issues ?? []}
            onChange={(patch) => patchStep(step.id, patch)}
            scope={ruleScope}
            onScopeValidityChange={(valid) =>
              setScopeValidity((current) =>
                current[step.id] === valid ? current : { ...current, [step.id]: valid },
              )
            }
          />
        ) : null}
      </li>
    );
  }

  const footerStatus =
    copyState === "copying"
      ? "正在复制…"
      : copyState === "ok"
        ? "已复制到剪贴板"
        : copyState === "fail"
          ? "复制失败，请重试或展开 JSON5 手动复制"
          : copyBlockReason;


  return {
    bodyScrollRef,
    headerDragYRef,
    panelRef,
    panelStyle,
    dragging,
    handleProps,
    entered,
    setEntered,
    steps,
    setSteps,
    expandedId,
    setExpandedId,
    pickerMode,
    setPickerMode,
    query,
    setQuery,
    scenario,
    setScenario,
    groupNameDraft,
    setGroupNameDraft,
    groupNameEdited,
    setGroupNameEdited,
    groupDesc,
    setGroupDesc,
    groupDescEdited,
    setGroupDescEdited,
    groupAdvanced,
    setGroupAdvanced,
    ruleScope,
    setRuleScope,
    globalScope,
    setGlobalScope,
    globalDisableIfAppGroupMatch,
    setGlobalDisableIfAppGroupMatch,
    scopeValidity,
    setScopeValidity,
    snapshotUrlsText,
    setSnapshotUrlsText,
    exampleUrlsText,
    setExampleUrlsText,
    addStatus,
    setAddStatus,
    triggerPickerOpen,
    setTriggerPickerOpen,
    triggerQuery,
    setTriggerQuery,
    triggerNodeId,
    setTriggerNodeId,
    triggerActivityText,
    setTriggerActivityText,
    triggerSelectorText,
    setTriggerSelectorText,
    pickStatus,
    setPickStatus,
    copyState,
    setCopyState,
    outputDepth,
    setOutputDepth,
    lastCopyPointerRef,
    showJson,
    setShowJson,
    idCounter,
    autoNaming,
    autoGroupName,
    autoGroupDesc,
    effectiveGroupName,
    result,
    outputText,
    stepResultById,
    visibleNodes,
    triggerCandidates,
    filteredNodes,
    shownNodes,
    selectedNodeIds,
    previewIssues,
    hasEmptyRule,
    hasUnsatisfied,
    hasDraft,
    globalScopeValid,
    copyDisabled,
    copyBlockReason,
    draftForTest,
    nextStepId,
    patchStep,
    scrollStepIntoView,
    openTriggerPicker,
    parseActivityIds,
    addTriggerFromPicker,
    addNodeStep,
    addBackStep,
    removeStep,
    moveStep,
    clearStepLimits,
    applyScenario,
    handleCanvasClick,
    handleCopy,
    widthBase,
    heightBase,
    renderStepItem,
    footerStatus,
  };
}
