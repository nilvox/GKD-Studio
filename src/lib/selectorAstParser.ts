/** Split from selectorAst.ts — behavior preserved; public API is re-exported by ./selectorAst. */
import { COMPARISON_OPERATORS, Scanner, SelectorAstError, isIdentifierStart, isTypePart, readRangeIfPresent, readRelationOperator } from "./selectorAstScanner";
import { GkdArithmeticOperator, GkdAttributeSelector, GkdComparisonOperator, GkdConditionExpr, GkdRelationSegment, GkdSelectorAstResult, GkdSelectorChain, GkdSelectorExpr, GkdValueExpr } from "./selectorAstTypes";

export function parseAttributeSelector(scanner: Scanner): GkdAttributeSelector {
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

export function parseSelectorChain(scanner: Scanner): GkdSelectorChain {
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

export function parseSelectorUnary(scanner: Scanner): GkdSelectorExpr {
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

export function parseSelectorAnd(scanner: Scanner): GkdSelectorExpr {
  const items: GkdSelectorExpr[] = [parseSelectorUnary(scanner)];
  while (scanner.match("&&")) items.push(parseSelectorUnary(scanner));
  return items.length === 1 ? items[0] : { kind: "logical", op: "&&", items };
}

export function parseSelectorExpr(scanner: Scanner): GkdSelectorExpr {
  const items: GkdSelectorExpr[] = [parseSelectorAnd(scanner)];
  while (scanner.match("||")) items.push(parseSelectorAnd(scanner));
  return items.length === 1 ? items[0] : { kind: "logical", op: "||", items };
}

export function parseValuePrimary(scanner: Scanner): GkdValueExpr {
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

export function parseValueUnary(scanner: Scanner): GkdValueExpr {
  scanner.skipWhitespace();
  const char = scanner.peek();
  if (char === "+" || char === "-") {
    scanner.pos += 1;
    return { kind: "unary", op: char, operand: parseValueUnary(scanner) };
  }
  return parseValuePostfix(scanner);
}

export function arithmeticPrecedence(op: GkdArithmeticOperator): number {
  return op === "*" || op === "/" || op === "%" ? 2 : 1;
}

export function readArithmeticOperator(scanner: Scanner): GkdArithmeticOperator | null {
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

export function parseValueExpr(scanner: Scanner, minPrecedence = 0): GkdValueExpr {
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

export function parseValuePostfix(scanner: Scanner): GkdValueExpr {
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

export function parseComparison(scanner: Scanner): GkdConditionExpr {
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

export function parseConditionUnary(scanner: Scanner): GkdConditionExpr {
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

export function parseConditionAnd(scanner: Scanner): GkdConditionExpr {
  const items: GkdConditionExpr[] = [parseConditionUnary(scanner)];
  while (scanner.match("&&")) items.push(parseConditionUnary(scanner));
  return items.length === 1 ? items[0] : { kind: "logical", op: "&&", items };
}

export function parseConditionOr(scanner: Scanner): GkdConditionExpr {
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
