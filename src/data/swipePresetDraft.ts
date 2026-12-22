import type { GkdPosition, SwipeDraftConfig } from "../types/ruleDraft";

export type PresetDirection = "up" | "down" | "left" | "right";

function formatRatio(ratio: number): string {
  const fixed = ratio.toFixed(2);
  return String(parseFloat(fixed));
}

function ratioExpression(base: string, ratio: number): string {
  return `${base} * ${formatRatio(ratio)}`;
}

/**
 * 生成某方向的标准预设滑动草稿：screen 用 x/y 键，node 用 left/top 键。
 * 产出对象不包含 null 键。
 */
export function buildPresetSwipeDraft(
  direction: PresetDirection,
  anchor: "screen" | "node",
  duration?: number,
): SwipeDraftConfig {
  const resolvedDuration =
    duration === undefined ? (anchor === "screen" ? 280 : 200) : duration;

  const horizontalBase = anchor === "screen" ? "screenWidth" : "width";
  const verticalBase = anchor === "screen" ? "screenHeight" : "height";
  const horizontalKey: keyof GkdPosition = anchor === "screen" ? "x" : "left";
  const verticalKey: keyof GkdPosition = anchor === "screen" ? "y" : "top";

  let startHorizontal: number;
  let startVertical: number;
  let endHorizontal: number;
  let endVertical: number;
  if (anchor === "screen") {
    if (direction === "up") {
      startHorizontal = 0.5;
      startVertical = 0.72;
      endHorizontal = 0.5;
      endVertical = 0.28;
    } else if (direction === "down") {
      startHorizontal = 0.5;
      startVertical = 0.28;
      endHorizontal = 0.5;
      endVertical = 0.72;
    } else if (direction === "left") {
      startHorizontal = 0.82;
      startVertical = 0.5;
      endHorizontal = 0.18;
      endVertical = 0.5;
    } else {
      startHorizontal = 0.18;
      startVertical = 0.5;
      endHorizontal = 0.82;
      endVertical = 0.5;
    }
  } else if (direction === "up") {
    startHorizontal = 0.5;
    startVertical = 0.82;
    endHorizontal = 0.5;
    endVertical = 0.18;
  } else if (direction === "down") {
    startHorizontal = 0.5;
    startVertical = 0.18;
    endHorizontal = 0.5;
    endVertical = 0.82;
  } else if (direction === "left") {
    startHorizontal = 0.82;
    startVertical = 0.5;
    endHorizontal = 0.18;
    endVertical = 0.5;
  } else {
    startHorizontal = 0.18;
    startVertical = 0.5;
    endHorizontal = 0.82;
    endVertical = 0.5;
  }

  const start: GkdPosition = {};
  const end: GkdPosition = {};
  start[horizontalKey] = ratioExpression(horizontalBase, startHorizontal);
  start[verticalKey] = ratioExpression(verticalBase, startVertical);
  end[horizontalKey] = ratioExpression(horizontalBase, endHorizontal);
  end[verticalKey] = ratioExpression(verticalBase, endVertical);

  return { anchor, direction, start, end, duration: resolvedDuration };
}
