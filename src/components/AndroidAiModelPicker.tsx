import { Check, X } from "lucide-react";
import type { useSheetResize } from "./hooks/useSheetResize";

type ModelPickerSheet = ReturnType<typeof useSheetResize>;

export interface AndroidAiModelPickerProps {
  modelOptions: string[];
  selectedModel: string;
  searchQuery: string;
  sheet: ModelPickerSheet;
  onSearchQueryChange: (value: string) => void;
  onSelect: (model: string) => void;
  onClose: () => void;
}

export function AndroidAiModelPicker({
  modelOptions,
  selectedModel,
  searchQuery,
  sheet,
  onSearchQueryChange,
  onSelect,
  onClose,
}: AndroidAiModelPickerProps) {
  const keyword = searchQuery.trim().toLowerCase();
  const filteredModels = keyword
    ? modelOptions.filter((m) => m.toLowerCase().includes(keyword))
    : modelOptions;
  return (
    <div
      className="sheet-select-backdrop is-open"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        ref={sheet.panelRef}
        style={sheet.panelStyle}
        aria-labelledby="model-picker-sheet-title"
        aria-modal="true"
        className="sheet-select-sheet is-open"
        role="dialog"
      >
        <div
          className="sheet-select-handle sheet-resize-handle"
          {...sheet.handleProps}
        />
        <div className="sheet-select-head">
          <h2 id="model-picker-sheet-title">
            选择模型（{filteredModels.length}/{modelOptions.length}）
          </h2>
          <button
            aria-label="关闭模型列表"
            className="android-icon-button sheet-select-close"
            type="button"
            onClick={onClose}
          >
            <X size={18} />
          </button>
        </div>
        <div className="android-model-picker-search">
          <input
            aria-label="筛选模型"
            className="android-input"
            placeholder="输入关键词筛选，如 deepseek / flash"
            value={searchQuery}
            onChange={(event) => onSearchQueryChange(event.target.value)}
          />
        </div>
        <div className="sheet-select-list" role="listbox">
          {filteredModels.length > 0 ? (
            filteredModels.map((model) => {
              const selected = selectedModel === model;
              return (
                <button
                  key={model}
                  aria-selected={selected}
                  className={[
                    "sheet-select-option",
                    selected ? "is-selected" : "",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                  role="option"
                  type="button"
                  onClick={() => {
                    onSelect(model);
                  }}
                >
                  <span className="sheet-select-indicator" aria-hidden="true">
                    {selected ? <Check size={14} strokeWidth={2.6} /> : null}
                  </span>
                  <span className="sheet-select-label">{model}</span>
                  {selected && <span className="sheet-select-current">当前</span>}
                </button>
              );
            })
          ) : (
            <p className="android-muted" style={{ padding: "12px 4px" }}>
              没有匹配「{searchQuery}」的模型
            </p>
          )}
        </div>
      </section>
    </div>
  );
}
