/** Split from selectorAst.ts — behavior preserved; public API is re-exported by ./selectorAst. */
/**
 * GKD 选择器完整语法 AST。
 *
 * 这里只负责结构化解析/序列化，合法性最终仍由官方 @gkd-kit/selector 校验；
 * 可视化编辑器用同一棵 AST 生成源码，避免把复杂的官方语法压扁成少量固定组合。
 */

export type GkdComparisonOperator =
  | "="
  | "!="
  | ">"
  | ">="
  | "<"
  | "<="
  | "^="
  | "!^="
  | "*="
  | "!*="
  | "$="
  | "!$="
  | "~="
  | "!~=";

export type GkdArithmeticOperator = "+" | "-" | "*" | "/" | "%";

export type GkdLogicalOperator = "&&" | "||";

export type GkdRelationOperator = "+" | "-" | ">" | "<" | "<<" | "->";

export type GkdValueExpr =
  | { kind: "string"; value: string }
  | { kind: "number"; value: number }
  | { kind: "boolean"; value: boolean }
  | { kind: "null" }
  | { kind: "identifier"; name: string }
  | { kind: "member"; object: GkdValueExpr; property: string }
  | { kind: "call"; callee: GkdValueExpr; args: GkdValueExpr[] }
  | { kind: "unary"; op: "+" | "-"; operand: GkdValueExpr }
  | { kind: "binary"; op: GkdArithmeticOperator; left: GkdValueExpr; right: GkdValueExpr }
  /** 用户正在输入的中间态或当前引擎尚不支持的表达式原文。 */
  | { kind: "raw"; source: string };

export type GkdConditionExpr =
  | {
      kind: "comparison";
      left: GkdValueExpr;
      op: GkdComparisonOperator;
      right: GkdValueExpr;
    }
  | { kind: "logical"; op: GkdLogicalOperator; items: GkdConditionExpr[] }
  | { kind: "not"; item: GkdConditionExpr };

export interface GkdAttributeSelector {
  target: boolean;
  typeName: string;
  brackets: GkdConditionExpr[];
}

export interface GkdRelationSegment {
  op: GkdRelationOperator;
  /** 关系数量表达式原文，如 ""、"2"、"n"、"2n-1"、"(1,3,5)"。 */
  range: string;
  selector: GkdAttributeSelector;
}

export interface GkdSelectorChain {
  kind: "chain";
  head: GkdAttributeSelector;
  relations: GkdRelationSegment[];
}

export type GkdSelectorExpr =
  | GkdSelectorChain
  | { kind: "logical"; op: GkdLogicalOperator; items: GkdSelectorExpr[] }
  | { kind: "not"; item: GkdSelectorExpr };

export type GkdSelectorAstResult =
  | { ok: true; ast: GkdSelectorExpr }
  | { ok: false; error: string };
