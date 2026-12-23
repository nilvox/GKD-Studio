/** Split from aiModelPrompts.ts — behavior preserved; public API is re-exported by ./aiModelPrompts. */
import { MAX_COMPACT_PROMPT_CHARS } from "./aiModelConfig";

export function extractPickedNodeToken(text: string): string | null {
  const headingMatch = /用户点击的?目标节点/.exec(text);
  const searchArea = headingMatch ? text.slice(headingMatch.index) : text;
  const pickedIdMatch = /(?:"id"|'id'|\bid)\s*:\s*(\d+)/.exec(searchArea);
  return pickedIdMatch?.[1] ? `#${pickedIdMatch[1]} ` : null;
}

export function selectTreeWindowLines(
  lines: string[],
  maxLines: number,
  pickedNodeToken: string | null,
): string[] {
  if (lines.length <= maxLines) return lines;
  const pickedIndex = pickedNodeToken
    ? lines.findIndex((line) => line.trimStart().startsWith(pickedNodeToken))
    : -1;
  if (pickedIndex < 0 || pickedIndex < maxLines) {
    return lines.slice(0, maxLines);
  }
  const half = Math.floor(maxLines / 2);
  let start = Math.max(0, pickedIndex - half);
  let end = start + maxLines;
  if (end > lines.length) {
    end = lines.length;
    start = Math.max(0, end - maxLines);
  }
  return lines.slice(start, end);
}

export function compressRedundantHeaderSections(headerText: string, neededSavings: number): string {
  let result = headerText;
  let saved = 0;

  const trimListSection = (title: string, maxItems: number) => {
    if (saved >= neededSavings) return;
    const escaped = title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(`(${escaped}\\n)([\\s\\S]*?)(?=\\n\\n|$)`);
    result = result.replace(regex, (full, heading: string, body: string) => {
      const items = body.split("\n").filter((l) => l.trim().length > 0);
      if (items.length <= maxItems) return full;
      const replacement = `${heading}${items.slice(0, maxItems).join("\n")}\n... 已精简 ${items.length - maxItems} 条`;
      saved += Math.max(0, full.length - replacement.length);
      return replacement;
    });
  };

  trimListSection("附近文本/描述节点：", 4);
  trimListSection("同级节点：", 4);
  trimListSection("祖先链（从近到远）：", 5);

  if (saved < neededSavings) {
    const before = result.length;
    result = result.replace(
      /\n相似历史案例[\s\S]*?(?=\n(?:应用信息：|用户点击的?目标节点：|同屏业务文案锚点参考|$))/,
      "\n（相似历史案例已按预算省略）\n",
    );
    saved += Math.max(0, before - result.length);
  }

  if (saved < neededSavings) {
    const before = result.length;
    result = result.replace(
      /\n高频错误对照[\s\S]*?(?=\n输出格式|\n应用信息：|$)/,
      "\n",
    );
    saved += Math.max(0, before - result.length);
  }

  return result;
}

export function trimHeaderPreservingCriticalFacts(headerText: string, maxChars: number): string {
  if (headerText.length <= maxChars) return headerText;
  const criticalStart = headerText.indexOf("应用信息：");
  if (criticalStart >= 0) {
    const criticalTail = headerText.slice(criticalStart);
    if (criticalStart > 0 && criticalTail.length < maxChars - 120) {
      const prefixBudget = maxChars - criticalTail.length - 60;
      return `${headerText.slice(0, Math.max(0, prefixBudget)).trimEnd()}\n（部分通用说明已精简）\n\n${criticalTail}`;
    }
    // criticalTail 本身超限时，彻底舍弃泛用前文，优先保留 criticalTail 头部（应用信息 + 目标节点 + 可点击性警示 + 白名单）
    if (criticalTail.length <= maxChars) {
      return criticalTail;
    }
    return `${criticalTail.slice(0, Math.max(200, maxChars - 32)).trimEnd()}\n... 已精简后续非关键上下文`;
  }
  return `${headerText.slice(0, Math.max(200, maxChars - 40)).trimEnd()}\n... 已精简部分前文`;
}

export function fitTreeLinesWithinBudget(
  lines: string[],
  budgetChars: number,
  pickedNodeToken: string | null,
): string[] {
  if (budgetChars <= 0 || lines.length === 0) return [];
  const totalChars = lines.reduce((sum, line) => sum + line.length + 1, 0);
  if (totalChars <= budgetChars) return lines;

  const capLine = (line: string, limit: number): string => {
    if (line.length <= limit) return line;
    if (limit <= 4) return line.slice(0, Math.max(0, limit));
    return `${line.slice(0, limit - 3)}...`;
  };

  const pickedIndex = pickedNodeToken
    ? lines.findIndex((line) => line.trimStart().startsWith(pickedNodeToken))
    : -1;
  if (pickedIndex < 0) {
    const out: string[] = [];
    let used = 0;
    for (const line of lines) {
      const nextLen = line.length + (out.length > 0 ? 1 : 0);
      if (used + nextLen > budgetChars) {
        if (out.length === 0) {
          out.push(capLine(line, budgetChars));
        }
        break;
      }
      out.push(line);
      used += nextLen;
    }
    return out;
  }

  // 从 pickedNode 所在行向前后扩展，确保目标节点及父兄节点优先保留在预算内
  let start = pickedIndex;
  let end = pickedIndex;
  const pickedLine = capLine(lines[pickedIndex]!, budgetChars);
  let used = pickedLine.length;
  while (start > 0 || end < lines.length - 1) {
    let expanded = false;
    if (start > 0) {
      const nextLen = lines[start - 1]!.length + 1;
      if (used + nextLen <= budgetChars) {
        start -= 1;
        used += nextLen;
        expanded = true;
      }
    }
    if (end < lines.length - 1) {
      const nextLen = lines[end + 1]!.length + 1;
      if (used + nextLen <= budgetChars) {
        end += 1;
        used += nextLen;
        expanded = true;
      }
    }
    if (!expanded) break;
  }
  const result = lines.slice(start, end + 1);
  result[pickedIndex - start] = pickedLine;
  return result;
}

export function stripRedundantExternalSections(beforeTree: string): string {
  return beforeTree
    .replace(
      /\n字段类型硬约束[\s\S]*?(?=\n(?:应用信息：|GKD v1\.13\+ 滑动规则硬约束))/,
      "\n（字段类型硬约束与 JSON5 示例已在 system 指令中给出，此处省略重复文本）\n",
    )
    .replace(/\n\d+\.\s*代码块之后附上“测试反馈格式”[^\n]*/g, "");
}

export function limitCompactPromptChars(prompt: string): string {
  if (prompt.length <= MAX_COMPACT_PROMPT_CHARS) return prompt;
  const selfCheckIdx = prompt.lastIndexOf("\n输出前自检");
  if (selfCheckIdx > 0) {
    const tail = prompt.slice(selfCheckIdx);
    const keepHead = MAX_COMPACT_PROMPT_CHARS - tail.length - 80;
    if (keepHead > 400) {
      return [
        prompt.slice(0, keepHead).trimEnd(),
        "",
        `... 已按内置 AI 请求限制省略 ${prompt.length - keepHead - tail.length} 个字符`,
        tail.trimStart(),
      ].join("\n");
    }
  }
  return [
    prompt.slice(0, MAX_COMPACT_PROMPT_CHARS - 80).trimEnd(),
    "",
    `... 已按内置 AI 请求限制省略 ${prompt.length - MAX_COMPACT_PROMPT_CHARS + 80} 个字符`,
  ].join("\n");
}

export function splitPromptTreeExcerpt(prompt: string): [string, string[], string[]] {
  const parts = prompt.split(/\n节点树摘要：/);
  if (parts.length < 2) return [prompt, [], []];
  const beforeTree = parts[0] ?? prompt;
  const afterMarker = parts.slice(1).join("\n节点树摘要：");
  const selfCheckIndex = afterMarker.indexOf("\n输出前自检");
  const treeText = selfCheckIndex >= 0 ? afterMarker.slice(0, selfCheckIndex) : afterMarker;
  const tailText = selfCheckIndex >= 0 ? afterMarker.slice(selfCheckIndex) : "";
  const treeExcerpt = treeText
    .split(/\r?\n/)
    .map((line) => line.trimEnd())
    .filter((line) => line.trim().length > 0);
  const afterTree = tailText
    .split(/\r?\n/)
    .map((line) => line.trimEnd())
    .filter((line) => line.trim().length > 0);
  return [beforeTree, treeExcerpt, afterTree];
}

export function compactPromptLines(prompt: string): string[] {
  const lines = prompt
    .split(/\r?\n/)
    .map((line) => line.trimEnd());
  const compactLines: string[] = [];
  let blankCount = 0;

  for (const line of lines) {
    if (!line.trim()) {
      blankCount += 1;
      if (blankCount <= 1) compactLines.push("");
      continue;
    }
    blankCount = 0;
    compactLines.push(line);
  }

  while (compactLines.length > 0 && !compactLines[compactLines.length - 1]?.trim()) {
    compactLines.pop();
  }
  return compactLines;
}
