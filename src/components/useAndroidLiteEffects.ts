/** Split from AndroidLiteApp.tsx — behavior preserved; public API is re-exported by ./AndroidLiteApp. */
import { useEffect, useLayoutEffect } from "react";
import { saveInlineTestingState, saveSnapshotWorkspaceMemory } from "../lib/androidLite/storage";
import { closeAllAndroidOverlays, dismissPopStateTransientPicker, hasActiveAndroidOverlay } from "./androidOverlayBack";
import { getResolvedAppearance, subscribeAppearance } from "../lib/appearance";
import { fetchAnnouncement, getStoredLastReadId, hasUnreadAnnouncement, shouldShowAnnouncement } from "../lib/announcement";
import type { AndroidMainView } from "./android/workspaceTypes";
import { useAndroidShellState } from "./android/useAndroidShellState";
import { useAndroidConnectionState } from "./android/useAndroidConnectionState";
import { useAndroidAiState } from "./android/useAndroidAiState";
import { useAndroidWorkspaceState } from "./android/useAndroidWorkspaceState";
import { useAndroidLiteDerivedState } from "./useAndroidLiteDerivedState";
import { BROWSER_PREVIEW } from "./androidLiteAppConstants";
import type { AndroidLiteActions } from "./android/actionContracts";



type AndroidLiteEffectsScope = ReturnType<typeof useAndroidShellState> & ReturnType<typeof useAndroidConnectionState> & ReturnType<typeof useAndroidAiState> & ReturnType<typeof useAndroidWorkspaceState> & ReturnType<typeof useAndroidLiteDerivedState> & AndroidLiteActions & {
  pushedWorkspaceHistoryRef: { current: boolean };
  aiMessageTimerRef: { current: number | null };
  mainMessageTimerRef: { current: number | null };
  externalAiMessageTimerRef: { current: number | null };
  prolongedMainRef: { current: boolean };
  changeMainView: (nextView: AndroidMainView) => void;
};

export function useAndroidLiteEffects(scope: AndroidLiteEffectsScope) {
  const { activeAiSession, activeTab, aiConfigDialogRef, aiConfigOpen, aiLoading, aiModelPickerOpen, aiRequestStartedAt, aiSessionManagerOpen, announcementModalOpen, appearanceSheetOpen, backHome, cancelRedactLoading, candidateDrawerOpen, capabilitiesOpen, changeMainView, clearAllTransientMessages, closeAiConfigDialog, closeRedactSnapshot, closeUserFeedback, composePanel, connect, deleteConfirmOpen, deletingSnapshots, externalAiSession, feedbackSnapshotRequestRef, guideOpen, inlineTesting, inlineTestingRef, localDeleteTarget, logPageOpen, mainScrollRef, mainViewScrollRef, nodeTreeOpen, previewAutoConnectRef, pushedWorkspaceHistoryRef, redactLoading, redactRequestSeqRef, redactSnapshot, releaseFeedbackSnapshotUrl, setActiveTab, setAiCandidates, setAiElapsedSeconds, setAiGeneratedMode, setAiSessionManagerOpen, setAnnouncement, setAnnouncementModalOpen, setAppearance, setAppearanceSheetOpen, setCandidateDrawerOpen, setCanvasPickIntent, setCapabilitiesOpen, setDeleteConfirmOpen, setExternalAiCandidates, setExternalAiMode, setExternalAiSessionId, setExtraFeatureNodeIds, setHasUnreadAnnouncementDot, setLogPageOpen, setMessage, setSelectedAiCandidateId, setTestPageOpen, setUpdatePanelOpen, sheetSelectOpen, sheetSelectRef, snapshot, snapshotImportOpen, snapshotMemory, testPageOpen, updatePanelOpen, userFeedback, view, viewRef, workspaceMode } = scope;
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


}
