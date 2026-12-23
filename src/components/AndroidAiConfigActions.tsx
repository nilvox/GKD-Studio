import { KeyRound, RefreshCw, Trash2 } from "lucide-react";

export interface AndroidAiConfigActionsProps {
  loading: boolean;
  canDelete: boolean;
  onSave: () => void;
  onTest: () => void;
  onDelete: () => void;
  onClear: () => void;
}

export function AndroidAiConfigActions({
  loading,
  canDelete,
  onSave,
  onTest,
  onDelete,
  onClear,
}: AndroidAiConfigActionsProps) {
  return (
    <div className="android-action-row">
      <button
        className="android-button android-button-primary"
        type="button"
        onClick={onSave}
      >
        <KeyRound size={16} />
        保存
      </button>
      <button
        className="android-button"
        disabled={loading}
        type="button"
        onClick={onTest}
      >
        {loading ? <RefreshCw className="spin" size={16} /> : <RefreshCw size={16} />}
        测试连接
      </button>
      <button
        className="android-button"
        disabled={!canDelete}
        type="button"
        onClick={onDelete}
      >
        <Trash2 size={16} />
        删除当前
      </button>
      <button className="android-button" type="button" onClick={onClear}>
        <Trash2 size={16} />
        清空当前
      </button>
    </div>
  );
}
