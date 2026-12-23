/** Split from SwipeTrajectoryBar.tsx — behavior preserved; public API is re-exported by ./SwipeTrajectoryBar. */
import { useEffect, useRef, useState } from "react";
import { Copy } from "lucide-react";
import { isAiCandidateSwipeTweaked } from "./AndroidAiShared";
import { evaluateSwipeGuardrails, resolveSwipeDraftToArg, type SwipeSoftWarning } from "../lib/swipeGuardrails";
import type { SwipeDraftConfig } from "../types/ruleDraft";
import { DIRECTION_BUTTONS, SwipeTrajectoryBarProps, applySwipeDirectionPreset, formatResolveErrorKey, isSwipeOutsideTriggerNode, resolveSwipeAxisKeys, resolveSwipeDraftDirection, setAxisValue, switchSwipeAnchorDraft, validateSwipeDraftFields } from "./swipeTrajectoryBarLogic";
import { SwipeExpressionField } from "./swipeTrajectoryBarExpression";

export function SwipeTrajectoryBar({
  snapshot,
  triggerNode,
  triggerSummary,
  draft,
  guardrailRule,
  aiCandidate,
  focusErrorTrigger,
  readOnlyPressOnly,
  repickArmed = false,
  onToggleRepick,
  extraFeatures,
  addFeatureArmed = false,
  onToggleAddFeature,
  onRemoveExtraFeature,
  onDraftChange,
  onRestoreAiSwipe,
  onCopyRule,
  copyRuleDisabled = false,
}: SwipeTrajectoryBarProps) {
  const [anchorSwitchNotice, setAnchorSwitchNotice] = useState<string | null>(
    null,
  );
  const [undoEntry, setUndoEntry] = useState<{
    before: SwipeDraftConfig;
    after: SwipeDraftConfig;
  } | null>(null);
  const detailsRef = useRef<HTMLDetailsElement | null>(null);
  const durationInputRef = useRef<HTMLInputElement | null>(null);
  const startHInputRef = useRef<HTMLInputElement | null>(null);
  const startVInputRef = useRef<HTMLInputElement | null>(null);
  const endHInputRef = useRef<HTMLInputElement | null>(null);
  const endVInputRef = useRef<HTMLInputElement | null>(null);

  const hasAiSwipeCandidate = Boolean(aiCandidate);
  const isAiTweaked = isAiCandidateSwipeTweaked(aiCandidate);

  const axisKeys = resolveSwipeAxisKeys(draft);
  const fieldErrors = validateSwipeDraftFields(draft);
  const resolved = resolveSwipeDraftToArg(draft);
  let hardErrors: string[] = [];
  let softWarnings: SwipeSoftWarning[] = [];
  if (!resolved.ok) {
    const fromFields = [
      fieldErrors.duration,
      fieldErrors.startHorizontal,
      fieldErrors.startVertical,
      fieldErrors.endHorizontal,
      fieldErrors.endVertical,
    ].filter((item): item is string => Boolean(item));
    const coveredKeys: Record<string, true> = {
      duration: true,
      [`start.${axisKeys.horizontalKey}`]: true,
      [`start.${axisKeys.verticalKey}`]: true,
      [`end.${axisKeys.horizontalKey}`]: true,
      [`end.${axisKeys.verticalKey}`]: true,
    };
    const extras = Object.keys(resolved.errors)
      .filter((key) => coveredKeys[key] !== true)
      .map((key) => `${formatResolveErrorKey(key)}：${resolved.errors[key]}`);
    hardErrors = [...fromFields, ...extras];
    if (hardErrors.length === 0) {
      hardErrors = ["滑动轨迹草稿不完整，请检查高级设置"];
    }
  } else {
    const report = evaluateSwipeGuardrails({
      swipeArg: resolved.swipeArg,
      snapshot,
      triggerNode,
      rule: guardrailRule,
    });
    hardErrors = report.hardErrors;
    softWarnings = report.softWarnings;
  }

  useEffect(() => {
    if (!focusErrorTrigger) return;
    if (hardErrors.length === 0) return;
    if (detailsRef.current) {
      detailsRef.current.open = true;
    }
    const targetInput =
      (fieldErrors.duration ? durationInputRef.current : null) ??
      (fieldErrors.startHorizontal ? startHInputRef.current : null) ??
      (fieldErrors.startVertical ? startVInputRef.current : null) ??
      (fieldErrors.endHorizontal ? endHInputRef.current : null) ??
      (fieldErrors.endVertical ? endVInputRef.current : null) ??
      startHInputRef.current ??
      durationInputRef.current;
    if (targetInput) {
      targetInput.focus();
      if (typeof targetInput.scrollIntoView === "function") {
        targetInput.scrollIntoView({ block: "nearest" });
      }
    }
  }, [
    focusErrorTrigger,
    hardErrors.length,
    fieldErrors.duration,
    fieldErrors.startHorizontal,
    fieldErrors.startVertical,
    fieldErrors.endHorizontal,
    fieldErrors.endVertical,
  ]);

  useEffect(() => {
    if (!undoEntry) return;
    if (JSON.stringify(draft) !== JSON.stringify(undoEntry.after)) {
      setUndoEntry(null);
    }
  }, [draft, undoEntry]);

  if (!triggerNode && !hasAiSwipeCandidate) {
    return (
      <section className="swipe-trajectory-bar" aria-label="滑动轨迹">
        <div className="swipe-guide-card">
          第 1 步：请先在截图上点选需要识别的触发节点（如「广告」标签），选完后自动展开滑动方向与轨迹微调。
        </div>
      </section>
    );
  }

  const activeDirection = resolveSwipeDraftDirection(
    draft,
    snapshot,
    triggerNode,
  );
  const durationLabel =
    typeof draft.duration === "string" && draft.duration.trim() === ""
      ? "?"
      : String(draft.duration);
  const preserveOtherKeys = draft.anchor === "custom";
  const horizontalLabel = axisKeys.horizontalKey;
  const verticalLabel = axisKeys.verticalKey;

  const changePosition = (
    which: "start" | "end",
    axis: "horizontal" | "vertical",
    value: string,
  ): void => {
    const key =
      axis === "horizontal" ? axisKeys.horizontalKey : axisKeys.verticalKey;
    onDraftChange({
      ...draft,
      [which]: setAxisValue(
        draft[which],
        axis,
        key,
        value,
        preserveOtherKeys,
      ),
    });
  };

  const applyTrackChange = (next: SwipeDraftConfig): void => {
    if (JSON.stringify(next) === JSON.stringify(draft)) return;
    setUndoEntry({ before: draft, after: next });
    onDraftChange(next);
  };

  return (
    <section className="swipe-trajectory-bar" aria-label="滑动轨迹">
      <div className="swipe-trigger-row">
        <span className="swipe-trigger-text">
          {addFeatureArmed
            ? "添加补充特征：在截图上拖动放大镜选另一个特征节点"
            : repickArmed
              ? "重选触发节点：在截图上拖动放大镜瞄准新节点"
              : `触发节点：${triggerSummary || "已选触发节点"}`}
        </span>
        {!hasAiSwipeCandidate && (onToggleRepick || onToggleAddFeature) && (
          <span className="swipe-trigger-actions">
            {onToggleRepick && (
              <button
                aria-pressed={repickArmed}
                className={`swipe-repick-btn ${repickArmed ? "is-active" : ""}`}
                type="button"
                onClick={onToggleRepick}
              >
                {repickArmed ? "取消重选" : "重选节点"}
              </button>
            )}
            {onToggleAddFeature && (
              <button
                aria-pressed={addFeatureArmed}
                className={`swipe-repick-btn ${addFeatureArmed ? "is-active" : ""}`}
                disabled={!addFeatureArmed && (extraFeatures?.length ?? 0) >= 4}
                type="button"
                onClick={onToggleAddFeature}
              >
                {addFeatureArmed ? "取消加特征" : "+ 加特征"}
              </button>
            )}
          </span>
        )}
        {readOnlyPressOnly && (
          <span className="swipe-chip swipe-chip-readonly">
            只读兼容（省略 end）
          </span>
        )}
        {isAiTweaked && (
          <span className="swipe-tweaked-wrap">
            <span className="swipe-chip swipe-chip-accent">已微调 AI 轨迹</span>
            {onRestoreAiSwipe && (
              <button
                className="swipe-chip-btn swipe-restore-btn"
                type="button"
                onClick={onRestoreAiSwipe}
              >
                恢复 AI 原轨迹
              </button>
            )}
          </span>
        )}
      </div>

      {extraFeatures && extraFeatures.length > 0 && (
        <div className="gkd-feature-chips" aria-label="补充特征节点">
          {extraFeatures.map((item, idx) => (
            <span key={item.id} className="gkd-feature-chip">
              <span>
                特征 {idx + 2}：{item.label}
              </span>
              {onRemoveExtraFeature && (
                <button
                  aria-label={`移除特征 ${item.label}`}
                  className="gkd-feature-chip-remove"
                  type="button"
                  onClick={() => onRemoveExtraFeature(item.id)}
                >
                  ×
                </button>
              )}
            </span>
          ))}
        </div>
      )}

      <div className="swipe-bar-controls">
        <div
          aria-label="滑动方向预设"
          className="swipe-direction-group"
          role="group"
        >
          {DIRECTION_BUTTONS.map((item) => (
            <button
              key={item.key}
              aria-pressed={activeDirection === item.key}
              className={`swipe-chip-btn${
                activeDirection === item.key ? " is-active" : ""
              }`}
              type="button"
              onClick={() => {
                setAnchorSwitchNotice(null);
                applyTrackChange(applySwipeDirectionPreset(draft, item.key));
              }}
            >
              {item.label}
            </button>
          ))}
        </div>
        <div
          aria-label="坐标基准"
          className="swipe-anchor-group"
          role="group"
        >
          <button
            aria-pressed={draft.anchor === "screen"}
            className={`swipe-chip-btn${
              draft.anchor === "screen" ? " is-active" : ""
            }`}
            type="button"
            onClick={() => {
              if (draft.anchor === "screen") return;
              setAnchorSwitchNotice(null);
              const next = switchSwipeAnchorDraft(
                draft,
                "screen",
                snapshot,
                triggerNode,
              );
              if (next === draft) {
                setAnchorSwitchNotice(
                  "当前轨迹表达式无法换算为屏幕比例，已保留原草稿；请先修正高级表达式后再切换。",
                );
                return;
              }
              applyTrackChange(next);
            }}
          >
            按屏幕
          </button>
          <button
            aria-pressed={draft.anchor === "node"}
            className={`swipe-chip-btn${
              draft.anchor === "node" ? " is-active" : ""
            }`}
            type="button"
            onClick={() => {
              if (draft.anchor === "node") return;
              const next = switchSwipeAnchorDraft(
                draft,
                "node",
                snapshot,
                triggerNode,
              );
              if (next === draft) {
                setAnchorSwitchNotice(
                  "当前轨迹表达式无法换算到按节点坐标，已保留原草稿；请先修正高级表达式后再切换。",
                );
                return;
              }
              const outside = isSwipeOutsideTriggerNode(
                draft,
                snapshot,
                triggerNode,
              );
              setAnchorSwitchNotice(
                outside
                  ? "当前起终点部分落在触发节点边界外，已按节点比例反算；可拖动圆点微调或点击方向预设重置到节点内。"
                  : null,
              );
              applyTrackChange(next);
            }}
          >
            按节点
          </button>
          {draft.anchor === "custom" && (
            <span className="swipe-chip swipe-chip-readonly">
              自定义表达式
            </span>
          )}
        </div>
        {undoEntry && (
          <button
            className="swipe-chip-btn swipe-undo-btn"
            type="button"
            onClick={() => {
              const previous = undoEntry.before;
              setUndoEntry(null);
              setAnchorSwitchNotice(null);
              onDraftChange(previous);
            }}
          >
            撤销轨迹修改
          </button>
        )}
      </div>

      {anchorSwitchNotice && (
        <div className="swipe-anchor-notice" role="status">
          <span>{anchorSwitchNotice}</span>
          <button
            aria-label="关闭提示"
            className="swipe-anchor-notice-close"
            type="button"
            onClick={() => setAnchorSwitchNotice(null)}
          >
            ×
          </button>
        </div>
      )}
      {hardErrors.length > 0 && (
        <div className="swipe-hard-errors" role="alert">
          <strong>需要修正：</strong>
          {hardErrors.join("；")}
        </div>
      )}
      {softWarnings.length > 0 && (
        <div className="swipe-soft-warnings" role="status">
          {softWarnings.slice(0, 2).map((warning) => (
            <span key={warning.code} className="swipe-soft-warning">
              ⚠ {warning.label}：{warning.reason}
            </span>
          ))}
        </div>
      )}

      <details ref={detailsRef} className="swipe-advanced">
        <summary>
          高级设置：时长 {durationLabel}ms 与坐标表达式
        </summary>
        <div className="swipe-advanced-grid">
          <label className="swipe-field">
            <span>
              时长（ms）
              <span aria-hidden="true" className="swipe-field-required">
                *
              </span>
            </span>
            <input
              ref={durationInputRef}
              aria-invalid={Boolean(fieldErrors.duration)}
              aria-required="true"
              className={`swipe-field-input${
                fieldErrors.duration ? " is-invalid" : ""
              }`}
              inputMode="numeric"
              required
              type="text"
              value={String(draft.duration)}
              onChange={(event) => {
                setAnchorSwitchNotice(null);
                onDraftChange({ ...draft, duration: event.target.value });
              }}
            />
            {fieldErrors.duration && (
              <small className="swipe-field-error" role="alert">
                {fieldErrors.duration}
              </small>
            )}
          </label>
          <SwipeExpressionField
            error={fieldErrors.startHorizontal}
            inputRef={startHInputRef}
            label={`起点水平（${horizontalLabel}）`}
            value={draft.start[axisKeys.horizontalKey]}
            onChange={(value) => {
              setAnchorSwitchNotice(null);
              changePosition("start", "horizontal", value);
            }}
          />
          <SwipeExpressionField
            error={fieldErrors.startVertical}
            inputRef={startVInputRef}
            label={`起点垂直（${verticalLabel}）`}
            value={draft.start[axisKeys.verticalKey]}
            onChange={(value) => {
              setAnchorSwitchNotice(null);
              changePosition("start", "vertical", value);
            }}
          />
          <SwipeExpressionField
            error={fieldErrors.endHorizontal}
            inputRef={endHInputRef}
            label={`终点水平（${horizontalLabel}）`}
            value={draft.end[axisKeys.horizontalKey]}
            onChange={(value) => {
              setAnchorSwitchNotice(null);
              changePosition("end", "horizontal", value);
            }}
          />
          <SwipeExpressionField
            error={fieldErrors.endVertical}
            inputRef={endVInputRef}
            label={`终点垂直（${verticalLabel}）`}
            value={draft.end[axisKeys.verticalKey]}
            onChange={(value) => {
              setAnchorSwitchNotice(null);
              changePosition("end", "vertical", value);
            }}
          />
        </div>
      </details>
      {onCopyRule && (
        <div className="swipe-copy-rule-row">
          <button
            className="android-button android-button-primary swipe-copy-rule-btn"
            disabled={copyRuleDisabled}
            type="button"
            onClick={onCopyRule}
          >
            <Copy size={14} />
            <span>复制规则</span>
          </button>
          <span>复制当前滑动规则的 JSON5，可直接粘贴到 GKD 本地订阅</span>
        </div>
      )}
    </section>
  );
}
