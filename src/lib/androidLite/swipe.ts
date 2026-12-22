import type { ParsedGkdSnapshot } from "../../types/gkdSnapshot";
import type { GkdSwipeArg } from "../../types/ruleDraft";
import type { ComposeSwipeInput } from "../../types/ruleComposer";

/**
 * 把 GKD 规则里的精确 swipeArg 反解为组装面板使用的「方向 + 距离百分比 + 时长」。
 * 解析失败时退回保守的上滑 60%，与旧行为保持一致。
 */
export function composeSwipeFromGkd(
  raw: GkdSwipeArg,
  snapshot: ParsedGkdSnapshot,
): ComposeSwipeInput {
  const evalCoord = (value: string | number | undefined): number | null => {
    if (typeof value === "number" && Number.isFinite(value)) return value;
    if (typeof value !== "string") return null;
    const sw = snapshot.screenWidth || 1;
    const sh = snapshot.screenHeight || 1;
    const expr = value
      .replace(/screenWidth/g, String(sw))
      .replace(/screenHeight/g, String(sh))
      .replace(/\bwidth\b/g, String(sw))
      .replace(/\bheight\b/g, String(sh))
      .replace(/\s+/g, "");
    if (!/^[0-9+*/().-]+$/.test(expr)) return null;
    try {
      const result = Function("return (" + expr + ")")();
      return typeof result === "number" && Number.isFinite(result) ? result : null;
    } catch {
      return null;
    }
  };
  const coord = (p: typeof raw.start, axis: "x" | "y"): number | null => {
    const direct = axis === "x" ? p.x ?? p.left : p.y ?? p.top;
    if (direct !== undefined) return evalCoord(direct);
    const edge = axis === "x" ? p.right : p.bottom;
    if (edge === undefined) return null;
    const value = evalCoord(edge);
    if (value === null) return null;
    return (axis === "x" ? snapshot.screenWidth : snapshot.screenHeight) - value;
  };
  const x1 = coord(raw.start, "x");
  const y1 = coord(raw.start, "y");
  const x2 = coord(raw.end ?? raw.start, "x");
  const y2 = coord(raw.end ?? raw.start, "y");
  const duration = Number.isFinite(raw.duration)
    ? Math.max(1, Math.round(raw.duration))
    : 280;
  if (x1 === null || y1 === null || x2 === null || y2 === null) {
    return { direction: "up", distancePercent: 60, duration };
  }
  const dx = x2 - x1;
  const dy = y2 - y1;
  const horizontal = Math.abs(dx) > Math.abs(dy);
  const direction: ComposeSwipeInput["direction"] = horizontal
    ? dx < 0
      ? "left"
      : "right"
    : dy < 0
      ? "up"
      : "down";
  const distance = horizontal
    ? Math.abs(dx) / (snapshot.screenWidth || 1)
    : Math.abs(dy) / (snapshot.screenHeight || 1);
  return {
    direction,
    distancePercent: Math.round(Math.min(1, Math.max(0.05, distance)) * 100),
    duration,
  };
}
