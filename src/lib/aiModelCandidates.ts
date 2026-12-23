/** Split from aiModel.ts — preserve behavior; public exports are re-exported by ../aiModel. */
import JSON5 from "json5";
import type { AppRuleDraft, RuleDraft } from "../types/ruleDraft";
import type { AiRuleCandidate } from "../types/aiRuleCandidate";
import { assertValidAppRuleDraft, validateAppRuleDraft, formatGkdRuleValidationIssues } from "./gkdRuleValidation";
import { isRecord } from "./aiModelUtils";
import { MAX_AI_CANDIDATES } from "./aiModelConfig";

export function parseAiCandidates(source: string): AiRuleCandidate[] {
  const fencedSnippets = extractFencedSnippets(source);
  let candidates = parseFencedSnippets(fencedSnippets);

  if (candidates.length === 0) {
    const objectSnippets = extractBalancedObjects(source);
    candidates = parseCandidateSnippets(objectSnippets);
  }

  if (candidates.length === 0) {
    const raw = extractJsonLikeText(source);
    const repaired = tryRepairJson5(raw);
    const parsed = JSON5.parse(repaired) as unknown;
    candidates = normalizeAiCandidatePayload(parsed, true);
  }

  const seenIds = new Set<string>();
  return candidates.map((candidate, index, allCandidates) => {
    const raw = candidate.id?.trim();
    const id = raw && !seenIds.has(raw) ? raw : `ai-${index + 1}`;
    seenIds.add(id);
    return {
      ...candidate,
      id,
      title: shouldReplaceCandidateTitle(candidate.title, allCandidates)
        ? `测试版 ${candidateLabel(index)}`
        : candidate.title,
    };
  });
}

export function cleanCodeSnippet(snippet: string): string {
  return snippet
    .trim()
    .replace(
      /^((?:\s|\/\/[^\n]*\n|\/\*[\s\S]*?\*\/)*)(?:export\s+default|module\.exports\s*=)\s+/i,
      "$1",
    )
    .replace(/;+\s*$/, "")
    .trim();
}

export function parseFencedSnippets(snippets: string[]): AiRuleCandidate[] {
  const out: AiRuleCandidate[] = [];
  for (const snippet of uniqueStrings(snippets)) {
    const cleaned = cleanCodeSnippet(snippet);
    const direct = parseCandidateSnippets([tryRepairJson5(cleaned)]);
    if (direct.length > 0) {
      out.push(...direct);
      continue;
    }
    const balanced = extractBalancedObjects(cleaned);
    if (balanced.length > 0) {
      out.push(...parseCandidateSnippets(balanced));
    }
  }
  return out;
}

export function parseCandidateSnippets(snippets: string[]): AiRuleCandidate[] {
  return uniqueStrings(snippets).flatMap((text) => {
    try {
      return normalizeAiCandidatePayload(JSON5.parse(text) as unknown);
    } catch {
      return [];
    }
  });
}

/**
 * 轻量级 JSON5 修复：尝试常见的 AI 输出问题后重新解析。
 * 1. 直接解析
 * 2. 若源是数组但缺少外层 candidates 包裹 → 包成 { candidates: [...] }
 * 3. 若失败则恢复原始内容（让上游抛出更准确的错误）
 */
export function tryRepairJson5(source: string): string {
  // 先试直接解析且结构符合 candidates 格式
  try {
    const parsed = JSON5.parse(source);
    if (
      isRecord(parsed) &&
      (Array.isArray(parsed.candidates) || isAppDraftLike(parsed))
    ) {
      return source;
    }
  } catch {
    // fall through to repair
  }

  const trimmed = source.trim();

  // 首字符是 [ → 可能是裸 candidates 数组，尝试包裹
  if (trimmed.startsWith("[")) {
    const wrapped = `{ candidates: ${trimmed} }`;
    try {
      JSON5.parse(wrapped);
      return wrapped;
    } catch {
      // 包裹失败，继续
    }
  }

  // 原样返回，让 parseAiCandidates 的 fallback 抛出具体错误
  return source;
}

export function shouldReplaceCandidateTitle(
  title: string,
  candidates: AiRuleCandidate[],
): boolean {
  const normalized = title.trim();
  if (!normalized) return true;
  if (/^粘贴规则\s*\d*$/u.test(normalized) && candidates.length > 1) return true;
  return candidates.filter((candidate) => candidate.title.trim() === normalized).length > 1;
}

export function candidateLabel(index: number): string {
  return String.fromCharCode("A".charCodeAt(0) + index);
}

export function extractJsonLikeText(source: string): string {
  const fenced = /```(?:json5?|javascript|js)?\s*([\s\S]*?)```/i.exec(source);
  if (fenced?.[1]) return cleanCodeSnippet(fenced[1]);

  const firstArray = source.indexOf("[");
  const lastArray = source.lastIndexOf("]");
  const firstObject = source.indexOf("{");
  const lastObject = source.lastIndexOf("}");
  if (
    firstArray >= 0 &&
    lastArray > firstArray &&
    (firstObject < 0 || firstArray < firstObject)
  ) {
    return cleanCodeSnippet(source.slice(firstArray, lastArray + 1));
  }
  if (firstObject >= 0 && lastObject > firstObject) {
    return cleanCodeSnippet(source.slice(firstObject, lastObject + 1));
  }
  return cleanCodeSnippet(source);
}

export function extractFencedSnippets(source: string): string[] {
  const snippets: string[] = [];
  const fencePattern = /```(?:json5?|javascript|js)?\s*([\s\S]*?)```/gi;
  for (const match of source.matchAll(fencePattern)) {
    if (match[1]?.trim()) snippets.push(match[1].trim());
  }
  return uniqueStrings(snippets);
}

export function extractBalancedObjects(source: string): string[] {
  const snippets: string[] = [];
  let start = -1;
  let depth = 0;
  let quote: string | null = null;
  let escaped = false;

  for (let index = 0; index < source.length; index += 1) {
    const char = source[index]!;
    if (quote) {
      if (escaped) {
        escaped = false;
      } else if (char === "\\") {
        escaped = true;
      } else if (char === quote) {
        quote = null;
      }
      continue;
    }

    if (depth > 0) {
      // 跳过 JSON5 单行注释 // ...
      if (char === "/" && source[index + 1] === "/") {
        index += 2;
        while (index < source.length && source[index] !== "\n") {
          index += 1;
        }
        continue;
      }
      // 跳过 JSON5 块注释 /* ... */
      if (char === "/" && source[index + 1] === "*") {
        index += 2;
        while (
          index + 1 < source.length &&
          !(source[index] === "*" && source[index + 1] === "/")
        ) {
          index += 1;
        }
        index += 1;
        continue;
      }
      if (char === '"' || char === "'" || char === "`") {
        quote = char;
        continue;
      }
    }

    if (char === "{") {
      if (depth === 0) start = index;
      depth += 1;
      continue;
    }
    if (char !== "}" || depth === 0) continue;

    depth -= 1;
    if (depth === 0 && start >= 0) {
      snippets.push(source.slice(start, index + 1).trim());
      start = -1;
    }
  }

  return snippets;
}

export function normalizeAiCandidatePayload(
  parsed: unknown,
  throwOnInvalid = false,
): AiRuleCandidate[] {
  if (isRecord(parsed) && Array.isArray(parsed.candidates)) {
    return parsed.candidates
      .slice(0, MAX_AI_CANDIDATES)
      .map((candidate, index) => normalizeCandidate(candidate, index));
  }

  if (isAppDraftLike(parsed)) {
    const app = normalizeAppDraft(parsed);
    assertValidAppRuleDraft(app, "AI 返回的 app", {
      strict: true,
      validateSelectors: true,
    });
    return [
      {
        id: "pasted-rule-1",
        title: "粘贴规则 1",
        summary: "从 AI 粘贴内容提取",
        risk: "请先加入测试区验证",
        app,
      },
    ];
  }

  if (throwOnInvalid) {
    throw new Error("AI 返回内容必须包含 candidates 数组或 GKD app 规则对象");
  }
  return [];
}

export function isAppDraftLike(value: unknown): boolean {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    Array.isArray(value.groups) &&
    value.groups.some(
      (group) =>
        isRecord(group) &&
        Array.isArray(group.rules) &&
        group.rules.some(
          (rule) =>
            isRecord(rule) &&
            (typeof rule.matches === "string" ||
              Array.isArray(rule.matches) ||
              typeof rule.anyMatches === "string" ||
              Array.isArray(rule.anyMatches)),
        ),
    )
  );
}

export function uniqueStrings(items: string[]): string[] {
  return [...new Set(items)];
}

export function normalizeCandidate(value: unknown, index: number): AiRuleCandidate {
  if (!isRecord(value)) {
    throw new Error(`AI 返回候选 ${index + 1} 必须是对象`);
  }
  if (!value.app) {
    throw new Error("AI 返回候选缺少 app");
  }

  const candidate = {
    id: typeof value.id === "string" && value.id.trim() ? value.id.trim() : `ai-${index + 1}`,
    title:
      typeof value.title === "string" && value.title.trim()
        ? value.title.trim()
        : `测试版 ${index + 1}`,
    summary: typeof value.summary === "string" ? value.summary : "",
    risk: typeof value.risk === "string" ? value.risk : "",
    app: normalizeAppDraft(value.app),
  };
  const validation = validateAppRuleDraft(candidate.app, {
    strict: true,
    validateSelectors: true,
  });
  if (!validation.valid) {
    throw new Error(
      `AI 返回候选 ${index + 1} 的 app 不合法：${formatGkdRuleValidationIssues(validation)}`,
    );
  }
  return candidate;
}

export function normalizeAppDraft(value: unknown): AppRuleDraft {
  if (!isRecord(value) || typeof value.id !== "string") {
    throw new Error("AI 返回 app 缺少 id");
  }
  if (!Array.isArray(value.groups)) {
    throw new Error("AI 返回 app 缺少 groups");
  }

  return {
    id: value.id,
    name: typeof value.name === "string" ? value.name : value.id,
    groups: value.groups.map(normalizeGroupDraft),
  };
}

export function normalizeGroupDraft(value: unknown): AppRuleDraft["groups"][number] {
  if (!isRecord(value) || !Array.isArray(value.rules)) {
    throw new Error("AI 返回 group 缺少 rules");
  }

  const group = {
    ...value,
    key: typeof value.key === "number" ? value.key : 0,
    name: typeof value.name === "string" ? value.name : "AI 规则候选",
    rules: value.rules.map(normalizeRuleDraft),
  } as AppRuleDraft["groups"][number];
  return group;
}

export function normalizeRuleDraft(value: unknown): RuleDraft {
  if (!isRecord(value)) {
    throw new Error("AI 返回 rule 必须是对象");
  }
  const matches = normalizeRuleMatches(value.matches, "matches");
  const anyMatches = normalizeRuleMatches(value.anyMatches, "anyMatches");
  const excludeMatches = normalizeRuleMatches(value.excludeMatches, "excludeMatches");
  const excludeAllMatches = normalizeRuleMatches(
    value.excludeAllMatches,
    "excludeAllMatches",
  );
  if (matches.length === 0 && anyMatches.length === 0) {
    throw new Error("AI 返回 rule 缺少 matches");
  }

  const normalized: Record<string, unknown> = {
    ...value,
    key: typeof value.key === "number" ? value.key : 0,
    ...(anyMatches.length > 0 ? { anyMatches } : {}),
    ...(excludeMatches.length > 0 ? { excludeMatches } : {}),
    ...(excludeAllMatches.length > 0 ? { excludeAllMatches } : {}),
  };
  if (matches.length > 0) {
    normalized.matches = matches;
  } else {
    delete normalized.matches;
  }
  return normalized as unknown as RuleDraft;
}

export function normalizeRuleMatches(value: unknown, field: string): string[] {
  if (value === undefined || value === null) return [];
  if (typeof value === "string") return [value];
  if (!Array.isArray(value) || !value.every((item) => typeof item === "string")) {
    throw new Error(`AI 返回 rule.${field} 必须是选择器文字或全字符串数组`);
  }
  return value;
}
