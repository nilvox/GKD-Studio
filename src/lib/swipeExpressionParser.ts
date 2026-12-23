/** Split from swipeExpression.ts — behavior preserved; public API is re-exported by ./swipeExpression. */
import type { GkdCoordValue } from "../types/ruleDraft";
import { ALLOWED_VAR_SET, AstNode, CompileResult, EvalCode, GkdCoordinateEnv, MAX_NESTING_DEPTH, MAX_SOURCE_LENGTH, NUMBER_PATTERN } from "./swipeExpressionTypes";

export class ExpressionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ExpressionError";
    // Chromium 74 下继承内置 Error 后显式修正原型链
    Object.setPrototypeOf(this, ExpressionError.prototype);
  }
}

export function isAsciiWhitespace(code: number): boolean {
  return code === 32 || code === 9 || code === 10 || code === 13 || code === 12 || code === 11;
}

export function isDigit(code: number): boolean {
  return code >= 48 && code <= 57;
}

export function isIdentifierStart(code: number): boolean {
  return (
    (code >= 65 && code <= 90) ||
    (code >= 97 && code <= 122) ||
    code === 95
  );
}

export function isIdentifierPart(code: number): boolean {
  return isIdentifierStart(code) || isDigit(code);
}

export class ExpressionParser {
  private readonly source: string;
  private readonly length: number;
  private index = 0;
  private depth = 0;

  constructor(source: string) {
    this.source = source;
    this.length = source.length;
  }

  parse(): CompileResult {
    try {
      const ast = this.parseExpression();
      this.skipWhitespace();
      if (this.index < this.length) {
        return { ok: false, error: `存在无法解析的字符 "${this.source[this.index]}"` };
      }
      return { ok: true, ast };
    } catch (error) {
      if (error instanceof ExpressionError) {
        return { ok: false, error: error.message };
      }
      return { ok: false, error: "表达式解析失败" };
    }
  }

  private enter(): void {
    this.depth += 1;
    if (this.depth > MAX_NESTING_DEPTH) {
      throw new ExpressionError(`嵌套深度超过上限 ${MAX_NESTING_DEPTH}`);
    }
  }

  private leave(): void {
    this.depth -= 1;
  }

  private skipWhitespace(): void {
    while (this.index < this.length && isAsciiWhitespace(this.source.charCodeAt(this.index))) {
      this.index += 1;
    }
  }

  private peekChar(): string {
    this.skipWhitespace();
    return this.index < this.length ? this.source[this.index] : "";
  }

  private parseExpression(): AstNode {
    this.enter();
    try {
      let left = this.parseTerm();
      for (;;) {
        const ch = this.peekChar();
        if (ch === "+" || ch === "-") {
          this.index += 1;
          const right = this.parseTerm();
          left = { kind: "binary", op: ch, left, right };
        } else {
          break;
        }
      }
      return left;
    } finally {
      this.leave();
    }
  }

  private parseTerm(): AstNode {
    let left = this.parseUnary();
    for (;;) {
      const ch = this.peekChar();
      if (ch === "*" || ch === "/" || ch === "%") {
        this.index += 1;
        const right = this.parseUnary();
        left = { kind: "binary", op: ch, left, right };
      } else {
        break;
      }
    }
    return left;
  }

  private parseUnary(): AstNode {
    const ch = this.peekChar();
    if (ch === "+" || ch === "-") {
      this.index += 1;
      this.enter();
      try {
        // 操作数必须是 primary：这样 `--2` / `+-1` / `++1` 等连续一元前缀会在此报错。
        const operand = this.parsePrimary();
        return { kind: "unary", op: ch, operand };
      } finally {
        this.leave();
      }
    }
    return this.parsePrimary();
  }

  private parsePrimary(): AstNode {
    const ch = this.peekChar();
    if (ch === "") {
      throw new ExpressionError("表达式意外结束");
    }
    if (ch === "(") {
      this.index += 1;
      const inner = this.parseExpression();
      const close = this.peekChar();
      if (close !== ")") {
        throw new ExpressionError("括号不匹配，缺少 )");
      }
      this.index += 1;
      return inner;
    }
    const code = this.source.charCodeAt(this.index);
    if (isDigit(code)) {
      return this.parseNumber();
    }
    if (isIdentifierStart(code)) {
      return this.parseVariable();
    }
    throw new ExpressionError(`出现不支持的字符 "${ch}"`);
  }

  private parseNumber(): AstNode {
    const start = this.index;
    while (this.index < this.length && isDigit(this.source.charCodeAt(this.index))) {
      this.index += 1;
    }
    if (this.index < this.length && this.source[this.index] === ".") {
      this.index += 1;
      if (!(this.index < this.length && isDigit(this.source.charCodeAt(this.index)))) {
        throw new ExpressionError("小数格式不完整（小数点后必须有数字）");
      }
      while (this.index < this.length && isDigit(this.source.charCodeAt(this.index))) {
        this.index += 1;
      }
    }
    if (this.index < this.length) {
      const exp = this.source[this.index];
      if (exp === "e" || exp === "E") {
        this.index += 1;
        if (this.index < this.length) {
          const sign = this.source[this.index];
          if (sign === "+" || sign === "-") {
            this.index += 1;
          }
        }
        if (!(this.index < this.length && isDigit(this.source.charCodeAt(this.index)))) {
          throw new ExpressionError("科学计数法指数部分不完整");
        }
        while (this.index < this.length && isDigit(this.source.charCodeAt(this.index))) {
          this.index += 1;
        }
      }
    }
    const text = this.source.slice(start, this.index);
    if (!NUMBER_PATTERN.test(text)) {
      throw new ExpressionError(`非法数字 "${text}"`);
    }
    const value = Number(text);
    if (!Number.isFinite(value)) {
      throw new ExpressionError(`数字不是有限值 "${text}"`);
    }
    return { kind: "num", value };
  }

  private parseVariable(): AstNode {
    const start = this.index;
    this.index += 1;
    while (this.index < this.length && isIdentifierPart(this.source.charCodeAt(this.index))) {
      this.index += 1;
    }
    const name = this.source.slice(start, this.index);
    if (ALLOWED_VAR_SET[name] !== true) {
      throw new ExpressionError(`不支持的变量或标识符 "${name}"`);
    }
    return { kind: "var", name };
  }
}

export function compileExpression(raw: GkdCoordValue): CompileResult {
  if (typeof raw === "number") {
    if (!Number.isFinite(raw)) {
      return { ok: false, error: "数字必须是有限数（不能是 NaN 或 Infinity）" };
    }
    return { ok: true, ast: { kind: "num", value: raw } };
  }
  if (typeof raw !== "string") {
    return { ok: false, error: "表达式必须是字符串或数字" };
  }
  if (raw.length > MAX_SOURCE_LENGTH) {
    return { ok: false, error: `表达式长度超过上限 ${MAX_SOURCE_LENGTH}` };
  }
  return new ExpressionParser(raw).parse();
}

export function readVariable(name: string, env: GkdCoordinateEnv, randomValue: number): number {
  switch (name) {
    case "left":
      return env.left;
    case "top":
      return env.top;
    case "right":
      return env.right;
    case "bottom":
      return env.bottom;
    case "width":
      return env.width;
    case "height":
      return env.height;
    case "screenWidth":
      return env.screenWidth;
    case "screenHeight":
      return env.screenHeight;
    case "random":
      return randomValue;
    default:
      return NaN;
  }
}

export type EvalResult = { ok: true; value: number } | { ok: false; error: string; code: EvalCode };

export function evaluateAst(node: AstNode, env: GkdCoordinateEnv, randomValue: number): EvalResult {
  if (node.kind === "num") {
    if (!Number.isFinite(node.value)) {
      return { ok: false, error: "数字不是有限值", code: "non-finite" };
    }
    return { ok: true, value: node.value };
  }
  if (node.kind === "var") {
    const value = readVariable(node.name, env, randomValue);
    if (!Number.isFinite(value)) {
      return { ok: false, error: `变量 "${node.name}" 取值非法`, code: "non-finite" };
    }
    return { ok: true, value };
  }
  if (node.kind === "unary") {
    const operand = evaluateAst(node.operand, env, randomValue);
    if (!operand.ok) return operand;
    const value = node.op === "-" ? -operand.value : operand.value;
    if (!Number.isFinite(value)) {
      return { ok: false, error: "计算结果不是有限数", code: "non-finite" };
    }
    return { ok: true, value };
  }
  const left = evaluateAst(node.left, env, randomValue);
  if (!left.ok) return left;
  const right = evaluateAst(node.right, env, randomValue);
  if (!right.ok) return right;
  let value: number;
  if (node.op === "+") {
    value = left.value + right.value;
  } else if (node.op === "-") {
    value = left.value - right.value;
  } else if (node.op === "*") {
    value = left.value * right.value;
  } else if (node.op === "/") {
    if (right.value === 0) {
      return { ok: false, error: "除数不能为 0", code: "division-by-zero" };
    }
    value = left.value / right.value;
  } else {
    if (right.value === 0) {
      return { ok: false, error: "取余的除数不能为 0", code: "division-by-zero" };
    }
    value = left.value % right.value;
  }
  if (!Number.isFinite(value)) {
    return { ok: false, error: "计算结果不是有限数", code: "non-finite" };
  }
  return { ok: true, value };
}

/**
 * 仅做编译期词法+语法+白名单+深度检查；不因 100 / width 这类潜在除零在静态期拒绝。
 */
export function validateGkdCoordinateExpression(
  raw: GkdCoordValue,
): { ok: true } | { ok: false; error: string } {
  const compiled = compileExpression(raw);
  if (compiled.ok) return { ok: true };
  return { ok: false, error: compiled.error };
}

export function evaluateGkdCoordinateExpression(
  raw: GkdCoordValue,
  env: GkdCoordinateEnv,
): { ok: true; value: number } | { ok: false; error: string; code: EvalCode } {
  if (typeof raw === "number" && !Number.isFinite(raw)) {
    return {
      ok: false,
      error: "数字必须是有限数（不能是 NaN 或 Infinity）",
      code: "non-finite",
    };
  }
  const compiled = compileExpression(raw);
  if (!compiled.ok) {
    return { ok: false, error: compiled.error, code: "syntax" };
  }
  const randomValue = env.random !== undefined ? env.random : Math.random();
  return evaluateAst(compiled.ast, env, randomValue);
}
