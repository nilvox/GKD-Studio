import type { AndroidLiteActions } from "./android/actionContracts";
import type { ActionScope } from "./android/actionScopeTypes";

/**
 * 安卓版主壳，负责首页和工作区的状态编排与组合。
 * 首页：连接手机 → 勾选快照 → 进入工作区
 * 工作区：截图画布 + 底部 5 个标签页（场景/候选/Prompt/步骤/AI）+ 弹出层（测试管理/session 管理/调试报告）
 * 独立面板已拆至 ./android/；主壳仍保留状态与流程编排，后续继续按职责拆分。
 * @see ScreenshotCanvas 放大镜交互
 * @see deviceApi HTTP 通信
 */
import {
  Camera,
  ChevronLeft,
  Copy,
  FileArchive,
  Layers,
  ListChecks,
  Loader2,
  Megaphone,
  RefreshCw,
  ScanLine,
  Smartphone,
  Trash2,
  Wifi,
  WifiOff,
  X,
} from "lucide-react";








import {
  type CustomScenario,
} from "../lib/customScenario";








import { copyTextToClipboard } from "../lib/clipboard";

import { APP_REPO_URL } from "../data/appMeta";

import { openExternalUrl } from "../lib/externalLinks";

import { redactSecrets } from "../lib/secretRedaction";

import {
  clearDebugLog,
  exportDebugReport,
  flushToAdbHelper,
  } from "../lib/debugLog";

import {
  type DeviceApiClient,
} from "../lib/deviceApi";

import {
  getGkdChannel,
  } from "../lib/gkdTarget";





import {
  type AiConnectionStatus,
  type AiModelConfig,
  type AiModelProfileStore,
  type AiRuleCandidate,
  } from "../lib/aiModel";











import {
  snapshotOptionLabel,
  type SnapshotNameMap,
} from "../lib/snapshotNames";








import {
  type TestSubscriptionDraft,
} from "../lib/testSubscription";

import {
  type InlineRuleTestingState,
  } from "../lib/inlineRuleTesting";







import {
  controlKeyForPick,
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
  RuleSettings,
  SelectorCandidate,
  SelectorValidation,
  } from "../types/ruleDraft";

import { ScreenshotCanvas } from "./ScreenshotCanvas";

import {
  SwipeTrajectoryBar,
  } from "./SwipeTrajectoryBar";

import { RulePreviewPanel } from "./RulePreviewPanel";

import { NodeSelectionPanel } from "./NodeSelectionPanel";

import { ConditionEditor } from "./ConditionEditor";

import AndroidUpdatePanel from "./AndroidUpdatePanel";

import AnnouncementModal from "./AnnouncementModal";

import { SubscriptionLibrary } from "./SubscriptionLibrary";

import { UserFeedbackPanel } from "./UserFeedbackPanel";

import { AppearanceSheet } from "./AppearanceSheet";

import { CandidateDrawer } from "./CandidateDrawer";

import { CopyRulePanel } from "./CopyRulePanel";




import type { ComposeStep } from "../types/ruleComposer";

import { NodeTreePicker } from "./NodeTreePicker";

import { NodeInspectorBar } from "./NodeInspectorBar";

import { SnapshotImportDialog } from "./SnapshotImportDialog";

import { SheetSelectHost } from "./SheetSelectHost";

import { SnapshotSelectionBar } from "./SnapshotSelectionBar";

import { ScreenshotRedactDialog } from "./ScreenshotRedactDialog";

import { ModalLayer } from "./ModalLayer";

import { SettingsTabView } from "./SettingsTabView";

import { AndroidLogPage } from "./android/AndroidLogPage";

import { AndroidTestPage } from "./android/AndroidTestPage";


import { UsageGuideSheet } from "./android/UsageGuideSheet";

import {
  AndroidAiConfigDialog,
  } from "./AndroidAiConfigDialog";



import {
  AndroidAiPanel,
} from "./AndroidAiPanel";

import {
  type AiOperation,
  type AiUiMessage,
} from "./AndroidAiShared";


import {
  setFontScale,
  type ResolvedAppearance,
} from "../lib/appearance";

import {
  type Announcement,
  } from "../lib/announcement";



import type { LibraryTest } from "../types/subscriptionLibrary";


import type { AndroidMainView, AndroidWorkspaceTab } from "./android/workspaceTypes";

import { ARCHIVED_RELEASE_UI } from "../lib/androidLite/uiConstants";

import { AndroidWorkspaceTabs } from "./android/WorkspaceTabs";

import { AndroidFlowCanvasNav, AndroidFlowStepRail } from "./android/FlowWorkspace";

import { AndroidScenePanel } from "./android/ScenePanel";

import { AndroidAiSessionManagerPage } from "./android/AiSessionManagerPage";

import { AndroidPromptPanel } from "./android/PromptPanel";

import { AndroidSnapshotChooser } from "./android/SnapshotChooser";

import { AndroidFlowEditor } from "./android/FlowEditor";

import { CandidateSummary } from "./android/CandidateSummary";



export interface AndroidShellViewProps {
  actions: AndroidLiteActions;
  actionMode: "click" | "swipe";
  activeAiProfile: import("../lib/aiModel").AiModelProfile | null;
  activeAiSession: import("../lib/inlineRuleTesting").InlineAiSession | null;
  activeFlowSnapshotIndex: number;
  activeFlowStep: FlowRuleStep | null;
  activeFlowStepId: string | null;
  activeRuleDraft: import("../types/ruleDraft").AppRuleDraft | null;
  activeRuleValidation: SelectorValidation | null;
  activeSelectedSnapshotIndex: number;
  activeSwipeArg: GkdSwipeArg | null;
  activeSwipeDraft: ActionScope["activeSwipeDraft"];
  activeTab: AndroidWorkspaceTab;
  activeTestingCount: number;
  activeTriggerNode: ActionScope["activeTriggerNode"];
  aiCandidates: AiRuleCandidate[];
  aiConfig: AiModelConfig;
  aiConfigDialogRef: ActionScope["aiConfigDialogRef"];
  aiConfigOpen: boolean;
  aiConnectionStatus: AiConnectionStatus;
  aiDebugLogs: string[];
  aiElapsedSeconds: number;
  aiGeneratedMode: "single" | "flow" | null;
  aiLoading: boolean;
  aiMessage: AiUiMessage | null;
  aiOperation: AiOperation;
  aiPasteText: string;
  aiProfileStore: AiModelProfileStore;
  aiSessionManagerOpen: boolean;
  aiSwipeCandidate: AiRuleCandidate | null;
  aiValidation: SelectorValidation | null;
  allModeAiSessions: import("../lib/inlineRuleTesting").InlineAiSession[];
  announcement: Announcement | null;
  announcementModalOpen: boolean;
  appearance: ResolvedAppearance;
  appearanceSheetOpen: boolean;
  candidateContext: string;
  candidateDrawerOpen: boolean;
  candidates: SelectorCandidate[];
  canGenerateAiRules: boolean;
  canvasPickIntent: "normal" | "repick" | "addFeature";
  capabilitiesOpen: boolean;
  client: DeviceApiClient | null;
  composePanel: { steps: ComposeStep[]; note: string; } | null;
  connectEditorOpen: boolean;
  connectError: string;
  connectInputRef: import("react").RefObject<HTMLInputElement | null>;
  copied: "scene" | "rule" | "draft" | "flowDraft" | "flowPrompt" | null;
  currentEditorCandidate: SelectorCandidate | null;
  customScenarioEditorOpen: boolean;
  customScenarioName: string;
  customScenarios: CustomScenario[];
  customScenarioText: string;
  deleteConfirmOpen: boolean;
  deletingSnapshots: boolean;
  deviceUrl: string;
  effectiveRuleSettings: RuleSettings;
  effectiveScenarioId: string;
  exportingSnapshotId: number | null;
  externalAiCandidates: AiRuleCandidate[];
  externalAiMessage: string | null;
  externalAiMode: "single" | "flow" | null;
  externalAiSession: import("../lib/inlineRuleTesting").InlineAiSession | null;
  externalAiStaticFailurePrompt: string | null;
  extraFeatureChipItems: { id: number; label: string; }[];
  extraFeatureNodes: NormalizedSnapshotNode[];
  feedbackSnapshotOptions: { id: number; label: string; }[];
  flowCanvasSnapshots: DeviceSnapshotSummary[] | ParsedGkdSnapshot[];
  flowDesc: string;
  flowDraft: import("../types/ruleDraft").AppRuleDraft | null;
  flowName: string;
  flowPreparing: boolean;
  flowPreview: string;
  flowSteps: FlowRuleStep[];
  gkdVersionName: string | undefined;
  guideOpen: boolean;
  hasUnreadAnnouncementDot: boolean;
  homeHasSelectionBar: boolean;
  homeOpenMode: import("../lib/androidLiteFlow").AndroidSnapshotOpenMode;
  importingItemIds: Set<string>;
  inlineSyncError: string | null;
  inlineTesting: InlineRuleTestingState;
  inlineTestingRef: import("react").RefObject<InlineRuleTestingState>;
  libraryTests: LibraryTest[];
  loading: boolean;
  localDeleteTarget: ParsedGkdSnapshot | null;
  localSnapshots: ParsedGkdSnapshot[];
  logPageOpen: boolean;
  MAIN_NAV_ITEMS: readonly { id: "home" | "library" | "tests" | "settings"; label: string; Icon: typeof Camera; }[];
  mainScrollRef: import("react").RefObject<HTMLElement | null>;
  message: string | null;
  nodeTreeOpen: boolean;
  openingFlow: boolean;
  openingId: number | null;
  pickResult: NodePickResult | null;
  redactLoading: boolean;
  redactSnapshot: ParsedGkdSnapshot | null;
  renameDraft: string;
  renamingSnapshotId: number | null;
  selectedAiCandidateId: string | null;
  selectedCandidate: SelectorCandidate | null;
  selectedSnapshotIds: Set<number>;
  selectedSnapshotList: DeviceSnapshotSummary[];
  setActiveTab: import("react").Dispatch<import("react").SetStateAction<AndroidWorkspaceTab>>;
  setAiConfigOpen: import("react").Dispatch<import("react").SetStateAction<boolean>>;
  setAiDebugLogs: import("react").Dispatch<import("react").SetStateAction<string[]>>;
  setAiModelPickerOpen: import("react").Dispatch<import("react").SetStateAction<boolean>>;
  setAiPasteText: import("react").Dispatch<import("react").SetStateAction<string>>;
  setAiSessionManagerOpen: import("react").Dispatch<import("react").SetStateAction<boolean>>;
  setAnnouncementModalOpen: import("react").Dispatch<import("react").SetStateAction<boolean>>;
  setAppearanceSheetOpen: import("react").Dispatch<import("react").SetStateAction<boolean>>;
  setCandidateDrawerOpen: import("react").Dispatch<import("react").SetStateAction<boolean>>;
  setCandidateEdits: import("react").Dispatch<import("react").SetStateAction<Record<string, SelectorCandidate[]>>>;
  setCanvasPickIntent: import("react").Dispatch<import("react").SetStateAction<"normal" | "repick" | "addFeature">>;
  setCapabilitiesOpen: import("react").Dispatch<import("react").SetStateAction<boolean>>;
  setComposePanel: import("react").Dispatch<import("react").SetStateAction<{ steps: ComposeStep[]; note: string; } | null>>;
  setConnectEditorOpen: import("react").Dispatch<import("react").SetStateAction<boolean>>;
  setConnectError: import("react").Dispatch<import("react").SetStateAction<string>>;
  setCustomScenarioName: import("react").Dispatch<import("react").SetStateAction<string>>;
  setCustomScenarioText: import("react").Dispatch<import("react").SetStateAction<string>>;
  setDeleteConfirmOpen: import("react").Dispatch<import("react").SetStateAction<boolean>>;
  setDeviceUrl: import("react").Dispatch<import("react").SetStateAction<string>>;
  setEditingCandidate: import("react").Dispatch<import("react").SetStateAction<{ context: string; candidate: SelectorCandidate; } | null>>;
  setEditingPreview: import("react").Dispatch<import("react").SetStateAction<SelectorCandidate | null>>;
  setExternalAiStaticFailurePrompt: import("react").Dispatch<import("react").SetStateAction<string | null>>;
  setFlowDesc: import("react").Dispatch<import("react").SetStateAction<string>>;
  setFlowName: import("react").Dispatch<import("react").SetStateAction<string>>;
  setGuideOpen: import("react").Dispatch<import("react").SetStateAction<boolean>>;
  setHasUnreadAnnouncementDot: import("react").Dispatch<import("react").SetStateAction<boolean>>;
  setLocalDeleteTarget: import("react").Dispatch<import("react").SetStateAction<ParsedGkdSnapshot | null>>;
  setLogPageOpen: import("react").Dispatch<import("react").SetStateAction<boolean>>;
  setMessage: import("react").Dispatch<import("react").SetStateAction<string | null>>;
  setNodeTreeOpen: import("react").Dispatch<import("react").SetStateAction<boolean>>;
  setRenameDraft: import("react").Dispatch<import("react").SetStateAction<string>>;
  setSelectedAiCandidateId: import("react").Dispatch<import("react").SetStateAction<string | null>>;
  setSelectedCandidateId: import("react").Dispatch<import("react").SetStateAction<string | null>>;
  setSelectedSnapshotIds: import("react").Dispatch<import("react").SetStateAction<Set<number>>>;
  setSheetSelectOpen: import("react").Dispatch<import("react").SetStateAction<boolean>>;
  setSnapshotImportOpen: import("react").Dispatch<import("react").SetStateAction<boolean>>;
  setTestPageOpen: import("react").Dispatch<import("react").SetStateAction<boolean>>;
  setUpdatePanelOpen: import("react").Dispatch<import("react").SetStateAction<boolean>>;
  setWorkspaceMode: import("react").Dispatch<import("react").SetStateAction<"single" | "flow">>;
  sheetSelectRef: ActionScope["sheetSelectRef"];
  showMainShellNav: boolean;
  showSwipeUi: boolean;
  snapshot: ParsedGkdSnapshot | null;
  snapshotImportOpen: boolean;
  snapshotNames: SnapshotNameMap;
  snapshots: DeviceSnapshotSummary[];
  swipeErrorFocusTick: number;
  swipeEvaluation: import("../lib/swipeExpression").GkdSwipeEvaluation | null;
  swipeGuardrailRule: { activityIds: string | undefined; matchTime: number | undefined; actionMaximum: number | undefined; actionCd: number | undefined; matches: string[]; };
  swipeTriggerSummary: string;
  testPageOpen: boolean;
  testSubscription: TestSubscriptionDraft;
  topBarTitle: string;
  updatePanelOpen: boolean;
  userFeedback: { snapshot: ParsedGkdSnapshot | null; snapshotId: number | null; snapshotLoading: boolean; snapshotError: string; ruleText: string; errors: string; page: string; } | null;
  view: AndroidMainView;
  visibleAiSessions: import("../lib/inlineRuleTesting").InlineAiSession[];
  workspaceMode: "single" | "flow";
  workspaceNodeStats: import("../lib/nodeStats").SnapshotNodeStats | null;
}

export function AndroidShellView(props: AndroidShellViewProps) {
  const {
    actions, MAIN_NAV_ITEMS, actionMode, activeAiProfile, activeAiSession, activeFlowSnapshotIndex, activeFlowStep, activeFlowStepId, activeRuleDraft, activeRuleValidation, activeSelectedSnapshotIndex, activeSwipeArg, activeSwipeDraft, activeTab, activeTestingCount, activeTriggerNode, aiCandidates, aiConfig, aiConfigDialogRef, aiConfigOpen, aiConnectionStatus, aiDebugLogs, aiElapsedSeconds, aiGeneratedMode, aiLoading, aiMessage, aiOperation, aiPasteText, aiProfileStore, aiSessionManagerOpen, aiSwipeCandidate, aiValidation, allModeAiSessions, announcement, announcementModalOpen, appearance, appearanceSheetOpen, canGenerateAiRules, candidateContext, candidateDrawerOpen, candidates, canvasPickIntent, capabilitiesOpen, client, composePanel, connectEditorOpen, connectError, connectInputRef, copied, currentEditorCandidate, customScenarioEditorOpen, customScenarioName, customScenarioText, customScenarios, deleteConfirmOpen, deletingSnapshots, deviceUrl, effectiveRuleSettings, effectiveScenarioId, exportingSnapshotId, externalAiCandidates, externalAiMessage, externalAiMode, externalAiSession, externalAiStaticFailurePrompt, extraFeatureChipItems, extraFeatureNodes, feedbackSnapshotOptions, flowCanvasSnapshots, flowDesc, flowDraft, flowName, flowPreparing, flowPreview, flowSteps, gkdVersionName, guideOpen, hasUnreadAnnouncementDot, homeHasSelectionBar, homeOpenMode, importingItemIds, inlineSyncError, inlineTesting, inlineTestingRef, libraryTests, loading, localDeleteTarget, localSnapshots, logPageOpen, mainScrollRef, message, nodeTreeOpen, openingFlow, openingId, pickResult, redactLoading, redactSnapshot, renameDraft, renamingSnapshotId, selectedAiCandidateId, selectedCandidate, selectedSnapshotIds, selectedSnapshotList, setActiveTab, setAiConfigOpen, setAiDebugLogs, setAiModelPickerOpen, setAiPasteText, setAiSessionManagerOpen, setAnnouncementModalOpen, setAppearanceSheetOpen, setCandidateDrawerOpen, setCandidateEdits, setCanvasPickIntent, setCapabilitiesOpen, setComposePanel, setConnectEditorOpen, setConnectError, setCustomScenarioName, setCustomScenarioText, setDeleteConfirmOpen, setDeviceUrl, setEditingCandidate, setEditingPreview, setExternalAiStaticFailurePrompt, setFlowDesc, setFlowName, setGuideOpen, setHasUnreadAnnouncementDot, setLocalDeleteTarget, setLogPageOpen, setMessage, setNodeTreeOpen, setRenameDraft, setSelectedAiCandidateId, setSelectedCandidateId, setSelectedSnapshotIds, setSheetSelectOpen, setSnapshotImportOpen, setTestPageOpen, setUpdatePanelOpen, setWorkspaceMode, sheetSelectRef, showMainShellNav, showSwipeUi, snapshot, snapshotImportOpen, snapshotNames, snapshots, swipeErrorFocusTick, swipeEvaluation, swipeGuardrailRule, swipeTriggerSummary, testPageOpen, testSubscription, topBarTitle, updatePanelOpen, userFeedback, view, visibleAiSessions, workspaceMode, workspaceNodeStats
  } = props;
  const {
    addAiCandidateToTestZone, addCurrentSnapshotToFlow, addExternalAiCandidateToTestZone, backHome, cancelRenameSnapshot, clearAiMessage, clearCurrentAiConfigLocal, clearFinishedInlineTests, closeAiConfigDialog, closeRedactSnapshot, closeUserFeedback, collectAiLogSecrets, commitRenameSnapshot, confirmDeleteSelectedSnapshots, connect, copyAiFeedbackPrompt, copyCurrentSwipeRule, copyFlowDraft, copyFlowPrompt, copyRulePrompt, copyScenePrompt, createNewAiSession, deleteAiProfileLocal, deleteCustomScenario, deleteInlineTestRecord, deleteLocalSnapshot, dismissMainMessage, endAllActiveInlineTests, endInlineTest, exportSnapshotFromHome, finishLibraryTest, generateAiRules, handleAiCandidateSelect, handleCandidateSelect, handleImportedSnapshots, handlePointSelected, handleRemoveExtraFeature, handleRestoreAiSwipe, handleStepScenarioChange, handleSwipeDraftChange, handleSwipePixelsChange, importCustomScenario, importInlineItem, importPastedAiResult, markInlineTestResult, navigateMainTab, openAnnouncementPanel, openComposePanel, openRedactSelectedSnapshot, openSelectedSnapshots, openSnapshot, openUserFeedback, prolongMainMessage, refreshSnapshots, removeAiSession, removeFlowStep, renameSingleSelectedSnapshot, reorderFlowStep, restartInlineTest, revealSelectedSnapshotCanvas, saveAiProfileLocal, selectAdjacentFlowSnapshot, selectAdjacentSingleSnapshot, selectAiProfileLocal, selectAiSession, selectFeedbackSnapshot, selectFlowStep, selectScenario, sendAiFeedback, setAiErrorMessage, showAiTransient, showExternalAiTransient, showMainTransient, startCandidateInlineTest, startFlowInlineTest, startLibraryTest, startRenameSnapshot, switchActionMode, switchToFlowMode, syncActiveFlowStep, syncInlineTestsToGkd, testAiConfigLocal, toggleSnapshotSelection, updateFlowStep, validateCurrentSwipeDraftBeforeAction, validateSwipeDraftForApp
  } = actions;

  return (
(
    <main
      ref={mainScrollRef}
      className={[
        "android-shell",
        view === "workspace" ? "android-workspace-shell" : "gkd-shell-has-nav",
        homeHasSelectionBar ? "gkd-has-selection-bar" : "",
      ]
        .filter(Boolean)
        .join(" ")}
    >
      {showMainShellNav && (
        <header className="android-header">
          <div className="android-title-row">
            <div className="android-brand-mark" aria-hidden="true">
              <span>G</span>
            </div>
            <h1 className="gkd-topbar-title">{topBarTitle}</h1>
          </div>
          <div className="android-header-actions">
            <button
              aria-label={client ? `GKD 已连接${gkdVersionName ? ` ${gkdVersionName}` : ""}` : "GKD 未连接"}
              className={`gkd-conn-pill ${client ? "connected" : "disconnected"}`}
              title={client ? `${client.origin}${gkdVersionName ? ` · GKD ${gkdVersionName}` : ""}` : "点击前往首页连接 GKD"}
              type="button"
              onClick={() => {
                if (view !== "home") {
                  navigateMainTab("home");
                }
                if (!client) {
                  window.requestAnimationFrame(() => connectInputRef.current?.focus());
                } else {
                  setConnectEditorOpen((open) => !open);
                }
              }}
            >
              <span className="gkd-conn-dot" aria-hidden="true" />
              {client ? <Wifi size={13} /> : <WifiOff size={13} />}
              <span>{client ? (gkdVersionName ? `GKD ${gkdVersionName}` : "已连接") : "未连接"}</span>
            </button>
            <button
              aria-label="使用说明"
              className="gkd-guide-button"
              type="button"
              title="使用说明"
              onClick={() => setGuideOpen(true)}
            >
              使用说明
            </button>
            <button
              aria-label="软件公告"
              className="android-icon-button announcement-header-button"
              type="button"
              title="软件公告"
              onClick={openAnnouncementPanel}
            >
              <Megaphone size={17} />
              {hasUnreadAnnouncementDot && <span className="announcement-unread-dot" />}
            </button>
          </div>
        </header>
      )}
      {message && (
        <div aria-live="polite" className="android-message android-main-toast" role="status">
          <button
            aria-label="延长显示这条提示"
            className="android-main-toast-body"
            type="button"
            onClick={prolongMainMessage}
          >
            {message}
          </button>
          <button
            aria-label="关闭提示"
            className="android-main-toast-close"
            type="button"
            onClick={dismissMainMessage}
          >
            <X size={15} />
          </button>
        </div>
      )}
      {view === "home" && (
        <section className="android-home">
          {client ? (
            <div className="gkd-connect-strip-card">
              <div className="gkd-connect-strip">
                <div className="gkd-connect-meta">
                  <span className="gkd-connect-badge" aria-hidden="true">
                    <Smartphone size={17} />
                  </span>
                  <div className="gkd-connect-text">
                    <strong className="gkd-connect-url">{client.origin}</strong>
                    <span className="gkd-connect-sub">
                      {gkdVersionName ? `官方 GKD ${gkdVersionName}` : "GKD HTTP 服务"} · {snapshots.length} 条快照
                    </span>
                  </div>
                </div>
                <button
                  aria-expanded={connectEditorOpen}
                  className="android-button gkd-connect-toggle"
                  disabled={loading}
                  type="button"
                  onClick={() => {
                    setConnectEditorOpen((open) => !open);
                    setConnectError("");
                  }}
                >
                  {connectEditorOpen ? "收起" : "重连/切换"}
                </button>
              </div>
              {connectEditorOpen && (
                <form
                  className="gkd-connect-edit-form"
                  noValidate
                  onSubmit={(event) => {
                    event.preventDefault();
                    void connect();
                  }}
                >
                  <label className="gkd-field-label" htmlFor="gkd-device-url-input">
                    设备 HTTP 地址（必填）
                  </label>
                  <div className="android-device-form">
                    <input
                      id="gkd-device-url-input"
                      ref={connectInputRef}
                      aria-describedby={connectError ? "gkd-device-url-error" : undefined}
                      aria-invalid={Boolean(connectError)}
                      className="android-input"
                      placeholder="例如 127.0.0.1:8888 或 192.168.1.23:8888"
                      required
                      value={deviceUrl}
                      onChange={(event) => {
                        setDeviceUrl(event.target.value);
                        if (connectError) setConnectError("");
                      }}
                    />
                    <button
                      className="android-button android-button-primary"
                      disabled={loading}
                      type="submit"
                    >
                      <RefreshCw size={15} />
                      重连
                    </button>
                  </div>
                  {connectError && (
                    <span id="gkd-device-url-error" className="gkd-field-error" role="alert">
                      {connectError}
                    </span>
                  )}
                </form>
              )}
            </div>
          ) : (
            <form
              className="android-card android-connect-card"
              noValidate
              onSubmit={(event) => {
                event.preventDefault();
                void connect();
              }}
            >
              <div className="android-section-title">
                <h2>连接 GKD 服务</h2>
              </div>
              <label className="gkd-field-label" htmlFor="gkd-device-url-input">
                设备 HTTP 地址（必填）
              </label>
              <div className="android-device-form">
                <input
                  id="gkd-device-url-input"
                  ref={connectInputRef}
                  aria-describedby={connectError ? "gkd-device-url-error" : undefined}
                  aria-invalid={Boolean(connectError)}
                  className="android-input"
                  placeholder="例如 127.0.0.1:8888 或 192.168.1.23:8888"
                  required
                  value={deviceUrl}
                  onChange={(event) => {
                    setDeviceUrl(event.target.value);
                    if (connectError) setConnectError("");
                  }}
                />
                <button
                  className="android-button android-button-primary"
                  disabled={loading}
                  type="submit"
                >
                  <Smartphone size={16} />
                  {loading ? "连接中…" : "连接"}
                </button>
              </div>
              {connectError && (
                <span id="gkd-device-url-error" className="gkd-field-error" role="alert">
                  {connectError}
                </span>
              )}
            </form>
          )}
          <div className="android-card snapshot-import-card">
            <div className="gkd-chooser-head">
              <div className="android-section-title">
                <h2>导入快照</h2>
              </div>
              <button
                className="android-button android-button-primary"
                type="button"
                onClick={() => setSnapshotImportOpen(true)}
              >
                <FileArchive size={14} />
                链接 / ZIP 导入
              </button>
            </div>
            <p className="snapshot-import-card-hint">
              可粘贴 GKD 分享链接，或选择本地 snapshot.zip；不连接设备也能用。
            </p>
            {localSnapshots.length > 0 && (
              <div className="snapshot-local-list">
                <span className="snapshot-local-label">本地导入</span>
                {localSnapshots.map((item) => (
                  <div key={item.id} className="snapshot-local-row">
                    <button
                      className="snapshot-local-open-main"
                      type="button"
                      onClick={() => openSnapshot(item)}
                    >
                      <span className="snapshot-local-main">
                        <strong>{item.appInfo?.name ?? item.appId}</strong>
                        <small>
                          快照 {item.id} · {item.activityId || "未知页面"}
                        </small>
                      </span>
                      <span className="snapshot-local-open">打开</span>
                    </button>
                    <button
                      aria-label={`删除本地快照：${item.appInfo?.name ?? item.appId}`}
                      className="snapshot-local-delete"
                      type="button"
                      onClick={() => setLocalDeleteTarget(item)}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
          {client && (
            <AndroidSnapshotChooser
              loading={loading}
              openingId={openingId}
              openingFlow={openingFlow}
              exportingId={exportingSnapshotId}
              names={snapshotNames}
              renameDraft={renameDraft}
              renamingId={renamingSnapshotId}
              selectedIds={selectedSnapshotIds}
              snapshots={snapshots}
              onCancelRename={cancelRenameSnapshot}
              onCommitRename={commitRenameSnapshot}
              onExport={(item) => void exportSnapshotFromHome(item)}
              onRefresh={() => void refreshSnapshots()}
              onRenameDraftChange={setRenameDraft}
              onStartRename={startRenameSnapshot}
              onToggle={toggleSnapshotSelection}
            />
          )}
        </section>
      )}

      <SubscriptionLibrary
        active={view === "library"}
        client={client}
        hideRootBackButton
        loading={loading}
        tests={libraryTests}
        onClose={backHome}
        onClearMainToast={dismissMainMessage}
        onTest={startLibraryTest}
        onTestResult={finishLibraryTest}
        onSync={() => syncInlineTestsToGkd(inlineTestingRef.current)}
      />

      {view === "tests" && (
        <AndroidTestPage
          aiSessions={inlineTesting.aiSessions}
          embedded
          importingItemIds={importingItemIds}
          items={inlineTesting.items}
          loading={loading}
          syncError={inlineSyncError}
          testSubscription={testSubscription}
          onClearFinished={clearFinishedInlineTests}
          onClose={backHome}
          onDelete={deleteInlineTestRecord}
          onEnd={endInlineTest}
          onEndAll={endAllActiveInlineTests}
          onImport={(item) => void importInlineItem(item)}
          onMark={markInlineTestResult}
          onRestart={restartInlineTest}
          onRetrySync={() => void syncInlineTestsToGkd(inlineTestingRef.current, "已重新同步当前测试集合到 GKD")}
          onFeedback={openUserFeedback}
        />
      )}

      {view === "settings" && (
        <SettingsTabView
          activeAiProfileName={activeAiProfile?.name ?? null}
          aiConnectionStatus={aiConnectionStatus}
          aiProfileCount={aiProfileStore.profiles.length}
          appearance={appearance}
          client={client}
          deviceUrl={deviceUrl}
          hasUnreadAnnouncementDot={hasUnreadAnnouncementDot}
          onGoHomeConnect={() => {
            navigateMainTab("home");
            if (client) {
              setConnectEditorOpen(true);
            }
            window.requestAnimationFrame(() => connectInputRef.current?.focus());
          }}
          onOpenAiConfig={() => setAiConfigOpen(true)}
          onOpenAnnouncement={openAnnouncementPanel}
          onOpenAppearance={() => setAppearanceSheetOpen(true)}
          onOpenFeedback={() => openUserFeedback()}
          onOpenLogs={() => {
            setLogPageOpen(true);
            void flushToAdbHelper();
          }}
          onOpenSupport={() => openExternalUrl(APP_REPO_URL)}
          capabilitiesOpen={capabilitiesOpen}
          onOpenCapabilities={() => setCapabilitiesOpen(true)}
          onCloseCapabilities={() => setCapabilitiesOpen(false)}
          onOpenUpdate={() => setUpdatePanelOpen(true)}
          onToggleFontScale={() => {
            setFontScale(appearance.state.fontScale === "large" ? "standard" : "large");
          }}
        />
      )}

      {view === "workspace" && (
      <>
      <section className="android-workspace-stage">
        <div className="android-workspace-meta">
          <button
            aria-label="返回快照列表"
            className="android-icon-button gkd-ws-back-btn"
            title="返回快照列表"
            type="button"
            onClick={backHome}
          >
            <ChevronLeft size={20} />
          </button>
          <div className="android-workspace-title">
            <strong>{snapshot?.appInfo?.name ?? snapshot?.appId ?? "未加载快照"}</strong>
            {workspaceNodeStats ? (
              <small className="android-workspace-node-stats">
                {workspaceNodeStats.total} 节点 · {workspaceNodeStats.clickable} 可点
                {workspaceNodeStats.missingAttr > 0
                  ? ` · ${workspaceNodeStats.missingAttr} 缺失属性`
                  : ""}
              </small>
            ) : null}
          </div>
          <div className="gkd-ws-meta-actions">
            <button
              aria-label="当前测试"
              className={[
                "android-button",
                "android-test-manager-button",
                activeTestingCount > 0 ? "android-button-primary" : "",
              ]
                .filter(Boolean)
                .join(" ")}
              type="button"
              onClick={() => setTestPageOpen(true)}
            >
              <ListChecks size={15} />
              <span>
                {activeTestingCount > 0
                  ? `测试中 ${activeTestingCount}`
                  : inlineTesting.items.length > 0
                    ? `测试 (${inlineTesting.items.length})`
                    : "当前测试"}
              </span>
            </button>
            <div className="mode-switch android-workspace-mode-switch">
              <button
                className={workspaceMode === "single" ? "mode-switch-active" : ""}
                disabled={aiLoading}
                type="button"
                onClick={() => setWorkspaceMode("single")}
              >
                单步
              </button>
              <button
                className={workspaceMode === "flow" ? "mode-switch-active" : ""}
                disabled={flowPreparing || aiLoading}
                type="button"
                onClick={() => void switchToFlowMode()}
              >
                {flowPreparing ? "载入" : "多步"}
              </button>
            </div>
          </div>
        </div>
        <div className="gkd-action-mode-row">
          <div
            aria-label="动作模式"
            className="mode-switch gkd-action-mode-switch"
            role="group"
          >
            <button
              aria-pressed={actionMode === "click"}
              className={actionMode === "click" ? "mode-switch-active" : ""}
              type="button"
              onClick={() => switchActionMode("click")}
            >
              点击
            </button>
            <button
              aria-pressed={actionMode === "swipe"}
              className={actionMode === "swipe" ? "mode-switch-active" : ""}
              type="button"
              onClick={() => switchActionMode("swipe")}
            >
              滑动
            </button>
          </div>
        </div>
        {snapshot ? (
          <>
            {workspaceMode === "flow" && (
              <>
                <AndroidFlowCanvasNav
                  activeSnapshotIndex={activeFlowSnapshotIndex}
                  snapshotCount={flowCanvasSnapshots.length}
                  onPrevious={() => void selectAdjacentFlowSnapshot(-1)}
                  onNext={() => void selectAdjacentFlowSnapshot(1)}
                />
              </>
            )}
            {workspaceMode === "single" && selectedSnapshotList.length > 1 && (
              <AndroidFlowCanvasNav
                activeSnapshotIndex={activeSelectedSnapshotIndex}
                snapshotCount={selectedSnapshotList.length}
                onPrevious={() => void selectAdjacentSingleSnapshot(-1)}
                onNext={() => void selectAdjacentSingleSnapshot(1)}
              />
            )}
            <div className="gkd-ws-canvas-wrap">
              <ScreenshotCanvas
                extraFeatureNodes={extraFeatureNodes}
                interactionMode="dragMagnifier"
                magnifierForceReady={canvasPickIntent !== "normal"}
                magnifierPickDisabled={
                  showSwipeUi &&
                  Boolean(activeTriggerNode) &&
                  canvasPickIntent === "normal"
                }
                pickResult={pickResult}
                selectedCandidate={selectedCandidate && activeRuleValidation
                  ? { ...selectedCandidate, validation: activeRuleValidation } : null}
                aiValidation={activeRuleValidation ?? aiValidation}
                snapshot={snapshot}
                swipeOverlay={
                  showSwipeUi &&
                  activeSwipeArg &&
                  (activeTriggerNode || aiSwipeCandidate)
                    ? {
                        swipeArg: activeSwipeArg,
                        triggerNode: activeTriggerNode,
                        editable: true,
                        onChangePixels: handleSwipePixelsChange,
                      }
                    : null
                }
                onPointSelected={handlePointSelected}
              />
              <div aria-hidden="true" className="gkd-stage-legend">
                <span className="gkd-legend-pill">
                  <span className="gkd-legend-dot is-picked" />
                  选点
                </span>
                <span className="gkd-legend-pill">
                  <span className="gkd-legend-dot is-hit" />
                  {showSwipeUi ? "触发节点" : "命中"}
                </span>
                <span className="gkd-legend-pill">
                  <span className="gkd-legend-dot is-support" />
                  支持
                </span>
                {showSwipeUi &&
                  swipeEvaluation &&
                  activeSwipeArg &&
                  !swipeEvaluation.isPressOnly &&
                  (activeTriggerNode || aiSwipeCandidate) && (
                    <>
                      <span className="gkd-legend-pill">
                        <span className="gkd-legend-dot is-swipe-start" />
                        起点
                      </span>
                      <span className="gkd-legend-pill">
                        <span className="gkd-legend-dot is-swipe-end" />
                        终点（{activeSwipeArg.duration}ms）
                      </span>
                    </>
                  )}
              </div>
            </div>
            {!showSwipeUi && snapshot && pickResult && (
              <NodeInspectorBar
                pickResult={pickResult}
                snapshot={snapshot}
                onOpenTree={() => setNodeTreeOpen(true)}
                onSelectNode={(node) => handlePointSelected(pickResult.point, node)}
              />
            )}
            {showSwipeUi ? (
              <SwipeTrajectoryBar
                addFeatureArmed={canvasPickIntent === "addFeature"}
                aiCandidate={aiSwipeCandidate}
                draft={activeSwipeDraft}
                extraFeatures={extraFeatureChipItems}
                focusErrorTrigger={swipeErrorFocusTick}
                guardrailRule={swipeGuardrailRule}
                readOnlyPressOnly={Boolean(swipeEvaluation?.isPressOnly)}
                repickArmed={canvasPickIntent === "repick"}
                snapshot={snapshot}
                triggerNode={activeTriggerNode}
                triggerSummary={swipeTriggerSummary}
                onDraftChange={handleSwipeDraftChange}
                onRemoveExtraFeature={handleRemoveExtraFeature}
                onToggleAddFeature={() =>
                  setCanvasPickIntent((current) =>
                    current === "addFeature" ? "normal" : "addFeature",
                  )
                }
                onToggleRepick={() =>
                  setCanvasPickIntent((current) =>
                    current === "repick" ? "normal" : "repick",
                  )
                }
                onRestoreAiSwipe={
                  aiSwipeCandidate
                    ? () => handleRestoreAiSwipe(aiSwipeCandidate.id)
                    : undefined
                }
                onCopyRule={() => void copyCurrentSwipeRule()}
                copyRuleDisabled={!activeRuleDraft || !activeSwipeArg || !swipeEvaluation?.inBounds}
              />
            ) : (
              pickResult && (
                <section className="gkd-feature-bar" aria-label="目标与联合特征">
                  <div className="gkd-feature-bar-row">
                    <span className="gkd-feature-bar-label">
                      {canvasPickIntent === "addFeature"
                        ? "添加补充特征：在截图上拖动放大镜选另一个特征节点"
                        : `主目标：${nodeLabel(pickResult.pickedNode)}`}
                    </span>
                    <button
                      aria-pressed={canvasPickIntent === "addFeature"}
                      className={`swipe-repick-btn ${
                        canvasPickIntent === "addFeature" ? "is-active" : ""
                      }`}
                      disabled={
                        canvasPickIntent !== "addFeature" &&
                        extraFeatureChipItems.length >= 4
                      }
                      type="button"
                      onClick={() =>
                        setCanvasPickIntent((current) =>
                          current === "addFeature" ? "normal" : "addFeature",
                        )
                      }
                    >
                      {canvasPickIntent === "addFeature" ? "取消加特征" : "+ 加特征"}
                    </button>
                  </div>
                  {extraFeatureChipItems.length > 0 && (
                    <div className="gkd-feature-chips" aria-label="补充特征节点">
                      {extraFeatureChipItems.map((item, idx) => (
                        <span key={item.id} className="gkd-feature-chip">
                          <span>
                            特征 {idx + 2}：{item.label}
                          </span>
                          <button
                            aria-label={`移除特征 ${item.label}`}
                            className="gkd-feature-chip-remove"
                            type="button"
                            onClick={() => handleRemoveExtraFeature(item.id)}
                          >
                            ×
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </section>
              )
            )}
            {ARCHIVED_RELEASE_UI.nodeSelectionPanel && <NodeSelectionPanel
              snapshot={snapshot}
              pickResult={pickResult}
              clickNodes={activeRuleValidation?.clickNodes ?? []}
              onChooseSnapshot={backHome}
              onSelectNode={(node) => handlePointSelected(
                pickResult?.point ?? {
                  x: (node.attr.left + node.attr.right) / 2,
                  y: (node.attr.top + node.attr.bottom) / 2,
                },
                node,
              )}
            />}
            {ARCHIVED_RELEASE_UI.ruleSnapshotPanel &&
              activeRuleDraft &&
              activeRuleValidation &&
              <RulePreviewPanel
                app={activeRuleDraft} snapshot={snapshot} validation={activeRuleValidation}
              />}
            {workspaceMode === "flow" && (
              <AndroidFlowStepRail
                activeStepId={activeFlowStepId}
                steps={flowSteps}
                onAddCurrentStep={addCurrentSnapshotToFlow}
                onReorderStep={reorderFlowStep}
                onSelectStep={selectFlowStep}
              />
            )}
          </>
        ) : (
          <div className="android-empty">未选择快照</div>
        )}
      </section>

      <AndroidWorkspaceTabs
        activeTab={activeTab}
        flowMode={workspaceMode === "flow"}
        onChange={setActiveTab}
      />

      <section className="android-card android-tab-panel">
        {activeTab === "scene" && (
          <AndroidScenePanel
            actionMode={actionMode}
            copied={copied}
            customScenarioEditorOpen={customScenarioEditorOpen}
            customScenarioName={customScenarioName}
            customScenarioText={customScenarioText}
            customScenarios={customScenarios}
            ruleSettings={effectiveRuleSettings}
            scenarioId={effectiveScenarioId}
            onCopyScenePrompt={() => void copyScenePrompt()}
            onCustomScenarioNameChange={setCustomScenarioName}
            onCustomScenarioTextChange={setCustomScenarioText}
            onImportCustomScenario={importCustomScenario}
            onDeleteCustomScenario={deleteCustomScenario}
            onScenarioChange={selectScenario}
          />
        )}
        {activeTab === "candidates" && (
          <div className="android-tab-content">
            <div className="gkd-candidates-head">
              <div className="android-section-title">
                <h2>候选 selector</h2>
              </div>
              <div className="gkd-candidates-actions">
                {selectedCandidate && (
                  <button
                    className="android-button gkd-compose-btn"
                    type="button"
                    onClick={() => openComposePanel(selectedCandidate)}
                  >
                    <Copy size={14} />
                    <span>组装并复制</span>
                  </button>
                )}
                {candidates.length > 0 && (
                  <button
                    className="android-button gkd-all-candidates-btn"
                    type="button"
                    onClick={() => setCandidateDrawerOpen(true)}
                  >
                    <Layers size={14} />
                    <span>查看全部候选 ({candidates.length})</span>
                  </button>
                )}
              </div>
            </div>
            {ARCHIVED_RELEASE_UI.locatorEditor &&
              snapshot &&
              currentEditorCandidate &&
              <ConditionEditor
                snapshot={snapshot} candidate={currentEditorCandidate}
                onPreview={setEditingPreview}
                onCancel={() => { setEditingCandidate(null); setEditingPreview(null); }}
                onApply={(candidate) => {
                  const nextCandidates = [candidate, ...candidates.filter((item) => item.id !== candidate.id)];
                  setCandidateEdits((current) => ({ ...current, [candidateContext]: [candidate,
                    ...(current[candidateContext] ?? []).filter((item) => item.id !== candidate.id)] }));
                  setSelectedCandidateId(candidate.id);
                  setSelectedAiCandidateId(null);
                  setEditingCandidate(null);
                  setEditingPreview(null);
                  syncActiveFlowStep({ candidates: nextCandidates, selectedCandidate: candidate });
                }}
              />}
            <CandidateSummary
              candidates={candidates}
              importingItemIds={importingItemIds}
              inlineTesting={inlineTesting}
              mode={workspaceMode}
              snapshot={snapshot}
              snapshotId={snapshot?.id}
              controlKey={controlKeyForPick(snapshot, pickResult)}
              selectedId={selectedCandidate?.id ?? null}
              testSubscription={testSubscription}
              onEndTest={endInlineTest}
              onImport={(item) => void importInlineItem(item)}
              onMarkTest={markInlineTestResult}
              onSelect={handleCandidateSelect}
              onStartTest={(candidate) => void startCandidateInlineTest(candidate)}
              onBeforeCopyDraft={(app) =>
                validateCurrentSwipeDraftBeforeAction(setMessage) &&
                validateSwipeDraftForApp(app, snapshot, activeTriggerNode, setMessage)
              }
              onEdit={(candidate) => {
                handleCandidateSelect(candidate);
                setEditingPreview(candidate);
                setEditingCandidate({ context: candidateContext, candidate });
              }}
            />
          </div>
        )}
        {activeTab === "prompt" && (
          <AndroidPromptPanel
            aiPasteText={aiPasteText}
            copied={copied}
            externalAiCandidates={externalAiCandidates}
            externalAiMode={externalAiMode}
            externalAiSession={externalAiSession}
            importingItemIds={importingItemIds}
            inlineTesting={inlineTesting}
            loading={aiLoading}
            message={externalAiMessage}
            staticFailurePrompt={externalAiStaticFailurePrompt}
            onDismissStaticFailurePrompt={() => setExternalAiStaticFailurePrompt(null)}
            onCopyStaticFailurePrompt={async () => {
              if (externalAiStaticFailurePrompt) {
                await copyTextToClipboard(externalAiStaticFailurePrompt);
                showExternalAiTransient("已复制静态失败诊断提示词，可直接贴回外部 AI");
              }
            }}
            snapshot={snapshot}
            pickResult={pickResult}
            selectedAiCandidateId={selectedAiCandidateId}
            testSubscription={testSubscription}
            workspaceMode={workspaceMode}
            onAddExternalCandidate={addExternalAiCandidateToTestZone}
            onCopyExternalFeedback={(feedbacks) =>
              void copyAiFeedbackPrompt(feedbacks, externalAiMode)
            }
            onCopyFlowPrompt={() => void copyFlowPrompt()}
            onCopyRulePrompt={() => void copyRulePrompt()}
            onEndCandidateTest={endInlineTest}
            onImportCandidate={(item) => void importInlineItem(item)}
            onImportPastedAiResult={importPastedAiResult}
            onMarkCandidate={markInlineTestResult}
            onPasteAiTextChange={setAiPasteText}
            onSelectAiCandidate={handleAiCandidateSelect}
            onRestoreSwipeCandidate={handleRestoreAiSwipe}
          />
        )}
        {activeTab === "steps" && workspaceMode === "flow" && (
          <AndroidFlowEditor
            activeStep={activeFlowStep}
            activeStepId={activeFlowStepId}
            copied={copied}
            customScenarios={customScenarios}
            flowDesc={flowDesc}
            flowDraft={flowDraft}
            flowName={flowName}
            flowPreview={flowPreview}
            importingItemIds={importingItemIds}
            inlineTesting={inlineTesting}
            snapshot={snapshot}
            steps={flowSteps}
            testSubscription={testSubscription}
            onAddFlowToTestZone={() => void startFlowInlineTest()}
            onCopyFlowDraft={() => void copyFlowDraft()}
            onEndFlowTest={endInlineTest}
            onFlowDescChange={setFlowDesc}
            onFlowNameChange={setFlowName}
            onImportFlowTest={(item) => void importInlineItem(item)}
            onMarkFlowTest={markInlineTestResult}
            onRemoveStep={removeFlowStep}
            onSelectStep={selectFlowStep}
            onStepScenarioChange={handleStepScenarioChange}
            onUpdateStep={updateFlowStep}
          />
        )}
        {activeTab === "ai" && (
            <AndroidAiPanel
              candidates={aiCandidates}
            config={aiConfig}
            generatedMode={aiGeneratedMode}
            elapsedSeconds={aiElapsedSeconds}
            canGenerate={canGenerateAiRules}
            importingItemIds={importingItemIds}
            inlineTesting={inlineTesting}
            loading={aiLoading}
            message={aiMessage}
            operation={aiOperation}
            selectedAiCandidateId={selectedAiCandidateId}
            session={activeAiSession}
            sessionCount={visibleAiSessions.length}
            snapshot={snapshot}
            testSubscription={testSubscription}
            workspaceMode={workspaceMode}
            onAddCandidate={addAiCandidateToTestZone}
            onGenerate={() => void generateAiRules()}
            onNewSession={createNewAiSession}
            onOpenSessions={() => setAiSessionManagerOpen(true)}
            onImportCandidate={(item) => void importInlineItem(item)}
            onMarkCandidate={markInlineTestResult}
            onEndCandidateTest={endInlineTest}
            onSelectAiCandidate={handleAiCandidateSelect}
            onRestoreSwipeCandidate={handleRestoreAiSwipe}
            onSendFeedback={(feedbacks) => void sendAiFeedback(feedbacks)}
          />
        )}
      </section>
      </>
      )}
      {homeHasSelectionBar && (
        <SnapshotSelectionBar
          canRename={selectedSnapshotIds.size === 1 && renamingSnapshotId === null}
          extraActions={
            <>
              <button
                aria-label="编辑截图打码"
                className="android-button"
                disabled={
                  selectedSnapshotIds.size !== 1 ||
                  openingId !== null ||
                  openingFlow ||
                  redactLoading ||
                  deletingSnapshots
                }
                title={
                  selectedSnapshotIds.size === 1
                    ? "编辑截图并本地打码导出"
                    : "仅单选时支持编辑截图"
                }
                type="button"
                onClick={() => void openRedactSelectedSnapshot()}
              >
                <ScanLine size={14} />
                <span>{redactLoading ? "加载中…" : "打码"}</span>
              </button>
              <button
                aria-label="删除选中快照"
                className="android-button gkd-selection-danger-btn"
                disabled={openingId !== null || openingFlow || deletingSnapshots}
                type="button"
                onClick={() => setDeleteConfirmOpen(true)}
              >
                <Trash2 size={14} />
                <span>删除</span>
              </button>
            </>
          }
          openMode={homeOpenMode.mode}
          opening={openingId !== null || openingFlow}
          selectedCount={selectedSnapshotIds.size}
          onClearSelection={() => setSelectedSnapshotIds(new Set())}
          onOpenWorkspace={() => void openSelectedSnapshots()}
          onRename={renameSingleSelectedSnapshot}
        />
      )}
      {deleteConfirmOpen && (
        <ModalLayer>
        <div className="android-dialog-backdrop" role="presentation">
          <section
            aria-labelledby="delete-snapshots-title"
            aria-modal="true"
            className="android-dialog"
            role="dialog"
          >
            <div className="android-dialog-head">
              <div>
                <h2 id="delete-snapshots-title">删除快照</h2>
                <span>将从 GKD 中永久删除以下 {selectedSnapshotList.length} 条快照</span>
              </div>
              <button
                aria-label="关闭"
                className="android-icon-button"
                disabled={deletingSnapshots}
                type="button"
                onClick={() => setDeleteConfirmOpen(false)}
              >
                <X size={18} />
              </button>
            </div>
            <ul className="snapshot-delete-list">
              {selectedSnapshotList.slice(0, 8).map((item) => (
                <li key={item.id}>
                  <strong>{snapshotOptionLabel(item, snapshotNames[String(item.id)])}</strong>
                  <span>{item.activityId ?? "未知页面"}</span>
                </li>
              ))}
              {selectedSnapshotList.length > 8 && (
                <li>…还有 {selectedSnapshotList.length - 8} 条</li>
              )}
            </ul>
            <p className="snapshot-delete-warning">
              删除后不可恢复；仅成功删除项的本地备注会同步清除。
            </p>
            <div className="snapshot-delete-actions">
              <button
                className="android-button"
                disabled={deletingSnapshots}
                type="button"
                onClick={() => setDeleteConfirmOpen(false)}
              >
                取消
              </button>
              <button
                className="android-button snapshot-delete-confirm"
                disabled={deletingSnapshots}
                type="button"
                onClick={() => void confirmDeleteSelectedSnapshots()}
              >
                {deletingSnapshots ? "删除中…" : `确认删除 (${selectedSnapshotList.length})`}
              </button>
            </div>
          </section>
        </div>
        </ModalLayer>
      )}
      {redactSnapshot && (
        <ScreenshotRedactDialog
          snapshot={redactSnapshot}
          onClose={closeRedactSnapshot}
        />
      )}
      {showMainShellNav && (
        <nav aria-label="主导航" className="gkd-bottom-nav">
          {MAIN_NAV_ITEMS.map(({ id, label, Icon }) => {
            const active = view === id;
            const showBadge = id === "tests" && activeTestingCount > 0;
            return (
              <button
                key={id}
                aria-current={active ? "page" : undefined}
                className={`gkd-nav-item${active ? " active" : ""}`}
                type="button"
                onClick={() => navigateMainTab(id)}
              >
                <span className="gkd-nav-pill">
                  <Icon size={19} />
                  {showBadge && (
                    <span className="gkd-nav-badge" aria-label={`测试中 ${activeTestingCount} 条`}>
                      {activeTestingCount > 99 ? "99+" : activeTestingCount}
                    </span>
                  )}
                </span>
                <span className="gkd-nav-label">{label}</span>
              </button>
            );
          })}
        </nav>
      )}
      <UsageGuideSheet open={guideOpen} onClose={() => setGuideOpen(false)} />
      <AppearanceSheet
        appearance={appearance}
        open={appearanceSheetOpen}
        onClose={() => setAppearanceSheetOpen(false)}
      />
      <SheetSelectHost
        ref={sheetSelectRef}
        onOpenChange={setSheetSelectOpen}
      />
      {view === "workspace" && (
        <CandidateDrawer
          candidates={candidates}
          open={candidateDrawerOpen}
          selectedId={selectedCandidate?.id ?? null}
          onClose={() => setCandidateDrawerOpen(false)}
          onCompose={(candidate) => {
            // 保持候选抽屉打开：关闭组装面板后应回到“全部候选”，而不是直接回工作区。
            openComposePanel(candidate);
          }}
          onPreview={(candidate) => {
            handleCandidateSelect(candidate);
            revealSelectedSnapshotCanvas(true);
          }}
          onSelect={(candidate) => {
            handleCandidateSelect(candidate);
            setCandidateDrawerOpen(false);
            revealSelectedSnapshotCanvas();
          }}
        />
      )}
      {view === "home" && (openingId !== null || openingFlow) && (
        <div
          aria-live="polite"
          aria-label="正在打开工作区"
          className="workspace-loading-backdrop"
          role="status"
        >
          <div className="workspace-loading-card">
            <Loader2 className="spin" size={22} />
            <strong>正在打开工作区</strong>
            <span>读取快照与截图…</span>
          </div>
        </div>
      )}
      {localDeleteTarget && (
        <ModalLayer>
        <div
          className="snapshot-local-delete-backdrop"
          role="presentation"
          onClick={() => setLocalDeleteTarget(null)}
        >
          <section
            aria-label="删除本地快照确认"
            aria-modal="true"
            className="snapshot-local-delete-dialog"
            role="dialog"
            onClick={(event) => event.stopPropagation()}
          >
            <h3>删除本地快照？</h3>
            <p>
              {localDeleteTarget.appInfo?.name ?? localDeleteTarget.appId}
              · 快照 {localDeleteTarget.id}
              <br />
              截图和节点数据会从本机删除，无法恢复。
            </p>
            <div className="snapshot-local-delete-actions">
              <button
                className="android-button"
                type="button"
                onClick={() => setLocalDeleteTarget(null)}
              >
                取消
              </button>
              <button
                className="android-button snapshot-local-delete-confirm"
                type="button"
                onClick={() => deleteLocalSnapshot(localDeleteTarget)}
              >
                删除
              </button>
            </div>
          </section>
        </div>
        </ModalLayer>
      )}
      {snapshotImportOpen && (
        <SnapshotImportDialog
          onClose={() => setSnapshotImportOpen(false)}
          onImported={handleImportedSnapshots}
        />
      )}
      {nodeTreeOpen && snapshot && (
        <NodeTreePicker
          currentNodeId={pickResult?.pickedNode.id ?? null}
          snapshot={snapshot}
          onClose={() => setNodeTreeOpen(false)}
          onSelect={(node) => {
            const center = {
              x: Math.round((node.attr.left + node.attr.right) / 2),
              y: Math.round((node.attr.top + node.attr.bottom) / 2),
            };
            handlePointSelected(center, node);
            setNodeTreeOpen(false);
          }}
        />
      )}
      {composePanel && snapshot && (
        <CopyRulePanel
          baseNote={composePanel.note}
          groupName={effectiveRuleSettings.groupName}
          initialSteps={composePanel.steps}
          snapshot={snapshot}
          onClose={() => setComposePanel(null)}
          onCopy={async (json5) => {
            try {
              await copyTextToClipboard(json5);
              showMainTransient("已复制规则 JSON5");
              return true;
            } catch {
              showMainTransient("复制失败");
              return false;
            }
          }}
        />
      )}
      {aiConfigOpen && (
        <AndroidAiConfigDialog
          ref={aiConfigDialogRef}
          activeProfileId={aiProfileStore.activeId}
          loading={aiLoading}
          message={aiMessage}
          profiles={aiProfileStore.profiles}
          onChangeDraft={() => {
            clearAiMessage();
          }}
          onClearCurrent={clearCurrentAiConfigLocal}
          onClose={closeAiConfigDialog}
          onDeleteProfile={deleteAiProfileLocal}
          onDismissMessage={clearAiMessage}
          onModelPickerOpenChange={setAiModelPickerOpen}
          onSaveProfile={saveAiProfileLocal}
          onSelectProfile={selectAiProfileLocal}
          onShowError={setAiErrorMessage}
          onShowMessage={showAiTransient}
          onTestConfig={(draftConfig) => void testAiConfigLocal(draftConfig)}
        />
      )}
      {view === "workspace" && aiSessionManagerOpen && (
        <AndroidAiSessionManagerPage
          activeSessionId={activeAiSession?.id ?? externalAiSession?.id ?? null}
          inlineTesting={inlineTesting}
          sessions={allModeAiSessions}
          onClose={() => setAiSessionManagerOpen(false)}
          onNewSession={() => {
            void createNewAiSession();
            setAiSessionManagerOpen(false);
          }}
          onSelectSession={(sessionId) => {
            setAiSessionManagerOpen(false);
            void selectAiSession(sessionId);
          }}
          onDeleteSession={removeAiSession}
        />
      )}
      {logPageOpen && (
        <AndroidLogPage
          debugReportText={exportDebugReport()}
          aiRequestLogs={aiDebugLogs}
          aiLogSecrets={collectAiLogSecrets()}
          onClose={() => setLogPageOpen(false)}
          onCopyDebugReport={async () => {
            await copyTextToClipboard(exportDebugReport());
            showMainTransient("调试报告已复制到剪贴板");
          }}
          onClearDebugReport={() => {
            clearDebugLog();
            showMainTransient("调试日志已清除");
          }}
          onCopyAiLogs={async () => {
            await copyTextToClipboard(
              redactSecrets(aiDebugLogs.join("\n"), {
                secrets: collectAiLogSecrets(),
              }),
            );
            showMainTransient("AI 请求日志已复制到剪贴板");
          }}
          onClearAiLogs={() => {
            setAiDebugLogs([]);
            showMainTransient("AI 请求日志已清空");
          }}
        />
      )}
      {testPageOpen && (
        <ModalLayer>
          <AndroidTestPage
            aiSessions={inlineTesting.aiSessions}
            importingItemIds={importingItemIds}
            items={inlineTesting.items}
            loading={loading}
            syncError={inlineSyncError}
            testSubscription={testSubscription}
            onClearFinished={clearFinishedInlineTests}
            onClose={() => setTestPageOpen(false)}
            onDelete={deleteInlineTestRecord}
            onEnd={endInlineTest}
            onEndAll={endAllActiveInlineTests}
            onImport={(item) => void importInlineItem(item)}
            onMark={markInlineTestResult}
            onRestart={restartInlineTest}
            onRetrySync={() => void syncInlineTestsToGkd(inlineTestingRef.current, "已重新同步当前测试集合到 GKD")}
            onFeedback={openUserFeedback}
          />
        </ModalLayer>
      )}
      {updatePanelOpen && (
        <AndroidUpdatePanel onClose={() => setUpdatePanelOpen(false)} />
      )}
      {announcementModalOpen && announcement && (
        <AnnouncementModal
          announcement={announcement}
          onClose={() => setAnnouncementModalOpen(false)}
          onAcknowledge={() => setHasUnreadAnnouncementDot(false)}
          onCheckUpdate={() => {
            setAnnouncementModalOpen(false);
            setUpdatePanelOpen(true);
          }}
        />
      )}
      {userFeedback && <UserFeedbackPanel
        snapshot={userFeedback.snapshot}
        selectedSnapshotId={userFeedback.snapshotId}
        snapshotLoading={userFeedback.snapshotLoading}
        snapshotError={userFeedback.snapshotError}
        ruleText={userFeedback.ruleText}
        errors={userFeedback.errors}
        page={userFeedback.page}
        gkdVersion={client?.serverInfo.gkdAppInfo?.versionName
          ? `${client.serverInfo.gkdAppInfo.versionName}${client.serverInfo.gkdAppInfo.versionCode ? ` (${client.serverInfo.gkdAppInfo.versionCode})` : ""}`
          : ""}
        gkdChannel={client ? getGkdChannel(client.serverInfo.gkdAppInfo) ?? "" : ""}
        snapshotOptions={feedbackSnapshotOptions}
        onSnapshotSelect={(id) => void selectFeedbackSnapshot(id)}
        secrets={[aiConfig.apiKey, ...aiProfileStore.profiles.map((profile) => profile.config.apiKey)].filter(Boolean)}
        onClose={closeUserFeedback} />}
    </main>
  )
  );
}
