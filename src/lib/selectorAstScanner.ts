/** Split from selectorAst.ts — behavior preserved; public API is re-exported by ./selectorAst. */
import { GkdComparisonOperator, GkdRelationOperator } from "./selectorAstTypes";

export class SelectorAstError extends Error {}

export const COMPARISON_OPERATORS: readonly GkdComparisonOperator[] = [
  "!~=", "!^=", "!*=", "!$=", "~=", "^=", "*=", "$=", ">=", "<=", "!=", "=", ">", "<",
];

export function isWhitespace(char: string): boolean {
  // 官方选择器只把空格/制表/回车/换行视为空白。
  return char === " " || char === "\t" || char === "\r" || char === "\n";
}

export function isIdentifierStart(char: string): boolean {
  return /[A-Za-z_]/.test(char);
}

export function isIdentifierPart(char: string): boolean {
  return /[A-Za-z0-9_]/.test(char);
}

export function isTypePart(char: string): boolean {
  return /[A-Za-z0-9_.]/.test(char);
}

export class Scanner {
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
    const saved = this.pos;
    this.skipWhitespace();
    if (!this.startsWith(text)) {
      // 匹配失败时不能吞掉空白：关系选择器/条件边界判断依赖原始位置。
      this.pos = saved;
      return false;
    }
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
            // 官方只接受 \\ \' \" \` \n \r \t \b \xHH \uHHHH。
            throw new SelectorAstError(`非法的字符串转义 \\${escaped}`);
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
    const raw = this.source.slice(start, this.pos);
    // 官方 readInt 拒绝前导零（如 01）和超出 32 位范围的整数。
    if (raw.length > 1 && raw.startsWith("0")) {
      throw new SelectorAstError(`非法整数 "${raw}"：不允许前导零`);
    }
    return raw;
  }
}

export const RELATION_OPERATORS: readonly GkdRelationOperator[] = ["<<", "->", "+", "-", ">", "<"];

export function readRelationOperator(scanner: Scanner): GkdRelationOperator | null {
  scanner.skipWhitespace();
  for (const op of RELATION_OPERATORS) {
    if (scanner.startsWith(op)) {
      scanner.pos += op.length;
      return op;
    }
  }
  return null;
}

export function readRangeIfPresent(scanner: Scanner): string {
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
  // 官方多项式简写不允许在括号外带前置符号（`A +-3 B`、`A >+3 B` 非法），
  // 符号只能出现在括号内 monomial 里，如 `A +(+3) B`。
  const match = /^(?:(?:n|\d+n?)(?:[+-]\d+)?)(?=\s|$|@|\[|\*)/.exec(rest);
  if (!match) return "";
  scanner.pos += match[0].length;
  return match[0];
}
