/** Split from selectorAst.ts — behavior preserved; public API is re-exported by ./selectorAst. */
import { GkdAttributeSelector, GkdConditionExpr, GkdSelectorChain, GkdSelectorExpr, GkdValueExpr } from "./selectorAstTypes";
import { arithmeticPrecedence, parseValuePostfix } from "./selectorAstParser";
import { Scanner } from "./selectorAstScanner";

export function escapeString(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/"/g, '\\"')
    .replace(/\n/g, "\\n")
    .replace(/\r/g, "\\r")
    .replace(/\t/g, "\\t")
    .replace(/\u0008/g, "\\b")
    // 官方选择器字符串支持 \xHH；用转义保留其余控制字符而不是丢字符。
    .replace(/[\u0000-\u0007\u000b\u000c\u000e-\u001f\u007f]/g, (ch) =>
      `\\x${ch.charCodeAt(0).toString(16).padStart(2, "0")}`);
}

export function serializeGkdValueExpr(value: GkdValueExpr, parentPrecedence = 0): string {
  if (value.kind === "raw") return value.source;
  if (value.kind === "string") return `"${escapeString(value.value)}"`;
  if (value.kind === "number") return String(value.value);
  if (value.kind === "boolean") return value.value ? "true" : "false";
  if (value.kind === "null") return "null";
  if (value.kind === "identifier") return value.name;
  if (value.kind === "member") {
    return `${serializeGkdValueExpr(value.object, 4)}.${value.property}`;
  }
  if (value.kind === "call") {
    return `${serializeGkdValueExpr(value.callee, 4)}(${value.args.map((arg) => serializeGkdValueExpr(arg)).join(", ")})`;
  }
  if (value.kind === "unary") {
    const operand = serializeGkdValueExpr(value.operand, 3);
    return `${value.op}${value.operand.kind === "binary" ? `(${operand})` : operand}`;
  }
  const precedence = arithmeticPrecedence(value.op);
  const left = serializeGkdValueExpr(value.left, precedence);
  const right = serializeGkdValueExpr(value.right, precedence + 1);
  const text = `${left} ${value.op} ${right}`;
  return precedence < parentPrecedence ? `(${text})` : text;
}

export function serializeGkdConditionExpr(value: GkdConditionExpr): string {
  if (value.kind === "comparison") {
    return `${serializeGkdValueExpr(value.left)} ${value.op} ${serializeGkdValueExpr(value.right)}`;
  }
  if (value.kind === "not") return `!(${serializeGkdConditionExpr(value.item)})`;
  return value.items
    .map((item) => item.kind === "logical" ? `(${serializeGkdConditionExpr(item)})` : serializeGkdConditionExpr(item))
    .join(` ${value.op} `);
}

export function serializeGkdAttributeSelector(value: GkdAttributeSelector): string {
  const typeName = value.typeName.trim();
  const type = typeName || (value.brackets.length > 0 ? "" : "*");
  return `${value.target ? "@" : ""}${type}${value.brackets
    .map((condition) => `[${serializeGkdConditionExpr(condition)}]`)
    .join("")}`;
}

export function serializeGkdSelectorAst(value: GkdSelectorExpr): string {
  if (value.kind === "chain") {
    return serializeGkdAttributeSelector(value.head) + value.relations
      .map((relation) =>
        ` ${relation.op}${relation.range} ${serializeGkdAttributeSelector(relation.selector)}`,
      )
      .join("");
  }
  if (value.kind === "not") return `!(${serializeGkdSelectorAst(value.item)})`;
  return value.items
    .map((item) => `(${serializeGkdSelectorAst(item)})`)
    .join(` ${value.op} `);
}

export function defaultGkdAttributeSelector(): GkdAttributeSelector {
  return { target: false, typeName: "*", brackets: [] };
}

export function defaultGkdConditionExpr(): GkdConditionExpr {
  return {
    kind: "comparison",
    left: { kind: "identifier", name: "text" },
    op: "=",
    right: { kind: "string", value: "" },
  };
}

export function defaultGkdSelectorChain(): GkdSelectorChain {
  return {
    kind: "chain",
    head: {
      target: true,
      typeName: "*",
      brackets: [defaultGkdConditionExpr()],
    },
    relations: [],
  };
}

/** 尽量把输入解析成值表达式；中间态或非法输入保留原文以便继续编辑。 */
export function parseGkdValueExpressionOrRaw(source: string): GkdValueExpr {
  try {
    const scanner = new Scanner(source);
    scanner.skipWhitespace();
    if (scanner.eof()) return { kind: "raw", source };
    const value = parseValuePostfix(scanner);
    scanner.skipWhitespace();
    if (!scanner.eof()) return { kind: "raw", source };
    return value;
  } catch {
    return { kind: "raw", source };
  }
}
