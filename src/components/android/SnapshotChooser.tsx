import {
  Check,
  Download,
  Loader2,
  Pencil,
  RefreshCw,
  X,
} from "lucide-react";




























import {
  snapshotOptionLabel,
  type SnapshotNameMap,
} from "../../lib/snapshotNames";












import type {
  DeviceSnapshotSummary,
  } from "../../types/gkdSnapshot";






































export function AndroidSnapshotChooser({
  snapshots,
  selectedIds,
  loading,
  openingId,
  openingFlow,
  exportingId,
  names,
  renameDraft,
  renamingId,
  onToggle,
  onRefresh,
  onExport,
  onStartRename,
  onCommitRename,
  onCancelRename,
  onRenameDraftChange,
}: {
  snapshots: DeviceSnapshotSummary[];
  selectedIds: Set<number>;
  loading: boolean;
  openingId: number | null;
  openingFlow: boolean;
  exportingId: number | null;
  names: SnapshotNameMap;
  renameDraft: string;
  renamingId: number | null;
  onToggle: (id: number) => void;
  onRefresh: () => void;
  onExport: (item: DeviceSnapshotSummary) => void;
  onStartRename: (item: DeviceSnapshotSummary) => void;
  onCommitRename: (id: number) => void;
  onCancelRename: () => void;
  onRenameDraftChange: (value: string) => void;
}) {
  const isOpening = openingId !== null || openingFlow;

  return (
    <div className="android-snapshot-chooser">
      <div className="gkd-chooser-head">
        <div className="android-section-title">
          <h2>设备快照</h2>
        </div>
        <button
          className="android-button gkd-refresh-btn"
          disabled={loading}
          type="button"
          onClick={onRefresh}
        >
          <RefreshCw size={14} className={loading ? "spin" : ""} />
          <span>刷新</span>
        </button>
      </div>
      {snapshots.length > 0 ? (
        <div className="android-snapshot-check-list">
          {snapshots.map((item) => {
            const customName = names[String(item.id)] ?? null;
            const label = snapshotOptionLabel(item, customName);
            const checked = selectedIds.has(item.id);
            return (
              <div
                key={item.id}
                className={`android-snapshot-check-row${checked ? " selected" : ""}`}
              >
                {renamingId === item.id ? (
                  <div className="android-snapshot-rename-row">
                    <input
                      autoFocus
                      className="android-input android-snapshot-rename-input"
                      placeholder="快照名称，留空恢复默认"
                      value={renameDraft}
                      onChange={(event) => onRenameDraftChange(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter") onCommitRename(item.id);
                        if (event.key === "Escape") onCancelRename();
                      }}
                    />
                    <button
                      aria-label="保存名称"
                      className="android-icon-button android-snapshot-export-button"
                      type="button"
                      onClick={() => onCommitRename(item.id)}
                    >
                      <Check size={16} />
                    </button>
                    <button
                      aria-label="取消改名"
                      className="android-icon-button android-snapshot-export-button"
                      type="button"
                      onClick={onCancelRename}
                    >
                      <X size={16} />
                    </button>
                  </div>
                ) : (
                  <>
                    <label className="android-snapshot-check-toggle">
                      <input
                        checked={checked}
                        disabled={isOpening}
                        type="checkbox"
                        onChange={() => onToggle(item.id)}
                      />
                      <span>{label}</span>
                    </label>
                    <div className="android-snapshot-row-actions">
                      <button
                        aria-label={`重命名快照：${label}`}
                        className="android-icon-button android-snapshot-export-button"
                        disabled={isOpening || renamingId !== null}
                        title="重命名快照"
                        type="button"
                        onClick={() => onStartRename(item)}
                      >
                        <Pencil size={16} />
                      </button>
                      <button
                        aria-label={`导出快照：${label}`}
                        className="android-icon-button android-snapshot-export-button"
                        disabled={isOpening || exportingId !== null || renamingId !== null}
                        title="导出为 Markdown 文档 + 截图"
                        type="button"
                        onClick={() => onExport(item)}
                      >
                        {exportingId === item.id ? (
                          <Loader2 className="spin" size={16} />
                        ) : (
                          <Download size={16} />
                        )}
                      </button>
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="android-empty">暂无快照</div>
      )}
    </div>
  );
}
