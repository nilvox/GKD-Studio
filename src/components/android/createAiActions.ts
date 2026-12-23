import type { AiScope } from "./actionScopeTypes";
import type { AndroidLiteActions, AiActions } from "./actionContracts";
import { createAiTestingActions } from "./createAiTestingActions";
import { createAiConfigActions } from "./createAiConfigActions";
import { createAiSessionActions } from "./createAiSessionActions";
import { createAiCandidateActions } from "./createAiCandidateActions";
import { createAiRunActions } from "./createAiRunActions";

// AI action composition root. Each module owns one cohesive action group.
export function createAiActions(
  scope: AiScope,
  actions: AndroidLiteActions,
): AiActions {
  return {
    ...createAiTestingActions(scope, actions),
    ...createAiConfigActions(scope, actions),
    ...createAiSessionActions(scope, actions),
    ...createAiCandidateActions(scope, actions),
    ...createAiRunActions(scope, actions),
  };
}
