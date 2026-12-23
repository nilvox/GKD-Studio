import type { ComposeStep, ComposeSwipeInput } from "../types/ruleComposer";
import type { GkdActionName } from "../data/composeCapabilities";
import { GKD_TEXT_FORMS, getGkdAction } from "../data/composeCapabilities";
import { analyzeTextTemplate, buildComposeMatches, deriveFormValue, pickPrimaryAttr } from "../lib/selectorForm";
import { CONTEXT_MODE_OPTIONS } from "./copyRulePanelShared";
import type { ParsedGkdSnapshot } from "../types/gkdSnapshot";

export function buildStepEditorPreview(step: ComposeStep, snapshot: ParsedGkdSnapshot) {
  const actionCapability = getGkdAction(step.action);
  const formCapability = GKD_TEXT_FORMS.find((item) => item.value === step.selectorForm);
  const contextOption = CONTEXT_MODE_OPTIONS.find((item) => item.value === step.contextMode);
  const swipe: ComposeSwipeInput =
    step.swipeArg ?? { direction: "up", distancePercent: 60, duration: 300 };
  const pickedNode = step.nodeId !== null ? snapshot.nodeById.get(step.nodeId) ?? null : null;
  const pickedPrimary = pickedNode ? pickPrimaryAttr(pickedNode) : null;
  const textTemplate =
    pickedPrimary && (pickedPrimary.attr === "text" || pickedPrimary.attr === "desc")
      ? analyzeTextTemplate(pickedPrimary.value)
      : null;
  const autoTextValue =
    pickedPrimary && (pickedPrimary.attr === "text" || pickedPrimary.attr === "desc")
      ? deriveFormValue(pickedPrimary.value, step.selectorForm)
      : null;
  const hasTextAttr = Boolean(
    pickedPrimary && (pickedPrimary.attr === "text" || pickedPrimary.attr === "desc"),
  );
  const selectorPreview = pickedNode
    ? buildComposeMatches({
        snapshot,
        node: pickedNode,
        form: step.selectorForm,
        contextMode: step.contextMode,
        contextNodeId: step.contextNodeId ?? null,
        textValueOverrides: {
          value: step.textValueOverride ?? null,
          prefix: step.textPrefixOverride ?? null,
          suffix: step.textSuffixOverride ?? null,
        },
      })
    : null;
  const guardNodeIds = step.guardNodeIds ?? [];
  const excludeNodeIds = step.excludeNodeIds ?? [];
  const guardPreviewMatches = guardNodeIds.flatMap((guardId) => {
    const guardNode = snapshot.nodeById.get(guardId);
    if (!guardNode) return [];
    return buildComposeMatches({
      snapshot,
      node: guardNode,
      form: "full",
      contextMode: "target",
    }).matches;
  });
  const previewMatches = [...guardPreviewMatches, ...(selectorPreview?.matches ?? [])];

  return {
    actionCapability,
    formCapability,
    contextOption,
    swipe,
    pickedNode,
    textTemplate,
    autoTextValue,
    hasTextAttr,
    selectorPreview,
    guardNodeIds,
    excludeNodeIds,
    guardPreviewMatches,
    previewMatches,
  };
}

export type StepEditorPreview = ReturnType<typeof buildStepEditorPreview>;
export type StepEditorAction = GkdActionName;
