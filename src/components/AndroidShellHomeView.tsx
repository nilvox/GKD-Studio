import { FileArchive, RefreshCw, Smartphone, Trash2 } from "lucide-react";
import { AndroidSnapshotChooser } from "./android/SnapshotChooser";
import type { AndroidLiteActions } from "./android/actionContracts";
import type { AndroidShellViewProps } from "./android/shellViewProps";

type ShellSectionProps = Pick<AndroidShellViewProps, "client" | "connectEditorOpen" | "connectError" | "connectInputRef" | "deviceUrl" | "exportingSnapshotId" | "gkdVersionName" | "loading" | "localSnapshots" | "openingFlow" | "openingId" | "renameDraft" | "renamingSnapshotId" | "selectedSnapshotIds" | "setConnectEditorOpen" | "setConnectError" | "setDeviceUrl" | "setLocalDeleteTarget" | "setRenameDraft" | "setSnapshotImportOpen" | "snapshotNames" | "snapshots"> & {
  actions: Pick<AndroidLiteActions, "cancelRenameSnapshot" | "commitRenameSnapshot" | "connect" | "exportSnapshotFromHome" | "openSnapshot" | "refreshSnapshots" | "startRenameSnapshot" | "toggleSnapshotSelection">;
};

export function AndroidShellHomeView(props: ShellSectionProps) {
  const { client, connectEditorOpen, connectError, connectInputRef, deviceUrl, exportingSnapshotId, gkdVersionName, loading, localSnapshots, openingFlow, openingId, renameDraft, renamingSnapshotId, selectedSnapshotIds, setConnectEditorOpen, setConnectError, setDeviceUrl, setLocalDeleteTarget, setRenameDraft, setSnapshotImportOpen, snapshotNames, snapshots } = props;
  const { cancelRenameSnapshot, commitRenameSnapshot, connect, exportSnapshotFromHome, openSnapshot, refreshSnapshots, startRenameSnapshot, toggleSnapshotSelection } = props.actions;

  return (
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
  );
}
