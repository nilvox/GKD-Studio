import { Loader2 } from "lucide-react";
import { copyTextToClipboard } from "../lib/clipboard";
import { redactSecrets } from "../lib/secretRedaction";
import { clearDebugLog, exportDebugReport } from "../lib/debugLog";
import { getGkdChannel } from "../lib/gkdTarget";
import AndroidUpdatePanel from "./AndroidUpdatePanel";
import AnnouncementModal from "./AnnouncementModal";
import { UserFeedbackPanel } from "./UserFeedbackPanel";
import { CandidateDrawer } from "./CandidateDrawer";
import { CopyRulePanel } from "./CopyRulePanel";
import { NodeTreePicker } from "./NodeTreePicker";
import { SnapshotImportDialog } from "./SnapshotImportDialog";
import { ModalLayer } from "./ModalLayer";
import { AndroidLogPage } from "./android/AndroidLogPage";
import { AndroidTestPage } from "./android/AndroidTestPage";
import { AndroidAiConfigDialog } from "./AndroidAiConfigDialog";
import { AndroidAiSessionManagerPage } from "./android/AiSessionManagerPage";
import type { AndroidLiteActions } from "./android/actionContracts";
import type { AndroidShellViewProps } from "./android/shellViewProps";

type ShellSectionProps = Pick<AndroidShellViewProps, "activeAiSession" | "aiConfig" | "aiConfigDialogRef" | "aiConfigOpen" | "aiDebugLogs" | "aiLoading" | "aiMessage" | "aiProfileStore" | "aiSessionManagerOpen" | "allModeAiSessions" | "announcement" | "announcementModalOpen" | "candidateDrawerOpen" | "candidates" | "client" | "composePanel" | "effectiveRuleSettings" | "externalAiSession" | "feedbackSnapshotOptions" | "importingItemIds" | "inlineSyncError" | "inlineTesting" | "inlineTestingRef" | "loading" | "localDeleteTarget" | "logPageOpen" | "message" | "nodeTreeOpen" | "openingFlow" | "openingId" | "pickResult" | "selectedCandidate" | "setAiDebugLogs" | "setAiModelPickerOpen" | "setAiSessionManagerOpen" | "setAnnouncementModalOpen" | "setCandidateDrawerOpen" | "setComposePanel" | "setHasUnreadAnnouncementDot" | "setLocalDeleteTarget" | "setLogPageOpen" | "setNodeTreeOpen" | "setSnapshotImportOpen" | "setTestPageOpen" | "setUpdatePanelOpen" | "snapshot" | "snapshotImportOpen" | "testPageOpen" | "testSubscription" | "updatePanelOpen" | "userFeedback" | "view"> & {
  actions: Pick<AndroidLiteActions, "clearAiMessage" | "clearCurrentAiConfigLocal" | "clearFinishedInlineTests" | "closeAiConfigDialog" | "closeUserFeedback" | "collectAiLogSecrets" | "createNewAiSession" | "deleteAiProfileLocal" | "deleteInlineTestRecord" | "deleteLocalSnapshot" | "endAllActiveInlineTests" | "endInlineTest" | "handleCandidateSelect" | "handleImportedSnapshots" | "handlePointSelected" | "importInlineItem" | "markInlineTestResult" | "openComposePanel" | "openUserFeedback" | "removeAiSession" | "restartInlineTest" | "revealSelectedSnapshotCanvas" | "saveAiProfileLocal" | "selectAiProfileLocal" | "selectAiSession" | "selectFeedbackSnapshot" | "setAiErrorMessage" | "showAiTransient" | "showMainTransient" | "syncInlineTestsToGkd" | "testAiConfigLocal">;
};

export function AndroidShellOverlays(props: ShellSectionProps) {
  const { activeAiSession, aiConfig, aiConfigDialogRef, aiConfigOpen, aiDebugLogs, aiLoading, aiMessage, aiProfileStore, aiSessionManagerOpen, allModeAiSessions, announcement, announcementModalOpen, candidateDrawerOpen, candidates, client, composePanel, effectiveRuleSettings, externalAiSession, feedbackSnapshotOptions, importingItemIds, inlineSyncError, inlineTesting, inlineTestingRef, loading, localDeleteTarget, logPageOpen, nodeTreeOpen, openingFlow, openingId, pickResult, selectedCandidate, setAiDebugLogs, setAiModelPickerOpen, setAiSessionManagerOpen, setAnnouncementModalOpen, setCandidateDrawerOpen, setComposePanel, setHasUnreadAnnouncementDot, setLocalDeleteTarget, setLogPageOpen, setNodeTreeOpen, setSnapshotImportOpen, setTestPageOpen, setUpdatePanelOpen, snapshot, snapshotImportOpen, testPageOpen, testSubscription, updatePanelOpen, userFeedback, view } = props;
  const { clearAiMessage, clearCurrentAiConfigLocal, clearFinishedInlineTests, closeAiConfigDialog, closeUserFeedback, collectAiLogSecrets, createNewAiSession, deleteAiProfileLocal, deleteInlineTestRecord, deleteLocalSnapshot, endAllActiveInlineTests, endInlineTest, handleCandidateSelect, handleImportedSnapshots, handlePointSelected, importInlineItem, markInlineTestResult, openComposePanel, openUserFeedback, removeAiSession, restartInlineTest, revealSelectedSnapshotCanvas, saveAiProfileLocal, selectAiProfileLocal, selectAiSession, selectFeedbackSnapshot, setAiErrorMessage, showAiTransient, showMainTransient, syncInlineTestsToGkd, testAiConfigLocal } = props.actions;

  return (
    <>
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
    </>
  );
}
