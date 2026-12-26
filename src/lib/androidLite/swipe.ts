import type { NormalizedSnapshotNode, ParsedGkdSnapshot } from "../../types/gkdSnapshot";
import type { GkdSwipeArg } from "../../types/ruleDraft";
import type { ComposeSwipeInput } from "../../types/ruleComposer";
import { evaluateGkdSwipeArg } from "../swipeExpression";
import type { GkdCoordinateEnv } from "../swipeExpressionTypes";

function buildCoordinateEnv(
  snapshot: ParsedGkdSnapshot,
  node?: NormalizedSnapshotNode | null,
): GkdCoordinateEnv {
  const sw = snapshot.screenWidth || 1;
  const sh = snapshot.screenHeight || 1;
  if (!node) {
    return {
      left: 0,
      top: 0,
      right: sw,
      bottom: sh,
      width: sw,
      height: sh,
      screenWidth: sw,
      screenHeight: sh,
    };
  }
  const { left, top, right, bottom, width, height } = node.attr;
  return {
    left,
    top,
    right,
    bottom,
    width,
    height,
    screenWidth: sw,
    screenHeight: sh,
  };
}

/**
 * 把 GKD 规则里的精确 swipeArg 反解为组装面板使用的「方向 + 距离百分比 + 时长」。
 * 坐标表达式按官方语义求值：left/top/right/bottom/width/height 取目标节点 bounds，
 * x/y 与 screenWidth/screenHeight 取屏幕；支持 random 与 %。
 * 解析失败时退回保守的上滑 60%，与旧行为保持一致。
 */
export function composeSwipeFromGkd(
  raw: GkdSwipeArg,
  snapshot: ParsedGkdSnapshot,
  node?: NormalizedSnapshotNode | null,
): ComposeSwipeInput {
  const duration = Number.isFinite(raw.duration)
    ? Math.max(1, Math.round(raw.duration))
    : 280;
  const env = buildCoordinateEnv(snapshot, node);
  const evaluated = evaluateGkdSwipeArg(
    { ...raw, duration: Number.isFinite(raw.duration) ? Math.max(1, Math.round(raw.duration)) : 1 },
    env,
  );
  if (!evaluated.ok) {
    return { direction: "up", distancePercent: 60, duration };
  }
  // 原地按压没有方向，退回默认上滑。
  if (evaluated.isPressOnly) {
    return { direction: "up", distancePercent: 60, duration };
  }
  const dx = evaluated.endX - evaluated.startX;
  const dy = evaluated.endY - evaluated.startY;
  const horizontal = Math.abs(dx) > Math.abs(dy);
  const direction: ComposeSwipeInput["direction"] = horizontal
    ? dx < 0
      ? "left"
      : "right"
    : dy < 0
      ? "up"
      : "down";
  const screenWidth = snapshot.screenWidth || 1;
  const screenHeight = snapshot.screenHeight || 1;
  const distance = horizontal
    ? Math.abs(dx) / screenWidth
    : Math.abs(dy) / screenHeight;
  return {
    direction,
    distancePercent: Math.round(Math.min(1, Math.max(0.05, distance)) * 100),
    duration,
  };
}
