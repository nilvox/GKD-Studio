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

class SelectorAstError extends Error {}

const COMPARISON_OPERATORS: readonly GkdComparisonOperator[] = [
  "!~=", "!^=", "!*=", "!$=", "~=", "^=", "*=", "$=", ">=", "<=", "!=", "=", ">", "<",
];

function isWhitespace(char: string): boolean {
  return /\s/.test(char);
}

function isIdentifierStart(char: string): boolean {
  return /[A-Za-z_$]/.test(char);
}

function isIdentifierPart(char: string): boolean {
  return /[A-Za-z0-9_$]/.test(char);
}

function isTypePart(char: string): boolean {
  return /[A-Za-z0-9_.$]/.test(char);
}

class Scanner {
  readonly source: string;
  pos = 0;

  constructor(source: string) {
    this.source = source;
  }

  eof(): boolean {
    return this.pos >= this.source.length;
  }

  peek(): string {
    return this.source[this.pos] ?? "";
  }

  skipWhitespace(): void {
    while (!this.eof() && isWhitespace(this.peek())) this.pos += 1;
  }

  startsWith(text: string): boolean {
    return this.source.startsWith(text, this.pos);
  }

  match(text: string): boolean {
    this.skipWhitespace();
    if (!this.startsWith(text)) return false;
    this.pos += text.length;
    return true;
  }

  expect(text: string): void {
    this.skipWhitespace();
    if (!this.startsWith(text)) {
      throw new SelectorAstError(`位置 ${this.pos + 1} 需要 "${text}"`);
    }
    this.pos += text.length;
  }

  readIdentifier(): string {
    this.skipWhitespace();
    const start = this.pos;
    if (!isIdentifierStart(this.peek())) {
      throw new SelectorAstError(`位置 ${this.pos + 1} 需要标识符`);
    }
    this.pos += 1;
    while (!this.eof() && isIdentifierPart(this.peek())) this.pos += 1;
    // `$=` is a comparison operator, not the tail of an identifier: text$="x".
    if (this.pos > start && this.source[this.pos - 1] === "$" && this.source[this.pos] === "=") {
      this.pos -= 1;
    }
    return this.source.slice(start, this.pos);
  }

  readString(): string {
    this.skipWhitespace();
    const quote = this.peek();
    if (quote !== '"' && quote !== "'" && quote !== "`") {
      throw new SelectorAstError(`位置 ${this.pos + 1} 需要字符串字面量`);
    }
    this.pos += 1;
    let value = "";
    while (!this.eof()) {
      const char = this.source[this.pos];
      this.pos += 1;
      if (char === quote) return value;
      if (char === "\\") {
        if (this.eof()) throw new SelectorAstError("字符串转义未结束");
        const escaped = this.source[this.pos];
        this.pos += 1;
        switch (escaped) {
          case "n": value += "\n"; break;
          case "r": value += "\r"; break;
          case "t": value += "\t"; break;
          case "b": value += "\b"; break;
          case "f": value += "\f"; break;
          case "\\": value += "\\"; break;
          case "'": value += "'"; break;
          case '"': value += '"'; break;
          case "`": value += "`"; break;
          case "x": {
            const hex = this.source.slice(this.pos, this.pos + 2);
            if (!/^[0-9a-fA-F]{2}$/.test(hex)) throw new SelectorAstError("非法的 \\x 转义");
            value += String.fromCharCode(Number.parseInt(hex, 16));
            this.pos += 2;
            break;
          }
          case "u": {
            const hex = this.source.slice(this.pos, this.pos + 4);
            if (!/^[0-9a-fA-F]{4}$/.test(hex)) throw new SelectorAstError("非法的 \\u 转义");
            value += String.fromCharCode(Number.parseInt(hex, 16));
            this.pos += 4;
            break;
          }
          default:
            value += escaped;
            break;
        }
        continue;
      }
      if (char.charCodeAt(0) < 0x20) {
        throw new SelectorAstError("字符串包含未转义的控制字符");
      }
      value += char;
    }
    throw new SelectorAstError("字符串未闭合");
  }

  readNumber(): string {
    this.skipWhitespace();
    const start = this.pos;
    while (!this.eof() && /[0-9]/.test(this.peek())) this.pos += 1;
    if (start === this.pos) throw new SelectorAstError(`位置 ${this.pos + 1} 需要整数`);
    return this.source.slice(start, this.pos);
  }
}

const RELATION_OPERATORS: readonly GkdRelationOperator[] = ["<<", "->", "+", "-", ">", "<"];

function readRelationOperator(scanner: Scanner): GkdRelationOperator | null {
  scanner.skipWhitespace();
  for (const op of RELATION_OPERATORS) {
    if (scanner.startsWith(op)) {
      scanner.pos += op.length;
      return op;
    }
  }
  return null;
}

function readRangeIfPresent(scanner: Scanner): string {
  scanner.skipWhitespace();
  if (scanner.eof()) return "";
  if (scanner.peek() === "(") {
    const start = scanner.pos;
    let depth = 0;
    while (!scanner.eof()) {
      const char = scanner.source[scanner.pos];
      scanner.pos += 1;
      if (char === "(") depth += 1;
      else if (char === ")") {
        depth -= 1;
        if (depth === 0) return scanner.source.slice(start, scanner.pos);
      }
    }
    throw new SelectorAstError("关系数量括号未闭合");
  }
  const rest = scanner.source.slice(scanner.pos);
  const match = /^(?:[+-]?(?:n|\d+n?)(?:[+-]\d+)?)(?=\s|$|@|\[|\*)/.exec(rest);
  if (!match) return "";
  scanner.pos += match[0].length;
  return match[0];
}

function parseAttributeSelector(scanner: Scanner): GkdAttributeSelector {
  scanner.skipWhitespace();
  let target = false;
  if (scanner.match("@")) target = true;
  let typeName = "";
  if (scanner.match("*")) {
    typeName = "*";
  } else if (!scanner.eof() && isIdentifierStart(scanner.peek())) {
    const start = scanner.pos;
    scanner.pos += 1;
    while (!scanner.eof() && isTypePart(scanner.peek())) scanner.pos += 1;
    typeName = scanner.source.slice(start, scanner.pos);
  }
  const brackets: GkdConditionExpr[] = [];
  while (scanner.match("[")) {
    scanner.skipWhitespace();
    if (scanner.match("]")) {
      throw new SelectorAstError("属性条件不能为空");
    }
    brackets.push(parseConditionOr(scanner));
    scanner.expect("]");
  }
  if (!typeName && brackets.length === 0) {
    throw new SelectorAstError(`位置 ${scanner.pos + 1} 需要属性选择器`);
  }
  return { target, typeName, brackets };
}

function parseSelectorChain(scanner: Scanner): GkdSelectorChain {
  const head = parseAttributeSelector(scanner);
  const relations: GkdRelationSegment[] = [];
  while (true) {
    const saved = scanner.pos;
    const op = readRelationOperator(scanner);
    if (op) {
      const range = readRangeIfPresent(scanner);
      scanner.skipWhitespace();
      const selector = parseAttributeSelector(scanner);
      relations.push({ op, range, selector });
      continue;
    }
    // 官方 CSS 式空白简写：A B 等价于 A > B（祖先关系）。
    const afterWhitespace = scanner.pos > saved;
    if (
      afterWhitespace &&
      !scanner.eof() &&
      (scanner.peek() === "@" || scanner.peek() === "*" ||
        scanner.peek() === "[" || isIdentifierStart(scanner.peek()))
    ) {
      const selector = parseAttributeSelector(scanner);
      relations.push({ op: ">", range: "", selector });
      continue;
    }
    scanner.pos = saved;
    break;
  }
  return { kind: "chain", head, relations };
}

function parseSelectorUnary(scanner: Scanner): GkdSelectorExpr {
  scanner.skipWhitespace();
  if (scanner.match("!")) {
    scanner.expect("(");
    const item = parseSelectorExpr(scanner);
    scanner.expect(")");
    return { kind: "not", item };
  }
  if (scanner.match("(")) {
    const item = parseSelectorExpr(scanner);
    scanner.expect(")");
    return item;
  }
  return parseSelectorChain(scanner);
}

function parseSelectorAnd(scanner: Scanner): GkdSelectorExpr {
  const items: GkdSelectorExpr[] = [parseSelectorUnary(scanner)];
  while (scanner.match("&&")) items.push(parseSelectorUnary(scanner));
  return items.length === 1 ? items[0] : { kind: "logical", op: "&&", items };
}

function parseSelectorExpr(scanner: Scanner): GkdSelectorExpr {
  const items: GkdSelectorExpr[] = [parseSelectorAnd(scanner)];
  while (scanner.match("||")) items.push(parseSelectorAnd(scanner));
  return items.length === 1 ? items[0] : { kind: "logical", op: "||", items };
}

function parseValuePrimary(scanner: Scanner): GkdValueExpr {
  scanner.skipWhitespace();
  if (scanner.eof()) throw new SelectorAstError("值表达式意外结束");
  const char = scanner.peek();
  if (char === '"' || char === "'" || char === "`") {
    return { kind: "string", value: scanner.readString() };
  }
  if (/[0-9]/.test(char)) {
    const raw = scanner.readNumber();
    return { kind: "number", value: Number.parseInt(raw, 10) };
  }
  if (isIdentifierStart(char)) {
    const name = scanner.readIdentifier();
    if (name === "true" || name === "false") {
      return { kind: "boolean", value: name === "true" };
    }
    if (name === "null") return { kind: "null" };
    return { kind: "identifier", name };
  }
  if (char === "(") {
    scanner.pos += 1;
    scanner.skipWhitespace();
    if (scanner.peek() === ")") throw new SelectorAstError("值表达式不能为空括号");
    const value = parseValueExpr(scanner);
    scanner.expect(")");
    return value;
  }
  throw new SelectorAstError(`位置 ${scanner.pos + 1} 无法解析值表达式`);
}

function parseValueUnary(scanner: Scanner): GkdValueExpr {
  scanner.skipWhitespace();
  const char = scanner.peek();
  if (char === "+" || char === "-") {
    scanner.pos += 1;
    return { kind: "unary", op: char, operand: parseValueUnary(scanner) };
  }
  return parseValuePostfix(scanner);
}

function arithmeticPrecedence(op: GkdArithmeticOperator): number {
  return op === "*" || op === "/" || op === "%" ? 2 : 1;
}

function readArithmeticOperator(scanner: Scanner): GkdArithmeticOperator | null {
  scanner.skipWhitespace();
  const char = scanner.peek();
  if (char !== "+" && char !== "-" && char !== "*" && char !== "/" && char !== "%") {
    return null;
  }
  // `*=` 是比较运算符，不是乘法后紧跟等号。
  if (char === "*" && scanner.source[scanner.pos + 1] === "=") {
    return null;
  }
  scanner.pos += 1;
  return char as GkdArithmeticOperator;
}

function parseValueExpr(scanner: Scanner, minPrecedence = 0): GkdValueExpr {
  let left = parseValueUnary(scanner);
  while (true) {
    const saved = scanner.pos;
    const op = readArithmeticOperator(scanner);
    if (!op) {
      scanner.pos = saved;
      break;
    }
    const precedence = arithmeticPrecedence(op);
    if (precedence < minPrecedence) {
      scanner.pos = saved;
      break;
    }
    scanner.skipWhitespace();
    const right = parseValueExpr(scanner, precedence + 1);
    left = { kind: "binary", op, left, right };
  }
  return left;
}

function parseValuePostfix(scanner: Scanner): GkdValueExpr {
  let value = parseValuePrimary(scanner);
  while (true) {
    const saved = scanner.pos;
    if (scanner.match(".")) {
      const property = scanner.readIdentifier();
      value = { kind: "member", object: value, property };
      continue;
    }
    if (scanner.match("(")) {
      if (value.kind === "call") throw new SelectorAstError("调用表达式不能再直接调用");
      const args: GkdValueExpr[] = [];
      scanner.skipWhitespace();
      if (!scanner.match(")")) {
        while (true) {
          args.push(parseValueExpr(scanner));
          if (scanner.match(")")) break;
          scanner.expect(",");
        }
      }
      value = { kind: "call", callee: value, args };
      continue;
    }
    scanner.pos = saved;
    break;
  }
  return value;
}

function parseComparison(scanner: Scanner): GkdConditionExpr {
  const left = parseValueExpr(scanner);
  scanner.skipWhitespace();
  let op: GkdComparisonOperator | null = null;
  for (const candidate of COMPARISON_OPERATORS) {
    if (scanner.startsWith(candidate)) {
      op = candidate;
      scanner.pos += candidate.length;
      break;
    }
  }
  if (!op) throw new SelectorAstError(`位置 ${scanner.pos + 1} 需要比较操作符`);
  const right = parseValueExpr(scanner);
  return { kind: "comparison", left, op, right };
}

function parseConditionUnary(scanner: Scanner): GkdConditionExpr {
  scanner.skipWhitespace();
  if (scanner.match("!")) {
    scanner.expect("(");
    const item = parseConditionOr(scanner);
    scanner.expect(")");
    return { kind: "not", item };
  }
  if (scanner.match("(")) {
    const saved = scanner.pos - 1;
    try {
      const item = parseConditionOr(scanner);
      scanner.expect(")");
      return item;
    } catch {
      // `(a + 1) > 2` 里括号属于左值表达式，不是条件分组。
      scanner.pos = saved;
    }
  }
  return parseComparison(scanner);
}

function parseConditionAnd(scanner: Scanner): GkdConditionExpr {
  const items: GkdConditionExpr[] = [parseConditionUnary(scanner)];
  while (scanner.match("&&")) items.push(parseConditionUnary(scanner));
  return items.length === 1 ? items[0] : { kind: "logical", op: "&&", items };
}

function parseConditionOr(scanner: Scanner): GkdConditionExpr {
  const items: GkdConditionExpr[] = [parseConditionAnd(scanner)];
  while (scanner.match("||")) items.push(parseConditionAnd(scanner));
  return items.length === 1 ? items[0] : { kind: "logical", op: "||", items };
}

export function parseGkdSelectorAst(source: string): GkdSelectorAstResult {
  try {
    const scanner = new Scanner(source);
    scanner.skipWhitespace();
    if (scanner.eof()) throw new SelectorAstError("选择器不能为空");
    const ast = parseSelectorExpr(scanner);
    scanner.skipWhitespace();
    if (!scanner.eof()) {
      throw new SelectorAstError(`位置 ${scanner.pos + 1} 存在多余内容`);
    }
    return { ok: true, ast };
  } catch (cause) {
    return {
      ok: false,
      error: cause instanceof Error ? cause.message : "选择器解析失败",
    };
  }
}

function escapeString(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/"/g, '\\"')
    .replace(/\n/g, "\\n")
    .replace(/\r/g, "\\r")
    .replace(/\t/g, "\\t")
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "");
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

export { COMPARISON_OPERATORS };
