/**
 * GKD 选择器完整语法 AST。
 *
 * 这里只负责结构化解析/序列化，合法性最终仍由官方 @gkd-kit/selector 校验；
 * 可视化编辑器用同一棵 AST 生成源码，避免把复杂的官方语法压扁成少量固定组合。
 */
export { COMPARISON_OPERATORS } from "./selectorAstScanner";

export { parseGkdSelectorAst } from "./selectorAstParser";
export { serializeGkdValueExpr, serializeGkdConditionExpr, serializeGkdAttributeSelector, serializeGkdSelectorAst, defaultGkdAttributeSelector, defaultGkdConditionExpr, defaultGkdSelectorChain, parseGkdValueExpressionOrRaw } from "./selectorAstSerializer";
export type { GkdComparisonOperator, GkdArithmeticOperator, GkdLogicalOperator, GkdRelationOperator, GkdValueExpr, GkdConditionExpr, GkdAttributeSelector, GkdRelationSegment, GkdSelectorChain, GkdSelectorExpr, GkdSelectorAstResult } from "./selectorAstTypes";
