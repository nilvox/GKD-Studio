/** Split from swipeExpression.ts — behavior preserved; public API is re-exported by ./swipeExpression. */
import type { GkdPosition } from "../types/ruleDraft";

/** GKD v1.13+ 允许的 9 个变量（区分大小写）。 */
export const ALLOWED_GKD_EXPRESSION_VARS: readonly string[] = [
  "left",
  "top",
  "right",
  "bottom",
  "width",
  "height",
  "screenWidth",
  "screenHeight",
  "random",
];

export const ALLOWED_VAR_SET: Record<string, true> = (() => {
  const lookup: Record<string, true> = Object.create(null);
  for (let i = 0; i < ALLOWED_GKD_EXPRESSION_VARS.length; i += 1) {
    lookup[ALLOWED_GKD_EXPRESSION_VARS[i]] = true;
  }
  return lookup;
})();

export const MAX_SOURCE_LENGTH = 16384;

export const MAX_NESTING_DEPTH = 128;

export const NUMBER_PATTERN = /^[0-9]+(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?$/;

export interface GkdCoordinateEnv {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
  screenWidth: number;
  screenHeight: number;
  /** 若未传则对同一表达式仅采样一次 Math.random()，保证 random - random === 0 */
  random?: number;
}

export type AstNode =
  | { kind: "num"; value: number }
  | { kind: "var"; name: string }
  | { kind: "unary"; op: "+" | "-"; operand: AstNode }
  | { kind: "binary"; op: "+" | "-" | "*" | "/" | "%"; left: AstNode; right: AstNode };

export type CompileResult = { ok: true; ast: AstNode } | { ok: false; error: string };

export type EvalCode = "syntax" | "division-by-zero" | "non-finite";

export const POSITION_KEYS: readonly (keyof GkdPosition)[] = [
  "left",
  "top",
  "right",
  "bottom",
  "x",
  "y",
];

export type SwipeDirection = "up" | "down" | "left" | "right" | "custom";

export interface GkdSwipeEvaluation {
  ok: true;
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  startInBounds: boolean;
  endInBounds: boolean;
  inBounds: boolean;
  distancePx: number;
  direction: SwipeDirection;
  isPressOnly: boolean;
}

export interface GkdSwipeEvaluationError {
  ok: false;
  error: string;
  field?: string;
}

/** 8 方位扇区阈值：tan(22.5°) = sqrt(2) - 1 ≈ 0.4142；超过该斜率判为斜线 custom。 */
export const CARDINAL_AXIS_TAN = Math.SQRT2 - 1;

export const SCREEN_AXIS_KEYS: Record<string, true> = { x: true, y: true };

export const NODE_AXIS_KEYS: Record<string, true> = { left: true, top: true };

export const REVERSE_AXIS_KEYS: Record<string, true> = { right: true, bottom: true };

export const SCREEN_VARIABLES: Record<string, true> = { screenWidth: true, screenHeight: true };

export const NODE_VARIABLES: Record<string, true> = {
  width: true,
  height: true,
  left: true,
  top: true,
  right: true,
  bottom: true,
};
