/** Split from helpPrompt.ts — behavior preserved; public API is re-exported by ./helpPrompt. */
import type { NodePickResult, NormalizedSnapshotNode, ParsedGkdSnapshot } from "../types/gkdSnapshot";
import { isDynamicCountdownText } from "./countdownText";
import { buildVisualTargetIds, findSafeClickableAncestorWithDiagnostics, getUnsafeClickableTargetReason } from "./visualTarget";
import { ClickTargetHint, ClickableTargetAnalysis } from "./helpPromptTypes";
import { shortName } from "./helpPromptTree";

/** 评估视觉摞与祖先链中的安全可点击容器，直接复用 visualTarget.ts 的单一事实源。 */
export function analyzeClickableTarget(
  snapshot: ParsedGkdSnapshot,
  pickResult: NodePickResult,
): ClickableTargetAnalysis {
  const pickedNode = pickResult.pickedNode;
  const ancestorDiag = findSafeClickableAncestorWithDiagnostics(snapshot, pickedNode);

  const visualStackNodeIds = buildVisualTargetIds({
    snapshot,
    pickedNode,
    clickableAncestor: ancestorDiag.safeAncestor,
  });
  const visualStackNodes = Array.from(visualStackNodeIds)
    .map((id) => snapshot.nodeById.get(id))
    .filter((n): n is NormalizedSnapshotNode => Boolean(n));

  let unsafeClickableCandidate: ClickableTargetAnalysis["unsafeClickableCandidate"] =
    ancestorDiag.unsafeClickableAncestor && ancestorDiag.unsafeReason
      ? {
          node: ancestorDiag.unsafeClickableAncestor,
          reason: ancestorDiag.unsafeReason,
        }
      : null;

  for (const candidate of visualStackNodes) {
    if (!candidate.attr.clickable || !candidate.attr.visibleToUser) continue;
    const unsafeReason = getUnsafeClickableTargetReason(
      snapshot,
      candidate,
      pickedNode,
    );
    if (!unsafeReason) {
      return {
        visualStackNodes,
        safeClickableTarget: candidate,
        unsafeClickableCandidate,
      };
    }
    unsafeClickableCandidate ??= { node: candidate, reason: unsafeReason };
  }

  if (ancestorDiag.safeAncestor) {
    return {
      visualStackNodes,
      safeClickableTarget: ancestorDiag.safeAncestor,
      unsafeClickableCandidate,
    };
  }

  return {
    visualStackNodes,
    safeClickableTarget: null,
    unsafeClickableCandidate,
  };
}

/** 为不可点击子节点生成精准的 @ 抬升子匹配示例，避免 text 为空但 desc 非空时错写 [text="..."]。 */
export function formatClickTargetHint(pickedNode: NormalizedSnapshotNode): ClickTargetHint {
  const pickedText = pickedNode.attr.text?.trim() ?? "";
  if (pickedText) {
    if (isDynamicCountdownText(pickedText)) {
      const expr =
        pickedText.endsWith("跳过") && !pickedText.startsWith("跳过")
          ? '[text$="跳过"]'
          : /^skip\b/i.test(pickedText)
            ? '[text^="Skip"]'
            : /\bskip$/i.test(pickedText)
              ? '[text$="skip"]'
              : '[text^="跳过"]';
      return { expression: expr, usesDesc: false };
    }
    return { expression: `[text=${JSON.stringify(pickedText)}]`, usesDesc: false };
  }

  const pickedDesc = pickedNode.attr.desc?.trim() ?? "";
  if (pickedDesc) {
    return { expression: `[desc=${JSON.stringify(pickedDesc)}]`, usesDesc: true };
  }

  if (pickedNode.attr.vid?.trim()) {
    return {
      expression: `[vid=${JSON.stringify(pickedNode.attr.vid.trim())}]`,
      usesDesc: false,
    };
  }
  if (pickedNode.attr.id?.trim()) {
    return {
      expression: `[id=${JSON.stringify(pickedNode.attr.id.trim())}]`,
      usesDesc: false,
    };
  }
  return { expression: shortName(pickedNode.attr.name), usesDesc: false };
}
