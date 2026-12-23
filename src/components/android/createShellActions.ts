import type { ShellScope } from "./actionScopeTypes";
import type { AndroidLiteActions, ShellActions } from "./actionContracts";
/**
 * 安卓版主壳，负责首页和工作区的状态编排与组合。
 * 首页：连接手机 → 勾选快照 → 进入工作区
 * 工作区：截图画布 + 底部 5 个标签页（场景/候选/Prompt/步骤/AI）+ 弹出层（测试管理/session 管理/调试报告）
 * 独立面板已拆至 ./android/；主壳仍保留状态与流程编排，后续继续按职责拆分。
 * @see ScreenshotCanvas 放大镜交互
 * @see deviceApi HTTP 通信
 */


























import { redactSecrets } from "../../lib/secretRedaction";

import {
  collectConfiguredSecrets,
  getDebugEntries,
} from "../../lib/debugLog";









import {
  getActiveAiProfile,
  loadAiProfileStore,
  } from "../../lib/aiModel";















import {
  persistSnapshotNames,
  removeSnapshotName,
  } from "../../lib/snapshotNames";











import {
  type InlineRuleTestItem,
  } from "../../lib/inlineRuleTesting";










































































import {
  dismissTopAndroidOverlay,
  } from "../androidOverlayBack";





import { inlineStatusLabel } from "../AndroidInlineActions";



import {
  fetchAnnouncement,
  } from "../../lib/announcement";
































export function createShellActions(
  scope: ShellScope,
  actions: AndroidLiteActions,
): ShellActions {
  const { MAIN_TRANSIENT_MS, activeRuleDraft, aiConfig, aiConfigDialogRef, aiConfigOpen, aiMessageTimerRef, aiProfileStore, aiSessionManagerOpen, announcement, announcementModalOpen, appearanceSheetOpen, candidateDrawerOpen, capabilitiesOpen, changeMainView, client, clientRef, composePanel, deleteConfirmOpen, deletingSnapshots, externalAiMessageTimerRef, feedbackSnapshotRequestRef, feedbackSnapshotUrlRef, flowPreview, guideOpen, localDeleteTarget, logPageOpen, mainMessageTimerRef, nodeTreeOpen, prolongedMainRef, pushedWorkspaceHistoryRef, redactLoading, redactRequestSeqRef, redactSnapshot, selectedSnapshotIds, selectedSnapshotList, setAiConfig, setAiConfigOpen, setAiDebugLogs, setAiMessageState, setAiModelPickerOpen, setAiSessionManagerOpen, setAnnouncement, setAnnouncementModalOpen, setAppearanceSheetOpen, setCandidateDrawerOpen, setCapabilitiesOpen, setComposePanel, setCopied, setDeleteConfirmOpen, setDeletingSnapshots, setExternalAiMessage, setGuideOpen, setLocalDeleteTarget, setLogPageOpen, setMessage, setNodeTreeOpen, setRedactLoading, setRedactSnapshot, setSelectedSnapshotIds, setSnapshotImportOpen, setSnapshotNames, setTestPageOpen, setUpdatePanelOpen, setUserFeedback, sheetSelectRef, snapshot, snapshotImportOpen, snapshotNames, snapshots, testPageOpen, updatePanelOpen, userFeedback, view, workspaceMode } = scope;

function collectAiLogSecrets(extraSecrets?: readonly string[]): string[] {
    const values = [
      ...collectConfiguredSecrets(),
      aiConfig.apiKey,
      ...aiProfileStore.profiles.map((profile) => profile.config.apiKey),
      ...(extraSecrets ?? []),
    ];
    return values
      .map((value) => (typeof value === "string" ? value.trim() : ""))
      .filter((value) => value.length >= 4);
  }

  function appendAiDebugLog(
    line: string,
    extraSecrets?: readonly string[],
  ): void {
    const time = new Date().toLocaleTimeString("zh-CN", { hour12: false });
    const secrets = collectAiLogSecrets(extraSecrets);
    setAiDebugLogs((current) => [
      ...current.slice(-79),
      `[${time}] ${redactSecrets(line, { secrets })}`,
    ]);
  }

  function clearTransientAiMessage(): void {
    if (aiMessageTimerRef.current === null) return;
    window.clearTimeout(aiMessageTimerRef.current);
    aiMessageTimerRef.current = null;
  }

  function clearTransientMainMessage(): void {
    if (mainMessageTimerRef.current === null) return;
    window.clearTimeout(mainMessageTimerRef.current);
    mainMessageTimerRef.current = null;
  }

  function clearTransientExternalAiMessage(): void {
    if (externalAiMessageTimerRef.current === null) return;
    window.clearTimeout(externalAiMessageTimerRef.current);
    externalAiMessageTimerRef.current = null;
  }

  function setPersistentExternalAiMessage(text: string | null): void {
    clearTransientExternalAiMessage();
    setExternalAiMessage(text);
  }

  function clearAllTransientMessages(): void {
    clearTransientAiMessage();
    clearTransientMainMessage();
    clearTransientExternalAiMessage();
  }

  function showMainTransient(text: string): void {
    clearTransientMainMessage();
    prolongedMainRef.current = false;
    setMessage(text);
    mainMessageTimerRef.current = window.setTimeout(() => {
      mainMessageTimerRef.current = null;
      setMessage(null);
    }, MAIN_TRANSIENT_MS);
  }

  function prolongMainMessage(): void {
    if (mainMessageTimerRef.current === null) return;
    if (prolongedMainRef.current) return;
    prolongedMainRef.current = true;
    window.clearTimeout(mainMessageTimerRef.current);
    mainMessageTimerRef.current = window.setTimeout(() => {
      mainMessageTimerRef.current = null;
      setMessage(null);
    }, MAIN_TRANSIENT_MS);
  }

  function dismissMainMessage(): void {
    clearTransientMainMessage();
    prolongedMainRef.current = false;
    setMessage(null);
  }

  function clearAiMessage(): void {
    clearTransientAiMessage();
    setAiMessageState(null);
  }

  function setAiErrorMessage(text: string): void {
    clearTransientAiMessage();
    setAiMessageState({ text, isError: true });
  }

  function setAiNoticeMessage(text: string): void {
    clearTransientAiMessage();
    setAiMessageState({ text, isError: false });
  }

  function showAiTransient(text: string): void {
    clearTransientAiMessage();
    setAiMessageState({ text, isError: false });
    aiMessageTimerRef.current = window.setTimeout(() => {
      aiMessageTimerRef.current = null;
      setAiMessageState(null);
    }, MAIN_TRANSIENT_MS);
  }

  function showExternalAiTransient(text: string): void {
    clearTransientExternalAiMessage();
    setExternalAiMessage(text);
    externalAiMessageTimerRef.current = window.setTimeout(() => {
      externalAiMessageTimerRef.current = null;
      setExternalAiMessage(null);
    }, MAIN_TRANSIENT_MS);
  }

  function markCopied(
    kind: "scene" | "rule" | "draft" | "flowDraft" | "flowPrompt",
  ) {
    setCopied(kind);
    window.setTimeout(() => setCopied(null), 1300);
  }

  function navigateMainTab(
    nextTab: "home" | "library" | "tests" | "settings",
  ): void {
    setAppearanceSheetOpen(false);
    if (nextTab === "home") {
      if (pushedWorkspaceHistoryRef.current) {
        window.history.replaceState(
          {
            ...(typeof window.history.state === "object" && window.history.state
              ? window.history.state
              : {}),
            gkdRuleBuilderView: "home",
            libraryAppId: null,
          },
          "",
          window.location.href,
        );
      }
      changeMainView("home");
      setMessage(null);
      return;
    }

    if (pushedWorkspaceHistoryRef.current) {
      window.history.replaceState(
        {
          ...(typeof window.history.state === "object" && window.history.state
            ? window.history.state
            : {}),
          gkdRuleBuilderView: nextTab,
          libraryAppId: null,
        },
        "",
        window.location.href,
      );
    }
    changeMainView(nextTab);
  }

  function openAnnouncementPanel(): void {
    if (announcement) {
      setAnnouncementModalOpen(true);
    }
    // 每次点击小喇叭或设置入口，异步刷新远端最新公告
    void fetchAnnouncement().then((data) => {
      if (data) {
        setAnnouncement(data);
        if (!announcement) {
          setAnnouncementModalOpen(true);
        }
      } else if (!announcement) {
        setMessage("暂无公告内容");
      }
    });
  }

  function renameSingleSelectedSnapshot(): void {
    if (selectedSnapshotIds.size !== 1) return;
    const targetId = selectedSnapshotIds.values().next().value;
    const targetItem = snapshots.find((item) => item.id === targetId);
    if (targetItem) {
      actions.startRenameSnapshot(targetItem);
    }
  }

  function cancelRedactLoading(): void {
    redactRequestSeqRef.current += 1;
    setRedactLoading(false);
  }

  function closeRedactSnapshot(): void {
    setRedactSnapshot((current) => {
      if (current?.screenshotUrl?.startsWith("blob:")) {
        URL.revokeObjectURL(current.screenshotUrl);
      }
      return null;
    });
  }

  function closeAiConfigDialog(): void {
    setAiModelPickerOpen(false);
    setAiConfigOpen(false);
    const active = getActiveAiProfile(loadAiProfileStore());
    if (active) setAiConfig(active.config);
  }

  async function openRedactSelectedSnapshot(): Promise<void> {
    if (!client) {
      setMessage("请先连接 GKD。");
      return;
    }
    if (selectedSnapshotList.length !== 1) {
      setMessage("编辑截图一次只能选 1 条快照。");
      return;
    }
    const requestId = redactRequestSeqRef.current + 1;
    redactRequestSeqRef.current = requestId;
    setRedactLoading(true);
    try {
      const parsed = await client.loadSnapshot(selectedSnapshotList[0].id);
      if (requestId !== redactRequestSeqRef.current) {
        if (parsed.screenshotUrl?.startsWith("blob:")) {
          URL.revokeObjectURL(parsed.screenshotUrl);
        }
        return;
      }
      setRedactSnapshot(parsed);
    } catch (cause) {
      if (requestId !== redactRequestSeqRef.current) return;
      setMessage(cause instanceof Error ? cause.message : "读取快照失败。");
    } finally {
      if (requestId === redactRequestSeqRef.current) {
        setRedactLoading(false);
      }
    }
  }

  async function confirmDeleteSelectedSnapshots(): Promise<void> {
    if (!client) {
      setMessage("请先连接 GKD。");
      return;
    }
    const targets = selectedSnapshotList;
    if (targets.length === 0) return;
    setDeletingSnapshots(true);
    const deletedIds: number[] = [];
    const failed: string[] = [];
    for (const item of targets) {
      try {
        await client.deleteSnapshot(item.id);
        deletedIds.push(item.id);
      } catch (cause) {
        failed.push(
          `${item.appInfo?.name ?? item.appId}: ${cause instanceof Error ? cause.message : String(cause)}`,
        );
      }
    }
    setDeletingSnapshots(false);
    setDeleteConfirmOpen(false);
    if (deletedIds.length > 0) {
      const deletedSet = new Set(deletedIds);
      setSelectedSnapshotIds((current) => {
        const next = new Set(current);
        for (const id of deletedSet) next.delete(id);
        return next;
      });
      let nextSnapshotNames = snapshotNames;
      for (const id of deletedIds) {
        nextSnapshotNames = removeSnapshotName(id, nextSnapshotNames);
      }
      setSnapshotNames(nextSnapshotNames);
      persistSnapshotNames(nextSnapshotNames);
    }
    await actions.refreshSnapshots();
    if (failed.length > 0) {
      const detail =
        failed.length > 3
          ? `${failed.slice(0, 3).join("；")}；另有 ${failed.length - 3} 条未列出（共失败 ${failed.length} 条）`
          : failed.join("；");
      setMessage(`已删除 ${deletedIds.length} 条，失败 ${failed.length} 条：${detail}`);
    } else {
      showMainTransient(`已从 GKD 删除 ${deletedIds.length} 条快照`);
    }
  }

  function backHome(): void {
    if (guideOpen) {
      setGuideOpen(false);
      return;
    }
    if (localDeleteTarget) {
      setLocalDeleteTarget(null);
      return;
    }
    if (snapshotImportOpen) {
      setSnapshotImportOpen(false);
      return;
    }
    if (nodeTreeOpen) {
      setNodeTreeOpen(false);
      return;
    }
    if (composePanel) {
      setComposePanel(null);
      return;
    }
    if (
      dismissTopAndroidOverlay({
        redactLoading,
        cancelRedactLoading,
        dismissSheetSelect: () => Boolean(sheetSelectRef.current?.dismiss()),
        dismissAiModelPicker: () =>
          Boolean(aiConfigDialogRef.current?.dismissModelPicker()),
        redactSnapshot: Boolean(redactSnapshot),
        closeRedactSnapshot,
        deleteConfirmOpen,
        deletingSnapshots,
        closeDeleteConfirm: () => setDeleteConfirmOpen(false),
        capabilitiesOpen,
        closeCapabilities: () => setCapabilitiesOpen(false),
        appearanceSheetOpen,
        closeAppearanceSheet: () => setAppearanceSheetOpen(false),
        candidateDrawerOpen,
        closeCandidateDrawer: () => setCandidateDrawerOpen(false),
        userFeedback: Boolean(userFeedback),
        closeUserFeedback,
        testPageOpen,
        closeTestPage: () => setTestPageOpen(false),
        aiSessionManagerOpen,
        closeAiSessionManager: () => setAiSessionManagerOpen(false),
        logPageOpen,
        closeLogPage: () => setLogPageOpen(false),
        aiConfigOpen,
        closeAiConfig: closeAiConfigDialog,
        updatePanelOpen,
        closeUpdatePanel: () => setUpdatePanelOpen(false),
        announcementModalOpen,
        closeAnnouncementModal: () => setAnnouncementModalOpen(false),
        })
    ) {
      return;
    }

    if (pushedWorkspaceHistoryRef.current) {
      window.history.back();
      return;
    }

    changeMainView("home");
    setMessage(null);
  }

  function releaseFeedbackSnapshotUrl(): void {
    const current = feedbackSnapshotUrlRef.current;
    feedbackSnapshotUrlRef.current = null;
    if (current) URL.revokeObjectURL(current);
  }

  function closeUserFeedback(): void {
    feedbackSnapshotRequestRef.current += 1;
    releaseFeedbackSnapshotUrl();
    setUserFeedback(null);
  }

  async function selectFeedbackSnapshot(id: number | null): Promise<void> {
    const requestId = ++feedbackSnapshotRequestRef.current;
    if (id === null) {
      releaseFeedbackSnapshotUrl();
      setUserFeedback((current) => current
        ? { ...current, snapshot: null, snapshotId: null, snapshotLoading: false, snapshotError: "" }
        : current);
      return;
    }

    const targetClient = clientRef.current;
    if (!targetClient) {
      releaseFeedbackSnapshotUrl();
      setUserFeedback((current) => current
        ? {
            ...current,
            snapshot: null,
            snapshotId: id,
            snapshotLoading: false,
            snapshotError: "设备未连接，无法读取快照。",
          }
        : current);
      return;
    }

    releaseFeedbackSnapshotUrl();
    setUserFeedback((current) => current
      ? { ...current, snapshot: null, snapshotId: id, snapshotLoading: true, snapshotError: "" }
      : current);
    try {
      const next = await targetClient.loadSnapshot(id);
      if (requestId !== feedbackSnapshotRequestRef.current) {
        URL.revokeObjectURL(next.screenshotUrl);
        return;
      }
      feedbackSnapshotUrlRef.current = next.screenshotUrl;
      setUserFeedback((current) => current
        ? { ...current, snapshot: next, snapshotId: id, snapshotLoading: false, snapshotError: "" }
        : current);
    } catch (cause) {
      if (requestId !== feedbackSnapshotRequestRef.current) return;
      setUserFeedback((current) => current
        ? {
            ...current,
            snapshotLoading: false,
            snapshotError: cause instanceof Error ? cause.message : "读取快照失败，请重试。",
          }
        : current);
    }
  }

  function openUserFeedback(item?: InlineRuleTestItem) {
    const feedbackSnapshot = item
      ? (String(item.snapshotId) === String(snapshot?.id) ? snapshot : null)
      : (view === "workspace" ? snapshot : null);
    const itemNumericSnapshotId =
      item?.snapshotId !== undefined && Number.isFinite(Number(item.snapshotId))
        ? Number(item.snapshotId)
        : null;
    const selectedHomeSnapshotId = !item && view === "home" && selectedSnapshotIds.size === 1
      ? selectedSnapshotIds.values().next().value ?? null
      : null;
    const targetSnapshotId =
      feedbackSnapshot?.id ?? itemNumericSnapshotId ?? selectedHomeSnapshotId;
    const currentRule = item ? JSON.stringify(item.app, null, 2)
      : view === "workspace" ? (workspaceMode === "flow" ? flowPreview : activeRuleDraft ? JSON.stringify(activeRuleDraft, null, 2) : "") : "";
    const recentErrors = getDebugEntries().filter((entry) => entry.category === "error" || /fail|error/i.test(entry.action))
      .slice(-10).map((entry) => `${entry.ts} ${entry.action}: ${entry.detail ?? ""}`).join("\n");
    feedbackSnapshotRequestRef.current += 1;
    releaseFeedbackSnapshotUrl();
    setUserFeedback({ snapshot: feedbackSnapshot,
      snapshotId: targetSnapshotId,
      snapshotLoading: false, snapshotError: "", ruleText: currentRule,
      errors: item
        ? `测试状态：${inlineStatusLabel(item.status)}\n${item.note ?? ""}\n${recentErrors}`
        : recentErrors,
      page: item
        ? "测试结果"
        : view === "workspace"
          ? (workspaceMode === "flow" ? "工作区（多步骤，仅当前快照）" : "规则工作区")
          : view === "settings"
            ? "设置"
            : view === "tests"
              ? "当前测试管理"
              : view === "library"
                ? "订阅规则库"
                : "首页" });
    if (!feedbackSnapshot && targetSnapshotId !== null) {
      void selectFeedbackSnapshot(targetSnapshotId);
    }
  }
  return { collectAiLogSecrets, appendAiDebugLog, clearTransientAiMessage, clearTransientMainMessage, clearTransientExternalAiMessage, setPersistentExternalAiMessage, clearAllTransientMessages, showMainTransient, prolongMainMessage, dismissMainMessage, clearAiMessage, setAiErrorMessage, setAiNoticeMessage, showAiTransient, showExternalAiTransient, markCopied, navigateMainTab, openAnnouncementPanel, renameSingleSelectedSnapshot, cancelRedactLoading, closeRedactSnapshot, closeAiConfigDialog, openRedactSelectedSnapshot, confirmDeleteSelectedSnapshots, backHome, releaseFeedbackSnapshotUrl, closeUserFeedback, selectFeedbackSnapshot, openUserFeedback };
}
