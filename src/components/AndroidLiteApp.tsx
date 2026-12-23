/**
 * 安卓版主壳，负责首页和工作区的状态编排与组合。
 * 首页：连接手机 → 勾选快照 → 进入工作区
 * 工作区：截图画布 + 底部 5 个标签页（场景/候选/Prompt/步骤/AI）+ 弹出层（测试管理/session 管理/调试报告）
 * 独立面板已拆至 ./android/；主壳仍保留状态与流程编排，后续继续按职责拆分。
 * @see ScreenshotCanvas 放大镜交互
 * @see deviceApi HTTP 通信
 */
import {
  BookOpen,
  Camera,
  ListChecks,
  Settings,
  } from "lucide-react";



import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  } from "react";
import {
  DEFAULT_RULE_SETTINGS,
  } from "../data/ruleSettings";
import {
  loadCustomScenarios,
  type CustomScenario,
} from "../lib/customScenario";
import {
  resolveAndroidFlowCanvasSnapshots,
  resolveAndroidSnapshotOpenMode,
  } from "../lib/androidLiteFlow";


import { getSnapshotNodeStats } from "../lib/nodeStats";






import {
  type DeviceApiClient,
} from "../lib/deviceApi";

import {
  buildFlowHelpPrompt,
  createFlowAppRuleDraft,
  stringifyFlowRuleDraft,
} from "../lib/flowDraft";
import { buildHelpPrompt } from "../lib/helpPrompt";
import {
  getActiveAiProfile,
  loadAiProfileStore,
  loadAiConfig,
  type AiConnectionStatus,
  type AiModelConfig,
  type AiModelProfileStore,
  type AiRuleCandidate,
  loadConnectionStatus,
  } from "../lib/aiModel";
import {
  buildPresetSwipeDraft,
  evaluateGkdSwipeArg,
  } from "../lib/swipeExpression";
import {
  buildCoordinateEnv,
  resolveSwipeDraftToArg,
} from "../lib/swipeGuardrails";

import { generateRegionSelectorCandidates } from "../lib/regionCandidates";



import {
  loadSnapshotNames,
  snapshotOptionLabel,
  type SnapshotNameMap,
} from "../lib/snapshotNames";
import { readMirroredPref } from "../lib/nativePrefs";

import { validateAiCandidateAgainstSnapshot } from "../lib/selectorMatcher";
import {
  createAppRuleDraft,
  selectFallbackCandidates,
  } from "../lib/ruleDraft";
import {
  createEmptyTestSubscription,
  type TestSubscriptionDraft,
} from "../lib/testSubscription";
import {
  filterAiSessionsByMode,
  type InlineRuleTestingState,
  } from "../lib/inlineRuleTesting";

import {
  getCandidatePrimarySwipeArg,
  } from "../lib/androidLite/candidates";
import {
  loadInlineTestingState,
  loadSnapshotWorkspaceMemory,
  saveInlineTestingState,
  saveSnapshotWorkspaceMemory,
  type SnapshotWorkspaceMemory,
} from "../lib/androidLite/storage";

import {
  controlKeyForPick,
  sessionMatchesCurrentAiContext,
} from "../lib/androidLite/snapshot";
import { nodeLabel } from "../types/gkdSnapshot";
import type {
  DeviceSnapshotSummary,
  NormalizedSnapshotNode,
  NodePickResult,
  ParsedGkdSnapshot,
} from "../types/gkdSnapshot";
import type { FlowRuleStep } from "../types/flowDraft";
import type {
  GkdSwipeArg,
  PromptScenarioInfo,
  RuleSettings,
  SelectorCandidate,
  SelectorValidation,
  SwipeDraftConfig,
} from "../types/ruleDraft";

import {
  draftFromSwipeArg,
  } from "./SwipeTrajectoryBar";











import type { ComposeStep } from "../types/ruleComposer";



import { type SheetSelectHostHandle } from "./SheetSelectHost";








import {
  type AndroidAiConfigDialogHandle,
} from "./AndroidAiConfigDialog";
import {
  closeAllAndroidOverlays,
  dismissPopStateTransientPicker,
  hasActiveAndroidOverlay,
} from "./androidOverlayBack";

import {
  rulePrimarySelectorsForCheck,
  type AiOperation,
  type AiUiMessage,
} from "./AndroidAiShared";

import {
  getResolvedAppearance,
  subscribeAppearance,
  type ResolvedAppearance,
} from "../lib/appearance";
import {
  type Announcement,
  fetchAnnouncement,
  getStoredLastReadId,
  hasUnreadAnnouncement,
  shouldShowAnnouncement,
} from "../lib/announcement";


import type { LibraryTest } from "../types/subscriptionLibrary";

import type { AndroidMainView, AndroidWorkspaceTab } from "./android/workspaceTypes";
import { CUSTOM_SCENARIO_OPTION_ID } from "../lib/androidLite/uiConstants";




import { resolvePromptScenarioInfo } from "./android/PromptPanel";



import { createAndroidLiteActions } from "./android/createAndroidLiteActions";
import { AndroidShellView } from "./AndroidShellView";

const MAIN_NAV_ITEMS: ReadonlyArray<{
  id: "home" | "library" | "tests" | "settings";
  label: string;
  Icon: typeof Camera;
}> = [
  { id: "home", label: "快照", Icon: Camera },
  { id: "library", label: "规则库", Icon: BookOpen },
  { id: "tests", label: "测试", Icon: ListChecks },
  { id: "settings", label: "设置", Icon: Settings },
];

const VIEW_TITLES: Record<Exclude<AndroidMainView, "workspace">, string> = {
  home: "GKD 规则工作室",
  library: "订阅规则库",
  tests: "测试管理",
  settings: "设置",
};

function readBrowserPreviewOptions(): { fixtureUrl: string } {
  return {
    fixtureUrl: import.meta.env.DEV
      ? import.meta.env.VITE_GKD_PREVIEW_FIXTURE?.trim() ?? "" : "",
  };
}

const BROWSER_PREVIEW = readBrowserPreviewOptions();

const MAIN_TRANSIENT_MS = 2500;

export function AndroidLiteApp() {
  const [deviceUrl, setDeviceUrl] = useState(
    () => BROWSER_PREVIEW.fixtureUrl
      || readMirroredPref("gkd-rule-builder-device-url")
      || "",
  );
  const [connectEditorOpen, setConnectEditorOpen] = useState(false);
  const [connectError, setConnectError] = useState("");
  const connectInputRef = useRef<HTMLInputElement | null>(null);
  const [client, setClient] = useState<DeviceApiClient | null>(null);
  const clientRef = useRef<DeviceApiClient | null>(null);
  const connectionAttemptRef = useRef(0);
  const previewAutoConnectRef = useRef(false);
  const [view, setView] = useState<AndroidMainView>("home");
  const viewRef = useRef<AndroidMainView>("home");
  viewRef.current = view;
  const mainScrollRef = useRef<HTMLElement | null>(null);
  const mainViewScrollRef = useRef<Record<Exclude<AndroidMainView, "workspace">, number>>({
    home: 0,
    library: 0,
    tests: 0,
    settings: 0,
  });
  const [appearance, setAppearance] = useState<ResolvedAppearance>(() => getResolvedAppearance());
  const [appearanceSheetOpen, setAppearanceSheetOpen] = useState(false);
  const [sheetSelectOpen, setSheetSelectOpen] = useState(false);
  const sheetSelectRef = useRef<SheetSelectHostHandle | null>(null);
  const [candidateDrawerOpen, setCandidateDrawerOpen] = useState(false);
  const [nodeTreeOpen, setNodeTreeOpen] = useState(false);
  const [snapshotImportOpen, setSnapshotImportOpen] = useState(false);
  const [localSnapshots, setLocalSnapshots] = useState<ParsedGkdSnapshot[]>([]);
  const [localDeleteTarget, setLocalDeleteTarget] =
    useState<ParsedGkdSnapshot | null>(null);
  const [composePanel, setComposePanel] = useState<{
    steps: ComposeStep[];
    note: string;
  } | null>(null);
  const [libraryTests, setLibraryTests] = useState<LibraryTest[]>([]);
  const libraryTestRef = useRef<LibraryTest | null>(null);
  const [snapshots, setSnapshots] = useState<DeviceSnapshotSummary[]>([]);
  const [selectedSnapshotId, setSelectedSnapshotId] = useState("");
  const [selectedSnapshotIds, setSelectedSnapshotIds] = useState<Set<number>>(
    () => new Set(),
  );
  const [snapshot, setSnapshot] = useState<ParsedGkdSnapshot | null>(null);
  const [pickResult, setPickResult] = useState<NodePickResult | null>(null);
  const [ruleSettings, setRuleSettings] = useState<RuleSettings>(
    DEFAULT_RULE_SETTINGS,
  );
  const [scenarioId, setScenarioId] = useState("splash");
  const lastClickScenarioIdRef = useRef("splash");
  const lastSwipeScenarioIdRef = useRef<string | null>(null);
  const [aiSwipeDraftOverride, setAiSwipeDraftOverride] = useState<{
    candidateId: string;
    draft: SwipeDraftConfig;
  } | null>(null);
  const [swipeErrorFocusTick, setSwipeErrorFocusTick] = useState(0);
  const [canvasPickIntent, setCanvasPickIntent] = useState<
    "normal" | "repick" | "addFeature"
  >("normal");
  const [extraFeatureNodeIds, setExtraFeatureNodeIds] = useState<number[]>([]);
  const [customScenarios, setCustomScenarios] = useState<CustomScenario[]>(
    () => loadCustomScenarios(),
  );
  const [customScenarioName, setCustomScenarioName] = useState("");
  const [customScenarioText, setCustomScenarioText] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [openingId, setOpeningId] = useState<number | null>(null);
  const [exportingSnapshotId, setExportingSnapshotId] = useState<number | null>(null);
  const [snapshotNames, setSnapshotNames] = useState<SnapshotNameMap>(loadSnapshotNames);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [deletingSnapshots, setDeletingSnapshots] = useState(false);
  const [redactSnapshot, setRedactSnapshot] = useState<ParsedGkdSnapshot | null>(null);
  const [redactLoading, setRedactLoading] = useState(false);
  const redactRequestSeqRef = useRef(0);
  const [renamingSnapshotId, setRenamingSnapshotId] = useState<number | null>(null);
  const [renameDraft, setRenameDraft] = useState("");
  const [openingFlow, setOpeningFlow] = useState(false);
  const [capabilitiesOpen, setCapabilitiesOpen] = useState(false);
  const [copied, setCopied] = useState<
    "scene" | "rule" | "draft" | "flowDraft" | "flowPrompt" | null
  >(null);
  const [selectedCandidateId, setSelectedCandidateId] = useState<string | null>(
    null,
  );
  const [candidateEdits, setCandidateEdits] = useState<Record<string, SelectorCandidate[]>>({});
  const [editingCandidate, setEditingCandidate] = useState<{
    context: string; candidate: SelectorCandidate;
  } | null>(null);
  const [editingPreview, setEditingPreview] = useState<SelectorCandidate | null>(null);
  const [selectedAiCandidateId, setSelectedAiCandidateId] = useState<
    string | null
  >(null);
  const [activeTab, setActiveTab] = useState<AndroidWorkspaceTab>("scene");
  const [workspaceMode, setWorkspaceMode] = useState<"single" | "flow">("single");
  const [flowName, setFlowName] = useState("多步骤规则");
  const [flowDesc, setFlowDesc] = useState("");
  const [flowSteps, setFlowSteps] = useState<FlowRuleStep[]>([]);
  const [activeFlowStepId, setActiveFlowStepId] = useState<string | null>(null);
  const [testSubscription, setTestSubscription] = useState<TestSubscriptionDraft>(
    createEmptyTestSubscription,
  );
  const [inlineTesting, setInlineTesting] = useState<InlineRuleTestingState>(
    loadInlineTestingState,
  );
  const inlineTestingRef = useRef(inlineTesting);
  const [snapshotMemory, setSnapshotMemory] = useState<
    Record<string, SnapshotWorkspaceMemory>
  >(loadSnapshotWorkspaceMemory);
  const [aiProfileStore, setAiProfileStore] =
    useState<AiModelProfileStore>(loadAiProfileStore);
  const [aiConfig, setAiConfig] = useState<AiModelConfig>(loadAiConfig);
  const [aiConfigOpen, setAiConfigOpen] = useState(false);
  const [aiModelPickerOpen, setAiModelPickerOpen] = useState(false);
  const aiConfigDialogRef = useRef<AndroidAiConfigDialogHandle | null>(null);
  const [aiConnectionStatus, setAiConnectionStatus] =
    useState<AiConnectionStatus>(loadConnectionStatus);
  const [aiCandidates, setAiCandidates] = useState<AiRuleCandidate[]>([]);
  const [activeAiSessionId, setActiveAiSessionId] = useState<string | null>(
    () => loadInlineTestingState().aiSessions[0]?.id ?? null,
  );
  const [aiPendingCount, setAiPendingCount] = useState(0);
  const [aiOperation, setAiOperation] = useState<AiOperation>(null);
  const [aiRequestStartedAt, setAiRequestStartedAt] = useState<number | null>(null);
  const [aiElapsedSeconds, setAiElapsedSeconds] = useState(0);
  const [aiMessage, setAiMessageState] = useState<AiUiMessage | null>(null);
  const [externalAiMessage, setExternalAiMessage] = useState<string | null>(null);
  const [externalAiStaticFailurePrompt, setExternalAiStaticFailurePrompt] = useState<string | null>(null);
  const [aiPasteText, setAiPasteText] = useState("");
  const [aiGeneratedMode, setAiGeneratedMode] = useState<"single" | "flow" | null>(
    null,
  );
  const [externalAiCandidates, setExternalAiCandidates] = useState<
    AiRuleCandidate[]
  >([]);
  const [externalAiMode, setExternalAiMode] = useState<"single" | "flow" | null>(
    null,
  );
  const [externalAiSessionId, setExternalAiSessionId] = useState<string | null>(
    null,
  );
  const [aiDebugLogs, setAiDebugLogs] = useState<string[]>([]);
  const [aiSessionManagerOpen, setAiSessionManagerOpen] = useState(false);
  const [logPageOpen, setLogPageOpen] = useState(false);
  const [testPageOpen, setTestPageOpen] = useState(false);
  const [inlineSyncError, setInlineSyncError] = useState<string | null>(null);
  const [importingItemIds, setImportingItemIds] = useState<Set<string>>(
    () => new Set(),
  );
  const importingItemIdsRef = useRef<Set<string>>(new Set());
  const loadingCountRef = useRef(0);
  const aiRequestSeqRef = useRef(0);

  function beginLoading(): void {
    loadingCountRef.current += 1;
    setLoading(true);
  }

  function endLoading(): void {
    loadingCountRef.current = Math.max(0, loadingCountRef.current - 1);
    if (loadingCountRef.current === 0) {
      setLoading(false);
    }
  }
  const [updatePanelOpen, setUpdatePanelOpen] = useState(false);
  const [announcement, setAnnouncement] = useState<Announcement | null>(null);
  const [announcementModalOpen, setAnnouncementModalOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [hasUnreadAnnouncementDot, setHasUnreadAnnouncementDot] = useState(false);
  const [userFeedback, setUserFeedback] = useState<{
    snapshot: ParsedGkdSnapshot | null;
    snapshotId: number | null;
    snapshotLoading: boolean;
    snapshotError: string;
    ruleText: string;
    errors: string;
    page: string;
  } | null>(null);
  const feedbackSnapshotRequestRef = useRef(0);
  const feedbackSnapshotUrlRef = useRef<string | null>(null);
  const snapshotLoadSeqRef = useRef(0);
  const [flowPreparing, setFlowPreparing] = useState(false);
  const pushedWorkspaceHistoryRef = useRef(false);
  const aiMessageTimerRef = useRef<number | null>(null);
  const mainMessageTimerRef = useRef<number | null>(null);
  const externalAiMessageTimerRef = useRef<number | null>(null);
  const prolongedMainRef = useRef(false);
  const syncQueueRef = useRef<Promise<boolean>>(Promise.resolve(true));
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

  const appActions = createAndroidLiteActions({
    BROWSER_PREVIEW,
    MAIN_TRANSIENT_MS,
    actionMode,
    activeAiSession,
    activeAiSessionId,
    activeFlowSnapshotIndex,
    activeFlowStep,
    activeFlowStepId,
    activeRuleDraft,
    activeSelectedSnapshotIndex,
    activeSwipeDraft,
    activeTriggerNode,
    aiCandidates,
    aiConfig,
    aiConfigDialogRef,
    aiConfigOpen,
    aiGeneratedMode,
    aiLoading,
    aiMessageTimerRef,
    aiPasteText,
    aiProfileStore,
    aiRequestSeqRef,
    aiSessionManagerOpen,
    aiSwipeCandidate,
    announcement,
    announcementModalOpen,
    appearanceSheetOpen,
    beginLoading,
    canGenerateAiRules,
    candidateDrawerOpen,
    candidates,
    canvasPickIntent,
    capabilitiesOpen,
    changeMainView,
    client,
    clientRef,
    composePanel,
    connectInputRef,
    connectionAttemptRef,
    currentAiSessionControlKey,
    currentAiSessionNodeId,
    currentAiSessionSnapshotId,
    customScenarioName,
    customScenarioText,
    customScenarios,
    deleteConfirmOpen,
    deletingSnapshots,
    deviceUrl,
    effectiveRuleSettings,
    endLoading,
    exportingSnapshotId,
    externalAiCandidates,
    externalAiMessageTimerRef,
    externalAiSession,
    externalAiSessionId,
    extraFeatureNodeIds,
    extraFeatureNodes,
    feedbackSnapshotRequestRef,
    feedbackSnapshotUrlRef,
    flowCanvasSnapshots,
    flowDesc,
    flowDraft,
    flowName,
    flowPreparing,
    flowPreview,
    flowSteps,
    generatedCandidates,
    getFlowPrompt,
    getSingleAiPrompt,
    guideOpen,
    importingItemIdsRef,
    inlineSyncError,
    inlineTestingRef,
    lastClickScenarioIdRef,
    lastSwipeScenarioIdRef,
    libraryTestRef,
    localDeleteTarget,
    localSwipeDraft,
    logPageOpen,
    mainMessageTimerRef,
    nodeTreeOpen,
    pickResult,
    prolongedMainRef,
    pushedWorkspaceHistoryRef,
    redactLoading,
    redactRequestSeqRef,
    redactSnapshot,
    renameDraft,
    ruleSettings,
    scenarioId,
    scenarioInfo,
    selectedAiSwipeArg,
    selectedCandidateId,
    selectedSnapshotId,
    selectedSnapshotIds,
    selectedSnapshotList,
    setActiveAiSessionId,
    setActiveFlowStepId,
    setActiveTab,
    setAiCandidates,
    setAiConfig,
    setAiConfigOpen,
    setAiConnectionStatus,
    setAiDebugLogs,
    setAiElapsedSeconds,
    setAiGeneratedMode,
    setAiMessageState,
    setAiModelPickerOpen,
    setAiOperation,
    setAiPasteText,
    setAiPendingCount,
    setAiProfileStore,
    setAiRequestStartedAt,
    setAiSessionManagerOpen,
    setAiSwipeDraftOverride,
    setAnnouncement,
    setAnnouncementModalOpen,
    setAppearanceSheetOpen,
    setCandidateDrawerOpen,
    setCanvasPickIntent,
    setCapabilitiesOpen,
    setClient,
    setComposePanel,
    setConnectEditorOpen,
    setConnectError,
    setCopied,
    setCustomScenarioName,
    setCustomScenarioText,
    setCustomScenarios,
    setDeleteConfirmOpen,
    setDeletingSnapshots,
    setDeviceUrl,
    setEditingCandidate,
    setEditingPreview,
    setExportingSnapshotId,
    setExternalAiCandidates,
    setExternalAiMessage,
    setExternalAiMode,
    setExternalAiSessionId,
    setExternalAiStaticFailurePrompt,
    setExtraFeatureNodeIds,
    setFlowDesc,
    setFlowName,
    setFlowPreparing,
    setFlowSteps,
    setGuideOpen,
    setImportingItemIds,
    setInlineSyncError,
    setInlineTesting,
    setLibraryTests,
    setLocalDeleteTarget,
    setLocalSnapshots,
    setLogPageOpen,
    setMessage,
    setNodeTreeOpen,
    setOpeningFlow,
    setOpeningId,
    setPickResult,
    setRedactLoading,
    setRedactSnapshot,
    setRenameDraft,
    setRenamingSnapshotId,
    setRuleSettings,
    setScenarioId,
    setSelectedAiCandidateId,
    setSelectedCandidateId,
    setSelectedSnapshotId,
    setSelectedSnapshotIds,
    setSnapshot,
    setSnapshotImportOpen,
    setSnapshotMemory,
    setSnapshotNames,
    setSnapshots,
    setSwipeErrorFocusTick,
    setTestPageOpen,
    setTestSubscription,
    setUpdatePanelOpen,
    setUserFeedback,
    setWorkspaceMode,
    sheetSelectRef,
    snapshot,
    snapshotImportOpen,
    snapshotLoadSeqRef,
    snapshotMemory,
    snapshotNames,
    snapshots,
    stepScenarioInfos,
    swipeGuardrailRule,
    syncQueueRef,
    testPageOpen,
    testSubscription,
    updatePanelOpen,
    userFeedback,
    view,
    workspaceMode,
  });
  const {
    connect,


















    resolveSnapshotNodeById,












    clearAllTransientMessages,


    cancelRedactLoading,
    closeRedactSnapshot,
    closeAiConfigDialog,
    backHome,
    releaseFeedbackSnapshotUrl,
    closeUserFeedback,
  } = appActions;

  useEffect(() => {
    setAppearance(getResolvedAppearance());
    return subscribeAppearance(setAppearance);
  }, []);

  useEffect(() => {
    setCanvasPickIntent("normal");
    setExtraFeatureNodeIds([]);
  }, [snapshot?.id]);

  useEffect(() => {
    if (!BROWSER_PREVIEW.fixtureUrl || previewAutoConnectRef.current) return;
    previewAutoConnectRef.current = true;
    void connect();
  }, []);

  function changeMainView(nextView: AndroidMainView): void {
    const currentView = viewRef.current;
    const scroller = mainScrollRef.current;
    if (scroller && currentView !== nextView && currentView !== "workspace") {
      // 主壳是唯一的页面滚动容器；离开主页面时记录它自己的 scrollTop。
      mainViewScrollRef.current[currentView] = Math.max(0, scroller.scrollTop);
    }
    setView(nextView);
  }

  useLayoutEffect(() => {
    // 工作区按快照独立展示，进入时从顶部开始；四个主页面恢复离开前的位置。
    const scroller = mainScrollRef.current;
    if (!scroller) return;
    const nextTop = view === "workspace" ? 0 : mainViewScrollRef.current[view];
    scroller.scrollTop = nextTop;
  }, [view]);

  useEffect(() => {
    function handlePopState(event: PopStateEvent): void {
      if (!pushedWorkspaceHistoryRef.current) return;
      if (event.state?.gkdFeedbackMaskEditorBase) return;
      if (
        dismissPopStateTransientPicker({
          dismissSheetSelect: () => Boolean(sheetSelectRef.current?.dismiss()),
          dismissAiModelPicker: () =>
            Boolean(aiConfigDialogRef.current?.dismissModelPicker()),
        })
      ) {
        window.history.pushState(
          {
            ...(typeof window.history.state === "object" && window.history.state
              ? window.history.state
              : {}),
            gkdRuleBuilderView: viewRef.current,
          },
          "",
          window.location.href,
        );
        pushedWorkspaceHistoryRef.current = true;
        return;
      }
      if (event.state?.gkdRuleBuilderView === "library" && viewRef.current === "library") {
        changeMainView("library");
        return;
      }
      pushedWorkspaceHistoryRef.current = false;
      closeAllAndroidOverlays({
        cancelRedactLoading,
        closeRedactSnapshot,
        closeDeleteConfirm: () => setDeleteConfirmOpen(false),
        closeCapabilities: () => setCapabilitiesOpen(false),
        closeAppearanceSheet: () => setAppearanceSheetOpen(false),
        closeCandidateDrawer: () => setCandidateDrawerOpen(false),
        closeUserFeedback,
        closeTestPage: () => setTestPageOpen(false),
        closeAiSessionManager: () => setAiSessionManagerOpen(false),
        closeLogPage: () => setLogPageOpen(false),
        closeAiConfig: closeAiConfigDialog,
        closeUpdatePanel: () => setUpdatePanelOpen(false),
        closeAnnouncementModal: () => setAnnouncementModalOpen(false),
      });
      changeMainView("home");
      setMessage(null);
    }

    window.addEventListener("popstate", handlePopState);
    return () => {
      window.removeEventListener("popstate", handlePopState);
      clearAllTransientMessages();
    };
  }, []);

  useEffect(() => () => {
    feedbackSnapshotRequestRef.current += 1;
    redactRequestSeqRef.current += 1;
    releaseFeedbackSnapshotUrl();
  }, []);

  useEffect(() => {
    const recoverPointerEvents = () => {
      if (document.body.style.pointerEvents === "none") {
        document.body.style.pointerEvents = "";
      }
      if (document.documentElement.style.pointerEvents === "none") {
        document.documentElement.style.pointerEvents = "";
      }
    };

    recoverPointerEvents();
    const timer = window.setInterval(recoverPointerEvents, 1200);
    window.addEventListener("pointerup", recoverPointerEvents);
    window.addEventListener("touchend", recoverPointerEvents);
    window.addEventListener("touchcancel", recoverPointerEvents);
    window.addEventListener("blur", recoverPointerEvents);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("pointerup", recoverPointerEvents);
      window.removeEventListener("touchend", recoverPointerEvents);
      window.removeEventListener("touchcancel", recoverPointerEvents);
      window.removeEventListener("blur", recoverPointerEvents);
    };
  }, []);

  useEffect(() => {
    if (view === "home" || pushedWorkspaceHistoryRef.current) return;

    window.history.pushState(
      {
        ...(typeof window.history.state === "object" && window.history.state
          ? window.history.state
          : {}),
        gkdRuleBuilderView: view,
      },
      "",
      window.location.href,
    );
    pushedWorkspaceHistoryRef.current = true;
  }, [view]);

  useEffect(() => {
    const hasOverlay = hasActiveAndroidOverlay({
      sheetSelectOpen,
      aiModelPickerOpen,
      redactSnapshot: Boolean(redactSnapshot),
      redactLoading,
      deleteConfirmOpen,
      capabilitiesOpen,
      appearanceSheetOpen,
      candidateDrawerOpen,
      userFeedback: Boolean(userFeedback),
      testPageOpen,
      aiSessionManagerOpen,
      logPageOpen,
      aiConfigOpen,
      updatePanelOpen,
      announcementModalOpen,
    }) || Boolean(guideOpen || composePanel || nodeTreeOpen || snapshotImportOpen || localDeleteTarget);
    window.GkdAndroidBridge?.setBackVisible?.(view !== "home" || hasOverlay);
    window.__GkdAndroidBack = () => backHome();
    return () => {
      window.__GkdAndroidBack = undefined;
      window.GkdAndroidBridge?.setBackVisible?.(false);
    };
  }, [
    view,
    sheetSelectOpen,
    aiModelPickerOpen,
    redactSnapshot,
    redactLoading,
    deleteConfirmOpen,
    deletingSnapshots,
    capabilitiesOpen,
    appearanceSheetOpen,
    candidateDrawerOpen,
    userFeedback,
    testPageOpen,
    aiSessionManagerOpen,
    logPageOpen,
    aiConfigOpen,
    updatePanelOpen,
    announcementModalOpen,
    composePanel,
    nodeTreeOpen,
    snapshotImportOpen,
    localDeleteTarget,
    guideOpen,
  ]);

  useEffect(() => {
    inlineTestingRef.current = inlineTesting;
    saveInlineTestingState(inlineTesting);
  }, [inlineTesting]);

  useEffect(() => {
    saveSnapshotWorkspaceMemory(snapshotMemory);
  }, [snapshotMemory]);

  useEffect(() => {
    if (!activeAiSession) {
      setAiCandidates([]);
      setAiGeneratedMode(null);
      setSelectedAiCandidateId(null);
      return;
    }
    setAiCandidates(activeAiSession.candidates ?? []);
    setAiGeneratedMode(activeAiSession.mode);
  }, [activeAiSession?.id, activeAiSession?.generation]);

  useEffect(() => {
    if (!externalAiSession) {
      setExternalAiCandidates([]);
      setExternalAiMode(null);
      return;
    }
    setExternalAiSessionId(externalAiSession.id);
    setExternalAiCandidates(externalAiSession.candidates ?? []);
    setExternalAiMode(externalAiSession.mode);
  }, [externalAiSession?.id, externalAiSession?.generation]);

  useEffect(() => {
    if (workspaceMode !== "flow" && activeTab === "steps") {
      setActiveTab("prompt");
    }
  }, [workspaceMode, activeTab]);

  // 启动时异步静默拉取软件公告（严格 2.5 秒超时与弱网保护）
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const data = await fetchAnnouncement();
        if (cancelled || !data) return;
        setAnnouncement(data);
        const lastRead = getStoredLastReadId();
        const unread = hasUnreadAnnouncement(data, lastRead);
        setHasUnreadAnnouncementDot(unread);

        if (shouldShowAnnouncement(data, lastRead)) {
          setAnnouncementModalOpen(true);
        }
      } catch {
        // 静默保护，启动绝不报错
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!aiLoading || !aiRequestStartedAt) {
      setAiElapsedSeconds(0);
      return;
    }

    const updateElapsed = () =>
      setAiElapsedSeconds(Math.max(0, Math.floor((Date.now() - aiRequestStartedAt) / 1000)));
    updateElapsed();
    const timer = window.setInterval(updateElapsed, 1000);
    return () => window.clearInterval(timer);
  }, [aiLoading, aiRequestStartedAt]);

  

  const showMainShellNav = view !== "workspace";
  const topBarTitle = view === "workspace" ? "" : VIEW_TITLES[view];
  const homeHasSelectionBar =
    view === "home" && Boolean(client) && selectedSnapshotIds.size > 0;
  const homeOpenMode = resolveAndroidSnapshotOpenMode(selectedSnapshotIds);
  const gkdVersionName = client?.serverInfo.gkdAppInfo?.versionName;
  const workspaceNodeStats = view === "workspace" && snapshot
    ? getSnapshotNodeStats(snapshot)
    : null;

    return (
    <AndroidShellView
      {...{
        actions: appActions,
        MAIN_NAV_ITEMS,
        actionMode,
        activeAiProfile,
        activeAiSession,
        activeFlowSnapshotIndex,
        activeFlowStep,
        activeFlowStepId,
        activeRuleDraft,
        activeRuleValidation,
        activeSelectedSnapshotIndex,
        activeSwipeArg,
        activeSwipeDraft,
        activeTab,
        activeTestingCount,
        activeTriggerNode,
        aiCandidates,
        aiConfig,
        aiConfigDialogRef,
        aiConfigOpen,
        aiConnectionStatus,
        aiDebugLogs,
        aiElapsedSeconds,
        aiGeneratedMode,
        aiLoading,
        aiMessage,
        aiOperation,
        aiPasteText,
        aiProfileStore,
        aiSessionManagerOpen,
        aiSwipeCandidate,
        aiValidation,
        allModeAiSessions,
        announcement,
        announcementModalOpen,
        appearance,
        appearanceSheetOpen,
        canGenerateAiRules,
        candidateContext,
        candidateDrawerOpen,
        candidates,
        canvasPickIntent,
        capabilitiesOpen,
        client,
        composePanel,
        connectEditorOpen,
        connectError,
        connectInputRef,
        copied,
        currentEditorCandidate,
        customScenarioEditorOpen,
        customScenarioName,
        customScenarioText,
        customScenarios,
        deleteConfirmOpen,
        deletingSnapshots,
        deviceUrl,
        effectiveRuleSettings,
        effectiveScenarioId,
        exportingSnapshotId,
        externalAiCandidates,
        externalAiMessage,
        externalAiMode,
        externalAiSession,
        externalAiStaticFailurePrompt,
        extraFeatureChipItems,
        extraFeatureNodes,
        feedbackSnapshotOptions,
        flowCanvasSnapshots,
        flowDesc,
        flowDraft,
        flowName,
        flowPreparing,
        flowPreview,
        flowSteps,
        gkdVersionName,
        guideOpen,
        hasUnreadAnnouncementDot,
        homeHasSelectionBar,
        homeOpenMode,
        importingItemIds,
        inlineSyncError,
        inlineTesting,
        inlineTestingRef,
        libraryTests,
        loading,
        localDeleteTarget,
        localSnapshots,
        logPageOpen,
        mainScrollRef,
        message,
        nodeTreeOpen,
        openingFlow,
        openingId,
        pickResult,
        redactLoading,
        redactSnapshot,
        renameDraft,
        renamingSnapshotId,
        selectedAiCandidateId,
        selectedCandidate,
        selectedSnapshotIds,
        selectedSnapshotList,
        setActiveTab,
        setAiConfigOpen,
        setAiDebugLogs,
        setAiModelPickerOpen,
        setAiPasteText,
        setAiSessionManagerOpen,
        setAnnouncementModalOpen,
        setAppearanceSheetOpen,
        setCandidateDrawerOpen,
        setCandidateEdits,
        setCanvasPickIntent,
        setCapabilitiesOpen,
        setComposePanel,
        setConnectEditorOpen,
        setConnectError,
        setCustomScenarioName,
        setCustomScenarioText,
        setDeleteConfirmOpen,
        setDeviceUrl,
        setEditingCandidate,
        setEditingPreview,
        setExternalAiStaticFailurePrompt,
        setFlowDesc,
        setFlowName,
        setGuideOpen,
        setHasUnreadAnnouncementDot,
        setLocalDeleteTarget,
        setLogPageOpen,
        setMessage,
        setNodeTreeOpen,
        setRenameDraft,
        setSelectedAiCandidateId,
        setSelectedCandidateId,
        setSelectedSnapshotIds,
        setSheetSelectOpen,
        setSnapshotImportOpen,
        setTestPageOpen,
        setUpdatePanelOpen,
        setWorkspaceMode,
        sheetSelectRef,
        showMainShellNav,
        showSwipeUi,
        snapshot,
        snapshotImportOpen,
        snapshotNames,
        snapshots,
        swipeErrorFocusTick,
        swipeEvaluation,
        swipeGuardrailRule,
        swipeTriggerSummary,
        testPageOpen,
        testSubscription,
        topBarTitle,
        updatePanelOpen,
        userFeedback,
        view,
        visibleAiSessions,
        workspaceMode,
        workspaceNodeStats,
      }}
    />
  );
}
