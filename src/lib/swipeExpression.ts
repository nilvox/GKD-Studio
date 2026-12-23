/**
 * GKD v1.13.0+（li.songe.expression:0.1.2）坐标表达式解析、求值与轨迹辅助。
 *
 * 纯 TS 手写递归下降解析器：无 eval / 无 new Function，兼容 Chromium 74 基线，
 * 供校验器、画布预览、AI 验靶与多快照越界检查统一复用。
 *
 * 语法（严格对齐 GKD v1.13+）：
 *   expr    := term (('+' | '-') term)*
 *   term    := unary (('*' | '/' | '%') unary)*
 *   unary   := ('+' | '-') primary | primary        // 只允许单个一元前缀
 *   primary := number | variable | '(' expr ')'
 *
 * 变量白名单 9 个（区分大小写）；拒绝 `^` / `**`、全部函数、`.5` / `2.` / `1.e2`、
 * 隐式乘法、连续一元前缀、数学常量与非 ASCII 空白。
 */
export { buildPresetSwipeDraft } from "../data/swipePresetDraft";

export { ALLOWED_GKD_EXPRESSION_VARS } from "./swipeExpressionTypes";
export { validateGkdCoordinateExpression, evaluateGkdCoordinateExpression } from "./swipeExpressionParser";
export { evaluateGkdPosition, isSwipePointInSystemEdgeZone, evaluateGkdSwipeArg, formatRatioNumber, pixelsToSwipeArg, detectSwipeAnchor, normalizeSwipeArgForCompare } from "./swipeExpressionEvaluate";
export type { GkdCoordinateEnv, SwipeDirection, GkdSwipeEvaluation, GkdSwipeEvaluationError } from "./swipeExpressionTypes";
