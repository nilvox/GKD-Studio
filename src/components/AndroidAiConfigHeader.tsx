export interface AndroidAiConfigHeaderProps {
  onClose: () => void;
}

export function AndroidAiConfigHeader({ onClose }: AndroidAiConfigHeaderProps) {
  return (
    <div className="android-dialog-head">
      <div>
        <h2>模型配置</h2>
      </div>
      <button
        aria-label="关闭"
        className="android-icon-button"
        type="button"
        onClick={onClose}
      >
        ×
      </button>
    </div>
  );
}
