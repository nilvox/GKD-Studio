/** Split from aiCandidateVerification.ts — behavior preserved; public API is re-exported by ./aiCandidateVerification. */
import type { NormalizedSnapshotNode, ParsedGkdSnapshot } from "../types/gkdSnapshot";
import { isDynamicCountdownText, isSkipLikeText } from "./countdownText";
import { DANGEROUS_CTA_WORDS, GENERIC_DISMISS_LABELS, HIGH_RISK_AREA_RATIO, NEGATIVE_DISMISS_GUARD_RE, OVERLAY_RESOURCE_SIGNALS } from "./aiCandidateVerificationTypes";
import { extractBracketContents, maskQuotedLiterals } from "./aiCandidateSelectorTools";

export function shortName(name: string): string {
  return name.slice(name.lastIndexOf(".") + 1);
}

export function nodeAreaRatio(
  snapshot: ParsedGkdSnapshot,
  node: NormalizedSnapshotNode,
): number {
  const screenArea = Math.max(1, snapshot.screenWidth * snapshot.screenHeight);
  const w =
    node.attr.right > node.attr.left
      ? node.attr.right - node.attr.left
      : Math.max(0, node.attr.width);
  const h =
    node.attr.bottom > node.attr.top
      ? node.attr.bottom - node.attr.top
      : Math.max(0, node.attr.height);
  return (w * h) / screenArea;
}

export function isNodeInsideWebView(
  snapshot: ParsedGkdSnapshot,
  node: NormalizedSnapshotNode,
): boolean {
  let current: NormalizedSnapshotNode | undefined = node;
  let guard = 0;
  while (current && guard < 128) {
    if (/webview/i.test(current.attr.name)) return true;
    current = current.pid >= 0 ? snapshot.nodeById.get(current.pid) : undefined;
    guard += 1;
  }
  return false;
}

export function isOverlayOrHotAreaNode(
  snapshot: ParsedGkdSnapshot,
  node: NormalizedSnapshotNode,
): boolean {
  if (nodeAreaRatio(snapshot, node) > HIGH_RISK_AREA_RATIO) {
    return true;
  }
  const signals = `${node.attr.id ?? ""} ${node.attr.vid ?? ""} ${node.attr.desc ?? ""}`.toLowerCase();
  return OVERLAY_RESOURCE_SIGNALS.some((kw) => signals.includes(kw));
}

export function isDangerousCtaNode(node: NormalizedSnapshotNode): boolean {
  const textLabel = `${node.attr.text ?? ""} ${node.attr.desc ?? ""}`.trim();
  if (!textLabel) return false;
  if (NEGATIVE_DISMISS_GUARD_RE.test(textLabel) || isSkipLikeText(textLabel)) {
    return false;
  }
  const lower = textLabel.toLowerCase();
  return DANGEROUS_CTA_WORDS.some((word) => lower.includes(word.toLowerCase()));
}

export function hasHardcodedPositionAttrs(selectors: string[]): boolean {
  return selectors.some((expr) =>
    extractBracketContents(expr).some((inner) => {
      const masked = maskQuotedLiterals(inner);
      return /(?:^|[\s&|(,!])(?:left|top|right|bottom)\s*(?:=|!=|<|>|<=|>=)/.test(
        masked,
      );
    }),
  );
}

export function hasDynamicCountdownLiteral(selectors: string[]): boolean {
  for (const expr of selectors) {
    for (const inner of extractBracketContents(expr)) {
      for (const m of inner.matchAll(
        /(?:^|[\s&|(])(?:text|desc)\s*=\s*(["'])((?:\\.|(?!\1).)*)\1/g,
      )) {
        if (m[2] && isDynamicCountdownText(m[2])) {
          return true;
        }
      }
    }
  }
  return false;
}

export function isGenericFrameworkId(idValue: string): boolean {
  return /^(?:android:id\/|com\.android\.systemui:id\/)/i.test(idValue.trim());
}

export function isBareGenericDismissText(value: string): boolean {
  const trimmed = value.trim().toLowerCase();
  if (!trimmed) return true;
  if (GENERIC_DISMISS_LABELS.has(trimmed)) return true;
  return isDynamicCountdownText(trimmed);
}

export function collectContextualAnchorLiterals(snapshot: ParsedGkdSnapshot): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const node of snapshot.nodes) {
    if (!node.attr.visibleToUser) continue;
    for (const raw of [node.attr.text, node.attr.desc]) {
      const value = raw?.trim();
      if (!value || value.length < 2 || value.length > 40) continue;
      if (/^\d+$/.test(value)) continue;
      if (isBareGenericDismissText(value)) continue;
      if (seen.has(value)) continue;
      seen.add(value);
      out.push(value);
      if (out.length >= 6) return out;
    }
  }
  return out;
}

export function hasNonGenericContextualAnchor(
  selectors: string[],
  anyMatches: string[] = [],
): boolean {
  const combined = [...selectors, ...anyMatches];
  for (const expr of combined) {
    for (const inner of extractBracketContents(expr)) {
      for (const m of inner.matchAll(
        /(?:^|[\s&|(])(?:text|desc)\s*(?:\^=|\$=|\*=|=)\s*(["'])((?:\\.|(?!\1).)*)\1/g,
      )) {
        if (m[2] && !isBareGenericDismissText(m[2])) {
          return true;
        }
      }
      for (const m of inner.matchAll(
        /(?:^|[\s&|(])vid\s*(?:\^=|\$=|\*=|=)\s*(["'])((?:\\.|(?!\1).)*)\1/g,
      )) {
        if (m[2]?.trim()) return true;
      }
      for (const m of inner.matchAll(
        /(?:^|[\s&|(])id\s*(?:\^=|\$=|\*=|=)\s*(["'])((?:\\.|(?!\1).)*)\1/g,
      )) {
        if (m[2]?.trim() && !isGenericFrameworkId(m[2])) return true;
      }
    }
  }
  return false;
}

export function hasSemanticAttrInSelectors(selectors: string[]): boolean {
  return selectors.some((expr) =>
    extractBracketContents(expr).some((inner) => {
      const masked = maskQuotedLiterals(inner);
      return /(?:^|[\s&|(])(?:id|vid|text|desc)(?:\s*(?:=|!=|\^=|\$=|\*=|~=)|\b)/.test(
        masked,
      );
    }),
  );
}

export function hasOnlyGenericSystemId(selectors: string[]): boolean {
  const idMatches: string[] = [];
  let hasVid = false;
  let hasTextDesc = false;

  for (const expr of selectors) {
    for (const inner of extractBracketContents(expr)) {
      const masked = maskQuotedLiterals(inner);
      if (/(?:^|[\s&|(])vid(?:\s*(?:=|!=|\^=|\$=|\*=|~=)|\b)/.test(masked)) {
        hasVid = true;
      }
      if (
        /(?:^|[\s&|(])(?:text|desc)(?:\s*(?:=|!=|\^=|\$=|\*=|~=)|\b)/.test(masked)
      ) {
        hasTextDesc = true;
      }
      for (const m of inner.matchAll(
        /(?:^|[\s&|(])id\s*(?:\^=|\$=|\*=|=)\s*(["'])((?:\\.|(?!\1).)*)\1/g,
      )) {
        if (m[2]) idMatches.push(m[2]);
      }
    }
  }

  return idMatches.length > 0 && !hasVid && !hasTextDesc && idMatches.every(isGenericFrameworkId);
}
