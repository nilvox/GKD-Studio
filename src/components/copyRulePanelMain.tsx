/** Split from CopyRulePanel.tsx — behavior preserved; public API is re-exported by ./CopyRulePanel. */
import { useEffect, useMemo, useRef, useState } from "react";
import { ModalLayer } from "./ModalLayer";
import { GlobalScopeFields, type GlobalScopeValues } from "./GlobalScopeFields";
import type { MouseEvent } from "react";
import { ArrowDown, ArrowUp, Bug, Check, ChevronLeft, Copy, Plus, Search, Trash2, X } from "lucide-react";
import type { NormalizedSnapshotNode } from "../types/gkdSnapshot";
import type { ComposeStep } from "../types/ruleComposer";
import { GKD_TEXT_FORMS, getGkdAction } from "../data/composeCapabilities";
import { applyComposeDefaults, saveComposeDefaults } from "../lib/composeDefaults";
import { useSheetResize } from "./hooks/useSheetResize";
import { composeAppRuleDraft, composeGlobalRuleGroup, composeStepHitCount, createBackStep, createComposeStep, stringifyRuleOutput, stringifyGlobalRuleOutput, type RuleOutputDepth } from "../lib/ruleComposer";
import type { ComposeRuleScope } from "../types/ruleComposer";
import { pickNodeAtPoint } from "../lib/nodePicker";
import { APP_PACKAGE_NAME } from "../data/appMeta";
import { parseUrlText } from "../lib/composePanelText";
import { buildComposeMatches } from "../lib/selectorForm";
import { AdvancedControlValues, COMPOSE_EXAMPLE_URLS_KEY, COMPOSE_SNAPSHOT_URLS_KEY, CopyRulePanelProps, NODE_LIST_LIMIT, SCENARIOS, VALIDATION_LABELS, nodeLabelText, nodeSearchText, readComposeText, writeComposeText } from "./copyRulePanelShared";
import { StepEditor } from "./copyRulePanelStepEditor";
import { AdvancedControlFields } from "./copyRulePanelInputs";

export function CopyRulePanel({
  snapshot,
  initialSteps,
  groupName,
  baseNote,
  onClose,
  onCopy,
  onStartTest,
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

  return (
    <ModalLayer>
    <div className={"copy-rule-panel-backdrop" + (entered ? " is-open" : "")}>
      <div
        ref={panelRef}
        className={
          "copy-rule-panel" +
          (entered ? " is-open" : "") +
          (dragging ? " is-dragging" : "")
        }
        style={panelStyle}
        role="dialog"
        aria-modal="true"
        aria-labelledby="copy-rule-panel-title"
      >
        <div
          className="copy-rule-panel-handle"
          {...handleProps}
        />
        <header
          className="copy-rule-panel-head"
          onTouchStart={(event) => {
            headerDragYRef.current = event.touches[0]?.clientY ?? null;
          }}
          onTouchMove={(event) => {
            const start = headerDragYRef.current;
            const body = bodyScrollRef.current;
            const y = event.touches[0]?.clientY;
            if (start === null || y === undefined || !body) return;
            const delta = y - start;
            if (Math.abs(delta) > 1) body.scrollTop -= delta;
            headerDragYRef.current = y;
            event.preventDefault();
          }}
          onTouchEnd={() => {
            headerDragYRef.current = null;
          }}
        >
          <button
            type="button"
            className="copy-rule-panel-back"
            aria-label="返回"
            onClick={onClose}
          >
            <ChevronLeft size={20} aria-hidden="true" />
          </button>
          <div className="copy-rule-panel-head-main">
            <h2 id="copy-rule-panel-title">
              {ruleScope === "global" ? "组装并复制全局规则" : "组装并复制规则"}
            </h2>
            <div className="copy-rule-panel-head-meta">
              <span className="copy-rule-panel-app">
                {snapshot.appInfo?.name ?? snapshot.appId}
              </span>
              <span className="copy-rule-panel-group">
                {ruleScope === "global" ? "全局规则组" : "规则组"}：{effectiveGroupName}（组 key 0）
              </span>
            </div>
            {baseNote ? <p className="copy-rule-panel-base-note">{baseNote}</p> : null}
            {snapshot.appId === APP_PACKAGE_NAME ? (
              <p className="copy-rule-panel-self-warning">
                当前快照是本应用自身（{APP_PACKAGE_NAME}），规则只会对本应用生效；
                要测试目标 App，请在目标页面抓快照。
              </p>
            ) : null}
          </div>
          <button
            type="button"
            className="copy-rule-panel-close"
            aria-label="关闭组装面板"
            onClick={onClose}
          >
            <X size={18} aria-hidden="true" />
          </button>
        </header>

        <div className="copy-rule-panel-scenario">
          <label>
            <span>套用场景</span>
            <select
              value={scenario}
              aria-label="套用场景预设"
              onChange={(event) => applyScenario(event.target.value)}
            >
              <option value="">自定义（不套用）</option>
              {SCENARIOS.map((item) => (
                <option key={item.key} value={item.key}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
          <span className="copy-rule-panel-hint">
            只填匹配窗口 / 最多执行次数 / 重置方式，作用于全部 {steps.length} 步
          </span>
          <button
            type="button"
            className="copy-rule-panel-link"
            title="清空匹配窗口、最多执行次数和重置方式，让规则每次出现都能执行"
            onClick={clearStepLimits}
          >
            清空限制
          </button>
        </div>


        <div className="copy-rule-panel-body" ref={bodyScrollRef}>
        <section className="copy-rule-panel-section copy-rule-panel-scope" aria-label="规则类型">
          <div className="copy-rule-panel-section-head">
            <h3>规则类型</h3>
            <span className="copy-rule-panel-hint">
              {ruleScope === "global"
                ? "全局规则组：输出不带应用包名"
                : "应用规则：输出当前快照应用包名"}
            </span>
          </div>
          <div className="copy-rule-panel-tabs" role="tablist" aria-label="选择规则类型">
            <button
              type="button"
              role="tab"
              aria-selected={ruleScope === "app"}
              className={"copy-rule-panel-tab" + (ruleScope === "app" ? " active" : "")}
              onClick={() => {
                setRuleScope("app");
                setOutputDepth("app");
              }}
            >
              应用规则
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={ruleScope === "global"}
              className={"copy-rule-panel-tab" + (ruleScope === "global" ? " active" : "")}
              onClick={() => {
                setRuleScope("global");
                setOutputDepth("app");
              }}
            >
              全局规则
            </button>
          </div>
          {ruleScope === "global" ? (
            <>
              <p className="copy-rule-panel-hint">
                全局规则不含 activityIds / 版本过滤；选择器仍用当前快照静态验靶。
              </p>
              <div className="copy-rule-panel-field-title">全局组默认作用域</div>
              <GlobalScopeFields
                value={globalScope}
                onChange={(patch) =>
                  setGlobalScope((current) => ({ ...current, ...patch }))
                }
                idPrefix="global-group"
                onValidityChange={(valid) =>
                  setScopeValidity((current) =>
                    current.__group === valid ? current : { ...current, __group: valid },
                  )
                }
              />
              <label className="copy-rule-panel-field">
                <span><code>disableIfAppGroupMatch</code>（可选）</span>
                <input
                  type="text"
                  value={globalDisableIfAppGroupMatch}
                  placeholder="例如：应用内规则"
                  onChange={(event) => setGlobalDisableIfAppGroupMatch(event.target.value)}
                />
                <small>应用里存在以此开头且未忽略全局匹配的规则组时，本全局组不匹配该应用。</small>
              </label>
            </>
          ) : null}
        </section>
        <section className="copy-rule-panel-section copy-rule-panel-meta" aria-label="规则组信息">
          <div className="copy-rule-panel-section-head">
            <h3>规则组信息</h3>
            <span className="copy-rule-panel-hint">写入 desc / snapshotUrls</span>
          </div>
          <label className="copy-rule-panel-field">
            <span className="copy-rule-panel-field-title">
              规则组名称 name
              <button
                type="button"
                className="copy-rule-panel-link"
                onClick={() => {
                  setGroupNameEdited(false);
                  setGroupNameDraft(autoGroupName);
                }}
              >
                自动生成
              </button>
            </span>
            <input
              value={groupNameDraft}
              placeholder={autoGroupName}
              onChange={(event) => {
                // 用户一旦开始编辑（包括把内容删空），就不再自动回填。
                setGroupNameEdited(true);
                setGroupNameDraft(event.target.value);
              }}
            />
            <small>默认用分类名；可改成更具体的名称。</small>
          </label>
          <label className="copy-rule-panel-field">
            <span className="copy-rule-panel-field-title">
              规则组描述 desc
              <button
                type="button"
                className="copy-rule-panel-link"
                onClick={() => {
                  setGroupDescEdited(false);
                  setGroupDesc(autoGroupDesc);
                }}
              >
                自动生成
              </button>
            </span>
            <input
              value={groupDesc}
              placeholder={autoGroupDesc}
              onChange={(event) => {
                // 删到空也不能再被自动值覆盖，否则会出现“永远删不掉最后一个字”。
                setGroupDescEdited(true);
                setGroupDesc(event.target.value);
              }}
            />
            <small>默认自动生成；不喜欢可以直接改，改过之后不再自动覆盖。</small>
          </label>
          <label className="copy-rule-panel-field">
            <span>快照链接 snapshotUrls</span>
            <textarea
              rows={2}
              value={snapshotUrlsText}
              placeholder={"https://i.gkd.li/i/12345678\n每行一个链接"}
              onChange={(event) => {
                setSnapshotUrlsText(event.target.value);
                writeComposeText(COMPOSE_SNAPSHOT_URLS_KEY, event.target.value);
              }}
            />
            <small>填入后每条规则都会带 snapshotUrls，GKD 里可显示对应快照图片。</small>
          </label>
          <label className="copy-rule-panel-field">
            <span>运行示例 exampleUrls（可选）</span>
            <textarea
              rows={2}
              value={exampleUrlsText}
              placeholder={"https://.../demo.gif\n支持 jpg/png/webp/gif"}
              onChange={(event) => {
                setExampleUrlsText(event.target.value);
                writeComposeText(COMPOSE_EXAMPLE_URLS_KEY, event.target.value);
              }}
            />
          </label>
          <details className="copy-rule-panel-advanced">
            <summary>规则组级高级控制（优先级 / 版本 / 作用域，折叠）</summary>
            <p>这些字段写入规则组本身；留空不会生成对应 JSON 键。</p>
            <AdvancedControlFields
              value={groupAdvanced}
              onChange={(patch) =>
                setGroupAdvanced((current) => ({ ...current, ...patch }))
              }
              idPrefix="group"
              showGroupOnly
              scope={ruleScope}
            />
          </details>
        </section>

          <section className="copy-rule-panel-section" aria-label="步骤列表">
            <div className="copy-rule-panel-section-head">
              <h3>
                {steps.length > 1
                  ? `动作（规则 key 1–${steps.length}）`
                  : "动作（单条规则，自动省略 rule key）"}
                <span className="copy-rule-panel-count">{steps.length}</span>
              </h3>
              <span className="copy-rule-panel-hint">
                同一规则组里的多条 rule，按顺序执行；点击展开编辑
              </span>
            </div>
            {steps.length === 0 ? (
              <p className="copy-rule-panel-empty" role="status">
                当前 0 步：至少需要 1 步才能组装规则。请从下方添加节点或返回步骤。
              </p>
            ) : (
              <ol className="copy-rule-panel-steps">
                {steps.map((step, index) => renderStepItem(step, index))}
              </ol>
            )}
          </section>

          <section className="copy-rule-panel-section" aria-label="添加节点">
            <div className="copy-rule-panel-section-head">
              <h3>多触发（按顺序添加）</h3>
              <button
                type="button"
                className="copy-rule-panel-button primary"
                onClick={openTriggerPicker}
              >
                <Plus size={14} aria-hidden="true" />
                添加触发
              </button>
            </div>
            <p className="copy-rule-panel-hint">
              点「添加触发」搜索并选择可点击节点，新触发会按顺序追加到列表**最下面**；
              每条规则的 activityId 默认当前界面，可单独改。
            </p>
            <button
              type="button"
              className="copy-rule-panel-link"
              onClick={addBackStep}
            >
              高级：添加返回步骤（自动使用根节点 [parent=null]）
            </button>
            <div className="copy-rule-panel-tabs" role="tablist" aria-label="选择节点的方式">
              <button
                type="button"
                role="tab"
                aria-selected={pickerMode === "list"}
                className={"copy-rule-panel-tab" + (pickerMode === "list" ? " active" : "")}
                onClick={() => setPickerMode("list")}
              >
                节点列表
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={pickerMode === "canvas"}
                className={"copy-rule-panel-tab" + (pickerMode === "canvas" ? " active" : "")}
                onClick={() => setPickerMode("canvas")}
              >
                点选截图
              </button>
            </div>

            {pickerMode === "list" ? (
              <>
                <label className="copy-rule-panel-search">
                  <Search size={16} aria-hidden="true" />
                  <input
                    type="search"
                    value={query}
                    placeholder="搜索 text / desc / vid / id / 类名"
                    aria-label="搜索可见节点"
                    onChange={(event) => setQuery(event.target.value)}
                  />
                </label>
                <div className="copy-rule-panel-node-list">
                  {shownNodes.map((node) => (
                    <button
                      key={node.id}
                      type="button"
                      className="copy-rule-panel-node"
                      onClick={() => addNodeStep(node)}
                    >
                      <span className="copy-rule-panel-node-main">
                        <span className="copy-rule-panel-node-title">{nodeLabelText(node)}</span>
                        <span className="copy-rule-panel-node-attrs">
                          {node.attr.text && node.attr.desc ? (
                            <span>desc: {node.attr.desc}</span>
                          ) : null}
                          {node.attr.vid ? <span>vid: {node.attr.vid}</span> : null}
                          {node.attr.id ? <span>id: {node.attr.id}</span> : null}
                          <span>{"#" + node.id}</span>
                        </span>
                      </span>
                      <span className="copy-rule-panel-node-badges">
                        <span className="copy-rule-panel-node-add">
                          <Plus size={12} aria-hidden="true" />
                          加触发
                        </span>
                        {node.attr.clickable ? (
                          <span className="copy-rule-panel-badge clickable">可点击</span>
                        ) : null}
                        {node.attr.longClickable ? (
                          <span className="copy-rule-panel-badge">可长按</span>
                        ) : null}
                        {selectedNodeIds.has(node.id) ? (
                          <span className="copy-rule-panel-badge selected">已选</span>
                        ) : null}
                      </span>
                    </button>
                  ))}
                  {shownNodes.length === 0 ? (
                    <p className="copy-rule-panel-empty">没有匹配的可见节点。</p>
                  ) : null}
                </div>
                <p className="copy-rule-panel-hint">
                  可见节点 {filteredNodes.length} 个
                  {filteredNodes.length > NODE_LIST_LIMIT
                    ? "，仅列出前 " + NODE_LIST_LIMIT + " 个，输入关键词可缩小范围"
                    : ""}
                </p>
              </>
            ) : (
              <>
                {snapshot.screenshotUrl ? (
                  <div className="copy-rule-panel-canvas-scroll">
                    <div
                      className="copy-rule-panel-canvas"
                      role="presentation"
                      onClick={handleCanvasClick}
                    >
                      <img
                        className="copy-rule-panel-canvas-img"
                        src={snapshot.screenshotUrl}
                        alt={(snapshot.appInfo?.name ?? snapshot.appId) + " 快照截图"}
                        draggable={false}
                      />
                      {steps.map((step, index) => {
                        if (step.nodeId === null) return null;
                        const node = snapshot.nodeById.get(step.nodeId);
                        if (!node) return null;
                        const left = Math.min(node.attr.left, node.attr.right);
                        const right = Math.max(node.attr.left, node.attr.right);
                        const top = Math.min(node.attr.top, node.attr.bottom);
                        const bottom = Math.max(node.attr.top, node.attr.bottom);
                        return (
                          <div
                            key={"box-" + step.id}
                            className="copy-rule-panel-canvas-box"
                            style={{
                              left: (left / widthBase) * 100 + "%",
                              top: (top / heightBase) * 100 + "%",
                              width: (Math.max(0, right - left) / widthBase) * 100 + "%",
                              height: (Math.max(0, bottom - top) / heightBase) * 100 + "%",
                            }}
                          >
                            <span>{index + 1}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <p className="copy-rule-panel-empty">当前快照没有截图，请改用节点列表添加。</p>
                )}
                <p className="copy-rule-panel-hint">
                  点击截图任意位置 → 按快照坐标 {snapshot.screenWidth}×{snapshot.screenHeight}{" "}
                  命中节点后加入步骤。
                </p>
                {pickStatus ? (
                  <p className="copy-rule-panel-hint" role="status">
                    {pickStatus}
                  </p>
                ) : null}
              </>
            )}
            <p className="copy-rule-panel-status-line" role="status">
              {addStatus}
            </p>
          </section>

          <section className="copy-rule-panel-section" aria-label="预览">
            <div className="copy-rule-panel-section-head">
              <h3>预览</h3>
              <div className="copy-rule-panel-preview-actions">
                <label className="copy-rule-panel-output-depth">
                  <span>输出层级</span>
                  <select
                    aria-label="复制输出的规则层级"
                    value={outputDepth}
                    onChange={(event) => setOutputDepth(event.target.value as RuleOutputDepth)}
                  >
                    <option value="app">
                      {ruleScope === "global" ? "完整全局规则组" : "应用规则（含包名）"}
                    </option>
                    {ruleScope === "app" ? <option value="group">规则组</option> : null}
                    <option value="rule">单条规则（首条）</option>
                  </select>
                </label>
                <button
                  type="button"
                  className="copy-rule-panel-button"
                  onClick={() => setShowJson((value) => !value)}
                >
                  {showJson ? "收起 JSON5" : "展开 JSON5"}
                </button>
              </div>
            </div>
            <ul className="copy-rule-panel-preview-steps">
              {steps.map((step, index) => {
                const stepResult = stepResultById.get(step.id);
                const hit = stepResult ? composeStepHitCount(stepResult) : null;
                const status = stepResult?.validation?.status;
                return (
                  <li key={step.id} className="copy-rule-panel-preview-step">
                    <span className="copy-rule-panel-preview-index">{index + 1}</span>
                    <span className="copy-rule-panel-preview-label">
                      {step.nodeLabel ?? (step.nodeId === null ? "返回步骤" : "#" + step.nodeId)}
                    </span>
                    <span>命中 {hit === null ? "—" : hit}</span>
                    <span
                      className={"copy-rule-panel-status status-" + (status ?? "unknown")}
                    >
                      {status ? VALIDATION_LABELS[status] ?? status : "未验证"}
                    </span>
                    {stepResult && !stepResult.rule ? (
                      <span className="copy-rule-panel-status status-invalid">无规则</span>
                    ) : null}
                  </li>
                );
              })}
            </ul>
            <div className="copy-rule-panel-issues" role="status">
              <div className="copy-rule-panel-issues-head">
                <span>问题与提示</span>
                <span>{previewIssues.length}</span>
              </div>
              {previewIssues.length === 0 ? (
                <p>未发现字段或选择器问题。</p>
              ) : (
                <ul>
                  {previewIssues.map((issue, index) => (
                    <li key={index}>{issue}</li>
                  ))}
                </ul>
              )}
            </div>
            {showJson ? (
              outputText ? (
                <pre className="copy-rule-panel-json">{outputText}</pre>
              ) : (
                <p className="copy-rule-panel-empty">规则尚未通过校验，没有可复制的 JSON5。</p>
              )
            ) : null}
          </section>
        </div>

        <footer className="copy-rule-panel-footer">
          <span
            className={
              "copy-rule-panel-footer-status" +
              (copyState === "ok" ? " ok" : copyState === "fail" ? " fail" : "")
            }
            role="status"
          >
            {footerStatus}
          </span>
          <div className="copy-rule-panel-actions">
            <button type="button" className="copy-rule-panel-button" onClick={onClose}>
              取消
            </button>
            {onStartTest && draftForTest ? (
              <button
                type="button"
                className="copy-rule-panel-button"
                onClick={() => {
                  if (draftForTest) onStartTest(draftForTest);
                }}
              >
                <Bug size={14} aria-hidden="true" />
                推入测试
              </button>
            ) : null}
            <button
              type="button"
              className={"copy-rule-panel-button primary" + (copyState === "ok" ? " is-copied" : "")}
              disabled={copyDisabled}
              onPointerUp={(event) => {
                if (event.pointerType !== "touch") return;
                lastCopyPointerRef.current = Date.now();
                void handleCopy();
              }}
              onClick={() => {
                // 触摸设备上 pointerup 已经触发复制，忽略紧随其后的 click。
                if (Date.now() - lastCopyPointerRef.current < 600) return;
                void handleCopy();
              }}
            >
              {copyState === "ok" ? (
                <Check size={15} aria-hidden="true" />
              ) : (
                <Copy size={15} aria-hidden="true" />
              )}
              {copyState === "copying" ? "复制中…" : copyState === "ok" ? "已复制" : "复制规则"}
            </button>
          </div>
        </footer>

        {triggerPickerOpen ? (
          <div
            className="copy-rule-panel-trigger-backdrop"
            role="presentation"
            onClick={() => setTriggerPickerOpen(false)}
          >
            <div
              className="copy-rule-panel-trigger"
              role="dialog"
              aria-modal="true"
              aria-label="添加触发"
              onClick={(event) => event.stopPropagation()}
            >
              <div className="copy-rule-panel-trigger-head">
                <div>
                  <h3>添加触发</h3>
                  <p>只列出当前快照里可点击的节点；点选后会在步骤列表最下面追加。</p>
                </div>
                <button
                  type="button"
                  className="copy-rule-panel-close"
                  aria-label="关闭添加触发"
                  onClick={() => setTriggerPickerOpen(false)}
                >
                  <X size={18} aria-hidden="true" />
                </button>
              </div>

              <label className="copy-rule-panel-field">
                <span>活动界面 ID activityIds（可编辑）</span>
                <input
                  value={triggerActivityText}
                  placeholder={snapshot.activityId || "例如：.ui.LauncherUI"}
                  onChange={(event) => setTriggerActivityText(event.target.value)}
                />
                <small>默认填当前界面；可改成其它界面，多个用逗号/换行分隔。</small>
              </label>

              <label className="copy-rule-panel-search">
                <Search size={16} aria-hidden="true" />
                <input
                  type="search"
                  value={triggerQuery}
                  placeholder="搜索 text / desc / vid / id / 类名"
                  aria-label="搜索可点击节点"
                  onChange={(event) => setTriggerQuery(event.target.value)}
                />
              </label>

              {triggerNodeId !== null ? (
                <label className="copy-rule-panel-field">
                  <span>当前选择器（可编辑）</span>
                  <textarea
                    rows={2}
                    value={triggerSelectorText}
                    placeholder="选定节点后自动填入，可直接修改"
                    onChange={(event) => setTriggerSelectorText(event.target.value)}
                  />
                  <small>这里改的选择器会作为该步骤的 matches；留空则按节点自动生成。</small>
                </label>
              ) : null}

              <div className="copy-rule-panel-trigger-list">
                {triggerCandidates.length === 0 ? (
                  <p className="copy-rule-panel-empty">没有匹配的可点击节点。</p>
                ) : (
                  triggerCandidates.map((node) => (
                    <button
                      key={node.id}
                      type="button"
                      className={
                        "copy-rule-panel-trigger-node" +
                        (triggerNodeId === node.id ? " selected" : "")
                      }
                      onClick={() => {
                        setTriggerNodeId(node.id);
                        const preview = buildComposeMatches({
                          snapshot,
                          node,
                          form: "full",
                          contextMode: "target",
                        });
                        setTriggerSelectorText(preview.matches.join("\n"));
                      }}
                    >
                      <span>{nodeLabelText(node)}</span>
                      <small>
                        {"#" + node.id}
                        {node.attr.vid ? " · vid: " + node.attr.vid : ""}
                        {node.attr.id ? " · id: " + node.attr.id : ""}
                      </small>
                    </button>
                  ))
                )}
              </div>



              <div className="copy-rule-panel-trigger-actions">
                <button
                  type="button"
                  className="copy-rule-panel-button"
                  onClick={() => setTriggerPickerOpen(false)}
                >
                  取消
                </button>
                <button
                  type="button"
                  className="copy-rule-panel-button primary"
                  disabled={triggerNodeId === null}
                  onClick={addTriggerFromPicker}
                >
                  <Plus size={14} aria-hidden="true" />
                  添加到第 {steps.length + 1} 步
                </button>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </div>
    </ModalLayer>
  );
}
