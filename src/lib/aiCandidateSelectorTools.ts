/** Split from aiCandidateVerification.ts — behavior preserved; public API is re-exported by ./aiCandidateVerification. */
/**
 * 提取 selector 中所有 `[...]` 括号内部内容（忽略引号内的方括号）。
 */
export function extractBracketContents(selector: string): string[] {
  const contents: string[] = [];
  let inBracket = false;
  let bracketStart = -1;
  let quote: string | null = null;
  let escaped = false;

  for (let i = 0; i < selector.length; i += 1) {
    const ch = selector[i]!;
    if (quote) {
      if (escaped) {
        escaped = false;
      } else if (ch === "\\") {
        escaped = true;
      } else if (ch === quote) {
        quote = null;
      }
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if (ch === "[" && !inBracket) {
      inBracket = true;
      bracketStart = i + 1;
      continue;
    }
    if (ch === "]" && inBracket) {
      contents.push(selector.slice(bracketStart, i));
      inBracket = false;
      bracketStart = -1;
    }
  }
  return contents;
}

/**
 * 扫描并转换 selector 内所有 `[...]` 括号的表达式（尊重字符串引号）。
 */
export function mapSelectorBrackets(
  selector: string,
  transform: (inner: string) => string,
): string {
  let out = "";
  let inBracket = false;
  let bracketStart = -1;
  let quote: string | null = null;
  let escaped = false;

  for (let i = 0; i < selector.length; i += 1) {
    const ch = selector[i]!;
    if (quote) {
      if (escaped) {
        escaped = false;
      } else if (ch === "\\") {
        escaped = true;
      } else if (ch === quote) {
        quote = null;
      }
      if (!inBracket) out += ch;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      if (!inBracket) out += ch;
      continue;
    }
    if (ch === "[" && !inBracket) {
      inBracket = true;
      bracketStart = i + 1;
      continue;
    }
    if (ch === "]" && inBracket) {
      const inner = selector.slice(bracketStart, i);
      out += `[${transform(inner)}]`;
      inBracket = false;
      bracketStart = -1;
      continue;
    }
    if (!inBracket) out += ch;
  }

  if (inBracket && bracketStart >= 0) {
    out += `[${selector.slice(bracketStart)}`;
  }
  return out;
}

/** 将括号内部的字符串字面量替换为占位，避免把文案内容误当成属性名。 */
export function maskQuotedLiterals(text: string): string {
  return text.replace(/(["'])(?:\\.|(?!\1).)*\1/g, (m) => m[0] + " ".repeat(Math.max(0, m.length - 2)) + m[0]);
}

/**
 * 针对括号内的属性等式进行安全重写（只匹配引号外的属性赋值，支持复合括号如 `[clickable=true && vid="skip"]`）。
 */
export function rewriteBracketAttrEquals(
  inner: string,
  attrName: "vid" | "id",
  replacer: (quote: string, value: string) => string | null,
): string {
  let result = "";
  let i = 0;
  const len = inner.length;

  while (i < len) {
    const ch = inner[i]!;
    if (ch === '"' || ch === "'") {
      const q = ch;
      result += ch;
      i += 1;
      while (i < len) {
        const cur = inner[i]!;
        result += cur;
        i += 1;
        if (cur === "\\" && i < len) {
          result += inner[i]!;
          i += 1;
        } else if (cur === q) {
          break;
        }
      }
      continue;
    }

    const prevChar = i > 0 ? inner[i - 1]! : "";
    const isBoundary = !/[A-Za-z0-9_.]/.test(prevChar);
    if (isBoundary && inner.startsWith(attrName, i)) {
      const afterName = i + attrName.length;
      const nextChar = inner[afterName] ?? "";
      if (!/[A-Za-z0-9_.]/.test(nextChar)) {
        const rest = inner.slice(afterName);
        const eqMatch = /^(\s*=\s*)(["'])((?:\\.|(?!\2).)*)\2/.exec(rest);
        if (eqMatch) {
          const quote = eqMatch[2]!;
          const rawValue = eqMatch[3]!;
          const replaced = replacer(quote, rawValue);
          if (replaced !== null) {
            result += replaced;
          } else {
            result += `${attrName}${eqMatch[0]}`;
          }
          i = afterName + eqMatch[0].length;
          continue;
        }
      }
    }

    result += ch;
    i += 1;
  }

  return result;
}
