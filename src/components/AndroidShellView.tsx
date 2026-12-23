


/**
 * 安卓版主壳，负责首页和工作区的状态编排与组合。
 * 首页：连接手机 → 勾选快照 → 进入工作区
 * 工作区：截图画布 + 底部 5 个标签页（场景/候选/Prompt/步骤/AI）+ 弹出层（测试管理/session 管理/调试报告）
 * 独立面板已拆至 ./android/；主壳仍保留状态与流程编排，后续继续按职责拆分。
 * @see ScreenshotCanvas 放大镜交互
 * @see deviceApi HTTP 通信
 */
import { Megaphone, ScanLine, Trash2, Wifi, WifiOff, X } from "lucide-react";



















import { APP_REPO_URL } from "../data/appMeta";

import { openExternalUrl } from "../lib/externalLinks";



import { flushToAdbHelper } from "../lib/debugLog";




















import { snapshotOptionLabel } from "../lib/snapshotNames";








































import { SubscriptionLibrary } from "./SubscriptionLibrary";



import { AppearanceSheet } from "./AppearanceSheet";
















import { SheetSelectHost } from "./SheetSelectHost";

import { SnapshotSelectionBar } from "./SnapshotSelectionBar";

import { ScreenshotRedactDialog } from "./ScreenshotRedactDialog";

import { ModalLayer } from "./ModalLayer";

import { SettingsTabView } from "./SettingsTabView";



import { AndroidTestPage } from "./android/AndroidTestPage";


import { UsageGuideSheet } from "./android/UsageGuideSheet";









import { setFontScale } from "../lib/appearance";




























import { AndroidShellHomeView } from "./AndroidShellHomeView";
import { AndroidShellWorkspaceView } from "./AndroidShellWorkspaceView";
import { AndroidShellOverlays } from "./AndroidShellOverlays";

export type { AndroidShellViewProps } from "./android/shellViewProps";
import type { AndroidShellViewProps } from "./android/shellViewProps";

export function AndroidShellView(props: AndroidShellViewProps) {
  const { actions, MAIN_NAV_ITEMS, activeAiProfile, activeTestingCount, aiConnectionStatus, aiProfileStore, appearance, appearanceSheetOpen, capabilitiesOpen, client, connectInputRef, deleteConfirmOpen, deletingSnapshots, deviceUrl, gkdVersionName, guideOpen, hasUnreadAnnouncementDot, homeHasSelectionBar, homeOpenMode, importingItemIds, inlineSyncError, inlineTesting, inlineTestingRef, libraryTests, loading, mainScrollRef, message, openingFlow, openingId, redactLoading, redactSnapshot, renamingSnapshotId, selectedSnapshotIds, selectedSnapshotList, setAiConfigOpen, setAppearanceSheetOpen, setCapabilitiesOpen, setConnectEditorOpen, setDeleteConfirmOpen, setGuideOpen, setLogPageOpen, setSelectedSnapshotIds, setSheetSelectOpen, setUpdatePanelOpen, sheetSelectRef, showMainShellNav, snapshotNames, testSubscription, topBarTitle, view } = props;
  const { backHome, clearFinishedInlineTests, closeRedactSnapshot, confirmDeleteSelectedSnapshots, deleteInlineTestRecord, dismissMainMessage, endAllActiveInlineTests, endInlineTest, finishLibraryTest, importInlineItem, markInlineTestResult, navigateMainTab, openAnnouncementPanel, openRedactSelectedSnapshot, openSelectedSnapshots, openUserFeedback, prolongMainMessage, renameSingleSelectedSnapshot, restartInlineTest, startLibraryTest, syncInlineTestsToGkd } = actions;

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
      {view === "home" && <AndroidShellHomeView {...props} />}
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

      {view === "workspace" && <AndroidShellWorkspaceView {...props} />}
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
      <AndroidShellOverlays {...props} />
    </main>
  )
  );
}
