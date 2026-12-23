/** Split from swipeExpression.ts — behavior preserved; public API is re-exported by ./swipeExpression. */
import type { GkdCoordValue, GkdPosition, GkdSwipeArg, SwipeCoordinateAnchor } from "../types/ruleDraft";
import { CARDINAL_AXIS_TAN, GkdCoordinateEnv, GkdSwipeEvaluation, GkdSwipeEvaluationError, NODE_AXIS_KEYS, NODE_VARIABLES, POSITION_KEYS, REVERSE_AXIS_KEYS, SCREEN_AXIS_KEYS, SCREEN_VARIABLES, SwipeDirection } from "./swipeExpressionTypes";
import { compileExpression, evaluateGkdCoordinateExpression, isIdentifierPart, isIdentifierStart } from "./swipeExpressionParser";

export function readPositionValue(position: GkdPosition, key: keyof GkdPosition): GkdCoordValue | undefined {
  return position[key];
}

/**
 * 求值一个 GKD Position 对象为屏幕像素坐标。
 * 水平优先级 left > right > x，垂直优先级 top > bottom > y；
 * 先对所有已填键做编译校验（含被遮盖键），缺任一轴直接报错。
 */
export function evaluateGkdPosition(
  position: GkdPosition,
  env: GkdCoordinateEnv,
): { ok: true; x: number; y: number; inBounds: boolean } | { ok: false; error: string; field: string } {
  for (let i = 0; i < POSITION_KEYS.length; i += 1) {
    const key = POSITION_KEYS[i];
    const value = readPositionValue(position, key);
    if (value === undefined) continue;
    const compiled = compileExpression(value);
    if (!compiled.ok) {
      return { ok: false, error: `${key} 坐标表达式不合法：${compiled.error}`, field: key };
    }
  }

  let horizontalKey: keyof GkdPosition | null = null;
  if (readPositionValue(position, "left") !== undefined) {
    horizontalKey = "left";
  } else if (readPositionValue(position, "right") !== undefined) {
    horizontalKey = "right";
  } else if (readPositionValue(position, "x") !== undefined) {
    horizontalKey = "x";
  }
  if (horizontalKey === null) {
    return { ok: false, error: "缺少水平坐标（left/right/x 至少一项）", field: "x" };
  }

  let verticalKey: keyof GkdPosition | null = null;
  if (readPositionValue(position, "top") !== undefined) {
    verticalKey = "top";
  } else if (readPositionValue(position, "bottom") !== undefined) {
    verticalKey = "bottom";
  } else if (readPositionValue(position, "y") !== undefined) {
    verticalKey = "y";
  }
  if (verticalKey === null) {
    return { ok: false, error: "缺少垂直坐标（top/bottom/y 至少一项）", field: "y" };
  }

  const horizontal = evaluateGkdCoordinateExpression(
    readPositionValue(position, horizontalKey) as GkdCoordValue,
    env,
  );
  if (!horizontal.ok) {
    return { ok: false, error: `${horizontalKey}：${horizontal.error}`, field: horizontalKey };
  }
  const vertical = evaluateGkdCoordinateExpression(
    readPositionValue(position, verticalKey) as GkdCoordValue,
    env,
  );
  if (!vertical.ok) {
    return { ok: false, error: `${verticalKey}：${vertical.error}`, field: verticalKey };
  }

  let x: number;
  if (horizontalKey === "left") {
    x = env.left + horizontal.value;
  } else if (horizontalKey === "right") {
    x = env.right - horizontal.value;
  } else {
    x = horizontal.value;
  }

  let y: number;
  if (verticalKey === "top") {
    y = env.top + vertical.value;
  } else if (verticalKey === "bottom") {
    y = env.bottom - vertical.value;
  } else {
    y = vertical.value;
  }

  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    return { ok: false, error: "坐标计算结果不是有限数", field: horizontalKey };
  }

  const inBounds = x >= 0 && y >= 0 && x <= env.screenWidth && y <= env.screenHeight;
  return { ok: true, x, y, inBounds };
}

/**
 * 判断轨迹点是否落入系统边缘手势区（左右 10% / 顶底 8%）。
 */
export function isSwipePointInSystemEdgeZone(
  x: number,
  y: number,
  screenWidth: number,
  screenHeight: number,
): boolean {
  const edgeX = screenWidth * 0.1;
  const edgeY = screenHeight * 0.08;
  return (
    x < edgeX ||
    x > screenWidth - edgeX ||
    y < edgeY ||
    y > screenHeight - edgeY
  );
}

export function computeDirection(dx: number, dy: number): SwipeDirection {
  const absX = Math.abs(dx);
  const absY = Math.abs(dy);
  if (absX === 0 && absY === 0) return "custom";
  if (absX > absY) {
    if (absY > absX * CARDINAL_AXIS_TAN) return "custom";
    return dx > 0 ? "right" : "left";
  }
  if (absY > absX) {
    if (absX > absY * CARDINAL_AXIS_TAN) return "custom";
    return dy > 0 ? "down" : "up";
  }
  return "custom";
}

/**
 * 求值 GKD SwipeArg。duration 必须正整数；end 省略时回退为原地按压；
 * end 存在但求值失败时绝不回退到 start，直接返回失败。
 */
export function evaluateGkdSwipeArg(
  swipeArg: GkdSwipeArg,
  env: GkdCoordinateEnv,
): GkdSwipeEvaluation | GkdSwipeEvaluationError {
  if (!Number.isSafeInteger(swipeArg.duration) || swipeArg.duration <= 0) {
    return { ok: false, error: "duration 必须是正整数（> 0）", field: "duration" };
  }

  const start = evaluateGkdPosition(swipeArg.start, env);
  if (!start.ok) {
    return { ok: false, error: `起点不合法：${start.error}`, field: `start.${start.field}` };
  }

  const isPressOnly = swipeArg.end === undefined || swipeArg.end === null;
  let endX = start.x;
  let endY = start.y;
  let endInBounds = start.inBounds;
  if (!isPressOnly) {
    const end = evaluateGkdPosition(swipeArg.end as GkdPosition, env);
    if (!end.ok) {
      return { ok: false, error: `终点不合法：${end.error}`, field: `end.${end.field}` };
    }
    endX = end.x;
    endY = end.y;
    endInBounds = end.inBounds;
  }

  const dx = endX - start.x;
  const dy = endY - start.y;
  const distancePx = Math.sqrt(dx * dx + dy * dy);
  const direction = computeDirection(dx, dy);
  const inBounds = start.inBounds && endInBounds;

  return {
    ok: true,
    startX: start.x,
    startY: start.y,
    endX,
    endY,
    startInBounds: start.inBounds,
    endInBounds,
    inBounds,
    distancePx,
    direction,
    isPressOnly,
  };
}

/** 保留最多 2 位小数并去掉末尾无意义零，如 0.50 -> "0.5"、0 -> "0"。 */
export function formatRatioNumber(ratio: number): string {
  const fixed = ratio.toFixed(2);
  return String(parseFloat(fixed));
}

export function ratioExpression(base: string, ratio: number): string {
  return `${base} * ${formatRatioNumber(ratio)}`;
}

/** 将截图像素点转换为两位小数正向比例表达式对象（无 null 键）。 */
export function pixelsToSwipeArg(
  points: { startX: number; startY: number; endX: number; endY: number },
  anchor: "screen" | "node",
  env: GkdCoordinateEnv,
  duration: number,
): GkdSwipeArg {
  const toExpression = (pixel: number, axis: "x" | "y"): string => {
    if (anchor === "screen") {
      const size = axis === "x" ? env.screenWidth : env.screenHeight;
      const base = axis === "x" ? "screenWidth" : "screenHeight";
      const ratio = size === 0 ? 0 : pixel / size;
      return ratioExpression(base, ratio);
    }
    const origin = axis === "x" ? env.left : env.top;
    const size = axis === "x" ? env.width : env.height;
    const base = axis === "x" ? "width" : "height";
    const ratio = size === 0 ? 0 : (pixel - origin) / size;
    return ratioExpression(base, ratio);
  };

  const startXExpr = toExpression(points.startX, "x");
  const startYExpr = toExpression(points.startY, "y");
  const endXExpr = toExpression(points.endX, "x");
  const endYExpr = toExpression(points.endY, "y");

  if (anchor === "screen") {
    return {
      start: { x: startXExpr, y: startYExpr },
      end: { x: endXExpr, y: endYExpr },
      duration,
    };
  }
  return {
    start: { left: startXExpr, top: startYExpr },
    end: { left: endXExpr, top: endYExpr },
    duration,
  };
}

export function extractExpressionVariables(raw: GkdCoordValue): string[] {
  if (typeof raw !== "string") return [];
  const names: string[] = [];
  let index = 0;
  const length = raw.length;
  while (index < length) {
    const code = raw.charCodeAt(index);
    if (isIdentifierStart(code)) {
      const start = index;
      index += 1;
      while (index < length && isIdentifierPart(raw.charCodeAt(index))) {
        index += 1;
      }
      names.push(raw.slice(start, index));
    } else {
      index += 1;
    }
  }
  return names;
}

/**
 * 根据 start/end 使用的键与表达式变量判定坐标基准：
 * screen（纯 x/y 且引用 screenWidth/screenHeight 或常量）、
 * node（纯 left/top）、custom（跨轴混搭、含 right/bottom 或混合变量）。
 */
export function detectSwipeAnchor(swipeArg: GkdSwipeArg): SwipeCoordinateAnchor {
  const positions: GkdPosition[] = [swipeArg.start];
  if (swipeArg.end !== undefined && swipeArg.end !== null) {
    positions.push(swipeArg.end);
  }

  let hasScreenAxis = false;
  let hasNodeAxis = false;
  let hasReverseAxis = false;
  let usesScreenVar = false;
  let usesNodeVar = false;

  for (let p = 0; p < positions.length; p += 1) {
    const position = positions[p];
    for (let i = 0; i < POSITION_KEYS.length; i += 1) {
      const key = POSITION_KEYS[i];
      const value = position[key];
      if (value === undefined) continue;
      if (SCREEN_AXIS_KEYS[key] === true) {
        hasScreenAxis = true;
      } else if (NODE_AXIS_KEYS[key] === true) {
        hasNodeAxis = true;
      } else if (REVERSE_AXIS_KEYS[key] === true) {
        hasReverseAxis = true;
      }
      const variables = extractExpressionVariables(value);
      for (let v = 0; v < variables.length; v += 1) {
        const name = variables[v];
        if (SCREEN_VARIABLES[name] === true) {
          usesScreenVar = true;
        } else if (NODE_VARIABLES[name] === true) {
          usesNodeVar = true;
        }
      }
    }
  }

  if (hasReverseAxis) return "custom";
  if (hasScreenAxis && hasNodeAxis) return "custom";
  if (usesScreenVar && usesNodeVar) return "custom";
  if (hasScreenAxis) {
    return usesNodeVar ? "custom" : "screen";
  }
  if (hasNodeAxis) {
    return usesScreenVar ? "custom" : "node";
  }
  return "custom";
}

export function normalizeValue(value: unknown): unknown {
  if (value === null) return null;
  if (Array.isArray(value)) {
    const items: unknown[] = [];
    for (let i = 0; i < value.length; i += 1) {
      items.push(normalizeValue(value[i]));
    }
    return items;
  }
  if (typeof value === "object") {
    const source = value as Record<string, unknown>;
    const keys = Object.keys(source).sort();
    const output: Record<string, unknown> = {};
    for (let i = 0; i < keys.length; i += 1) {
      const key = keys[i];
      const item = source[key];
      if (item === undefined) continue;
      output[key] = normalizeValue(item);
    }
    return output;
  }
  if (typeof value === "number") {
    if (Object.is(value, -0)) return 0;
    return value;
  }
  if (typeof value === "string") {
    return value.trim();
  }
  return value;
}

/** 稳定规范化 swipeArg 供去重指纹比较：对象键排序、丢弃 undefined、字符串去首尾空白。 */
export function normalizeSwipeArgForCompare(swipeArg: unknown): unknown {
  return normalizeValue(swipeArg);
}
