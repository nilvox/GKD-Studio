import { rulePrimarySelectorsForCheck } from "../rulePrimarySelectors";
import {
  type InlineAiSession,
  type InlineRuleTestItem,
} from "../inlineRuleTesting";
import {
  wasSelectorImported,
  type TestSubscriptionDraft,
} from "../testSubscription";
import type {
  NodePickResult,
  NodePoint,
  NormalizedSnapshotNode,
  ParsedGkdSnapshot,
} from "../../types/gkdSnapshot";
import type { SelectorCandidate } from "../../types/ruleDraft";

export function formatSnapshotAppName(
  snapshot: ParsedGkdSnapshot | null | undefined,
): string {
  return snapshot?.appInfo?.name || snapshot?.appId || "未知应用";
}

export function formatCompactContext({
  appName,
  nodeId,
}: {
  appName?: string;
  nodeId?: number | string;
}): { appName: string; nodeLabel: string } {
  return {
    appName: appName?.trim() || "未知应用",
    nodeLabel:
      nodeId === undefined || nodeId === "" ? "节点 -" : `节点 #${nodeId}`,
  };
}

export function selectorDisplayIndex(
  candidates: SelectorCandidate[],
  candidate: SelectorCandidate,
): number {
  const index = candidates.findIndex((item) => item.id === candidate.id);
  return index >= 0 ? index + 1 : 1;
}

export function controlKeyForPick(
  snapshot: ParsedGkdSnapshot | null,
  pickResult: NodePickResult | null,
): string {
  if (!snapshot || !pickResult) return "unknown-control";
  const node = pickResult.pickedNode;
  return [
    snapshot.id,
    node.id,
    node.attr.id ?? "",
    node.attr.vid ?? "",
    `${node.attr.left},${node.attr.top},${node.attr.right},${node.attr.bottom}`,
  ].join("|");
}

export function sessionMatchesCurrentAiContext(
  session: InlineAiSession,
  snapshotId: number | string | undefined,
  controlKey: string,
  nodeId?: number | string,
): boolean {
  if (!snapshotId) return false;
  if (String(session.snapshotId ?? "") !== String(snapshotId)) return false;
  if (controlKey && session.controlKey === controlKey) return true;
  if (
    nodeId !== undefined &&
    nodeId !== "" &&
    session.nodeId !== undefined &&
    session.nodeId !== "" &&
    String(session.nodeId) === String(nodeId)
  ) {
    return true;
  }
  return false;
}

export function pointFromControlKey(
  controlKey: string | undefined,
): NodePoint | null {
  if (!controlKey) return null;
  const bounds = controlKey.split("|")[4];
  if (!bounds) return null;
  const [left, top, right, bottom] = bounds.split(",").map(Number);
  if (![left, top, right, bottom].every(Number.isFinite)) return null;
  return {
    x: Math.round((left! + right!) / 2),
    y: Math.round((top! + bottom!) / 2),
  };
}

export function isInlineItemImported(
  draft: TestSubscriptionDraft,
  item: InlineRuleTestItem | null | undefined,
): boolean {
  if (!item) return false;
  if (item.importedAt !== undefined) return true;
  const rules = item.app.groups.flatMap((group) => group.rules);
  return (
    rules.length > 0 &&
    rules.some((rule) =>
      wasSelectorImported(draft, rulePrimarySelectorsForCheck(rule), {
        action: rule.action,
        swipeArg: rule.swipeArg,
        position: rule.position,
      }),
    )
  );
}

export function resolveSnapshotNodeById(
  targetSnapshot: ParsedGkdSnapshot,
  nodeId: number | string | undefined,
): NormalizedSnapshotNode | null {
  if (nodeId === undefined || nodeId === "") return null;
  const numericId = typeof nodeId === "number" ? nodeId : Number(nodeId);
  if (!Number.isFinite(numericId)) return null;
  return targetSnapshot.nodeById.get(numericId) ?? null;
}
