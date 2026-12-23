/** Split from SwipeTrajectoryBar.tsx — behavior preserved; public API is re-exported by ./SwipeTrajectoryBar. */
import type { AiRuleCandidate } from "../lib/aiModel";
import { buildPresetSwipeDraft, detectSwipeAnchor, evaluateGkdSwipeArg, pixelsToSwipeArg, validateGkdCoordinateExpression } from "../lib/swipeExpression";
import { buildCoordinateEnv, resolveSwipeDraftToArg } from "../lib/swipeGuardrails";
import type { NormalizedSnapshotNode, ParsedGkdSnapshot } from "../types/gkdSnapshot";
import type { GkdCoordValue, GkdPosition, GkdSwipeArg, RuleDraft, SwipeDirectionPreset, SwipeDraftConfig } from "../types/ruleDraft";

export const DIRECTION_BUTTONS: ReadonlyArray<{
  key: "up" | "down" | "left" | "right";
  label: string;
}> = [
  { key: "up", label: "↑ 上滑" },
  { key: "down", label: "↓ 下滑" },
  { key: "left", label: "← 左滑" },
  { key: "right", label: "→ 右滑" },
];

export const HORIZONTAL_KEYS: readonly (keyof GkdPosition)[] = ["left", "right", "x"];

export const VERTICAL_KEYS: readonly (keyof GkdPosition)[] = ["top", "bottom", "y"];

export interface SwipeAxisKeys {
  horizontalKey: keyof GkdPosition;
  verticalKey: keyof GkdPosition;
}

export interface SwipeDraftFieldErrors {
  duration?: string;
  startHorizontal?: string;
  startVertical?: string;
  endHorizontal?: string;
  endVertical?: string;
}

export interface SwipeTrajectoryBarProps {
  snapshot: ParsedGkdSnapshot;
  triggerNode: NormalizedSnapshotNode | null;
  triggerSummary: string;
  draft: SwipeDraftConfig;
  guardrailRule?: Partial<RuleDraft>;
  aiCandidate?: AiRuleCandidate | null;
  /** 外部点击测试/复制/导出遇到非法滑动草稿时递增，自动展开高级表单并聚焦首个错误字段。 */
  focusErrorTrigger?: number;
  /** 省略 end 的存量原地按压规则：显式标注只读兼容。 */
  readOnlyPressOnly?: boolean;
  /** 滑动模式下已选触发节点后，是否已解锁画布放大镜重选触发节点。 */
  repickArmed?: boolean;
  onToggleRepick?: () => void;
  /** 用户补充的联合特征节点（AND 必须同时出现）。 */
  extraFeatures?: Array<{ id: number; label: string }>;
  addFeatureArmed?: boolean;
  onToggleAddFeature?: () => void;
  onRemoveExtraFeature?: (nodeId: number) => void;
  onDraftChange: (nextDraft: SwipeDraftConfig) => void;
  onRestoreAiSwipe?: () => void;
  /** 复制当前滑动规则的 GKD JSON5。 */
  onCopyRule?: () => void;
  copyRuleDisabled?: boolean;
}

export function resolveSwipeAxisKeys(draft: SwipeDraftConfig): SwipeAxisKeys {
  if (draft.anchor === "screen") {
    return { horizontalKey: "x", verticalKey: "y" };
  }
  if (draft.anchor === "node") {
    return { horizontalKey: "left", verticalKey: "top" };
  }
  const findKey = (
    keys: readonly (keyof GkdPosition)[],
    fallback: keyof GkdPosition,
  ): keyof GkdPosition => {
    for (let i = 0; i < keys.length; i += 1) {
      const key = keys[i];
      if (draft.start[key] !== undefined && draft.end[key] !== undefined) {
        return key;
      }
    }
    for (let i = 0; i < keys.length; i += 1) {
      const key = keys[i];
      if (draft.start[key] !== undefined) return key;
    }
    for (let i = 0; i < keys.length; i += 1) {
      const key = keys[i];
      if (draft.end[key] !== undefined) return key;
    }
    return fallback;
  };
  return {
    horizontalKey: findKey(HORIZONTAL_KEYS, "x"),
    verticalKey: findKey(VERTICAL_KEYS, "y"),
  };
}

export function parseSwipeDraftDuration(
  draft: SwipeDraftConfig,
): number | null {
  const raw = draft.duration;
  if (typeof raw === "number") {
    return Number.isSafeInteger(raw) && raw > 0 ? raw : null;
  }
  const trimmed = raw.trim();
  if (!/^[0-9]+$/.test(trimmed)) return null;
  const value = Number(trimmed);
  return Number.isSafeInteger(value) && value > 0 ? value : null;
}

export function validateAxisExpression(
  value: GkdCoordValue | undefined,
): string | undefined {
  if (value === undefined) return "请填写坐标表达式";
  if (typeof value === "string" && value.trim() === "") {
    return "请填写坐标表达式";
  }
  const compiled = validateGkdCoordinateExpression(value);
  if (!compiled.ok) return compiled.error;
  return undefined;
}

export function validateSwipeDraftFields(
  draft: SwipeDraftConfig,
): SwipeDraftFieldErrors {
  const errors: SwipeDraftFieldErrors = {};
  if (parseSwipeDraftDuration(draft) === null) {
    errors.duration = "时长必须是正整数（毫秒）";
  }
  const { horizontalKey, verticalKey } = resolveSwipeAxisKeys(draft);
  const startH = validateAxisExpression(draft.start[horizontalKey]);
  const startV = validateAxisExpression(draft.start[verticalKey]);
  const endH = validateAxisExpression(draft.end[horizontalKey]);
  const endV = validateAxisExpression(draft.end[verticalKey]);
  if (startH) errors.startHorizontal = startH;
  if (startV) errors.startVertical = startV;
  if (endH) errors.endHorizontal = endH;
  if (endV) errors.endVertical = endV;
  return errors;
}

export function applySwipeDirectionPreset(
  draft: SwipeDraftConfig,
  direction: "up" | "down" | "left" | "right",
): SwipeDraftConfig {
  const anchor: "screen" | "node" =
    draft.anchor === "node" ? "node" : "screen";
  const duration =
    parseSwipeDraftDuration(draft) ?? (anchor === "screen" ? 280 : 200);
  return buildPresetSwipeDraft(direction, anchor, duration);
}

export function directionFromEvaluation(
  swipeArg: GkdSwipeArg,
  snapshot: ParsedGkdSnapshot,
  triggerNode: NormalizedSnapshotNode | null,
): SwipeDirectionPreset {
  const evaluation = evaluateGkdSwipeArg(
    swipeArg,
    buildCoordinateEnv(snapshot, triggerNode),
  );
  if (!evaluation.ok || evaluation.isPressOnly) return "custom";
  return evaluation.direction === "custom" ? "custom" : evaluation.direction;
}

/** 把一份 GkdSwipeArg 转成轨迹条可编辑的草稿（用于 AI 候选原地微调）。 */
export function draftFromSwipeArg(
  swipeArg: GkdSwipeArg,
  snapshot: ParsedGkdSnapshot,
  triggerNode: NormalizedSnapshotNode | null,
): SwipeDraftConfig {
  return {
    anchor: detectSwipeAnchor(swipeArg),
    direction: directionFromEvaluation(swipeArg, snapshot, triggerNode),
    start: { ...swipeArg.start },
    end: swipeArg.end ? { ...swipeArg.end } : {},
    duration: swipeArg.duration,
  };
}

/**
 * 切换坐标基准时，按当前快照像素位置反算等效比例，尽量保持箭头视觉位置不跳变。
 * 当前草稿无法求值时退回该基准的安全预设轨迹。
 */
export function switchSwipeAnchorDraft(
  draft: SwipeDraftConfig,
  nextAnchor: "screen" | "node",
  snapshot: ParsedGkdSnapshot,
  triggerNode: NormalizedSnapshotNode | null,
): SwipeDraftConfig {
  if (draft.anchor === nextAnchor) return draft;
  const env = buildCoordinateEnv(snapshot, triggerNode);
  const duration =
    parseSwipeDraftDuration(draft) ??
    (nextAnchor === "screen" ? 280 : 200);
  const resolved = resolveSwipeDraftToArg(draft);
  if (resolved.ok) {
    const evaluation = evaluateGkdSwipeArg(resolved.swipeArg, env);
    if (evaluation.ok) {
      const nextArg = pixelsToSwipeArg(
        {
          startX: evaluation.startX,
          startY: evaluation.startY,
          endX: evaluation.endX,
          endY: evaluation.endY,
        },
        nextAnchor,
        env,
        duration,
      );
      return {
        anchor: nextAnchor,
        direction: directionFromEvaluation(nextArg, snapshot, triggerNode),
        start: nextArg.start,
        end: nextArg.end ?? {},
        duration: nextArg.duration,
      };
    }
  }
  return draft;
}

export function resolveSwipeDraftDirection(
  draft: SwipeDraftConfig,
  snapshot: ParsedGkdSnapshot,
  triggerNode: NormalizedSnapshotNode | null,
): SwipeDirectionPreset {
  const resolved = resolveSwipeDraftToArg(draft);
  if (!resolved.ok) return draft.direction;
  return directionFromEvaluation(resolved.swipeArg, snapshot, triggerNode);
}

export function setAxisValue(
  position: GkdPosition,
  axis: "horizontal" | "vertical",
  key: keyof GkdPosition,
  value: string,
  preserveOtherKeys: boolean,
): GkdPosition {
  const next: GkdPosition = { ...position };
  if (!preserveOtherKeys) {
    const keys = axis === "horizontal" ? HORIZONTAL_KEYS : VERTICAL_KEYS;
    for (let i = 0; i < keys.length; i += 1) {
      const candidate = keys[i];
      if (candidate !== key) delete next[candidate];
    }
  }
  next[key] = value;
  return next;
}

export const FIELD_ERROR_KEY_LABELS: Record<string, string> = {
  duration: "时长",
  "start.x": "起点水平坐标",
  "start.y": "起点垂直坐标",
  "end.x": "终点水平坐标",
  "end.y": "终点垂直坐标",
  "start.left": "起点水平坐标",
  "start.top": "起点垂直坐标",
  "end.left": "终点水平坐标",
  "end.top": "终点垂直坐标",
  "start.right": "起点水平坐标",
  "start.bottom": "起点垂直坐标",
  "end.right": "终点水平坐标",
  "end.bottom": "终点垂直坐标",
};

export function formatResolveErrorKey(key: string): string {
  return FIELD_ERROR_KEY_LABELS[key] ?? key;
}

/**
 * 判断切换到「按节点滑动」反算等效坐标时，原轨迹起终点是否落在触发节点边界外。
 */
export function isSwipeOutsideTriggerNode(
  draft: SwipeDraftConfig,
  snapshot: ParsedGkdSnapshot,
  triggerNode: NormalizedSnapshotNode | null,
): boolean {
  if (!triggerNode) return false;
  const resolved = resolveSwipeDraftToArg(draft);
  if (!resolved.ok) return false;
  const evaluation = evaluateGkdSwipeArg(
    resolved.swipeArg,
    buildCoordinateEnv(snapshot, triggerNode),
  );
  if (!evaluation.ok) return false;
  const { left, top, right, bottom } = triggerNode.attr;
  const startOutside =
    evaluation.startX < left ||
    evaluation.startX > right ||
    evaluation.startY < top ||
    evaluation.startY > bottom;
  const endOutside =
    !evaluation.isPressOnly &&
    (evaluation.endX < left ||
      evaluation.endX > right ||
      evaluation.endY < top ||
      evaluation.endY > bottom);
  return startOutside || endOutside;
}
