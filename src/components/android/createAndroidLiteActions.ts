import { createWorkspaceActions } from "./createWorkspaceActions";
import { createAiActions } from "./createAiActions";
import { createShellActions } from "./createShellActions";
import type { ActionScope } from "./actionScopeTypes";
import type { AndroidLiteActions } from "./actionContracts";

export function createAndroidLiteActions(scope: ActionScope): AndroidLiteActions {
  // Factories only call cross-group actions after composition; the registry type is
  // completed before any UI event can dispatch.
  const actions = {} as AndroidLiteActions;
  Object.assign(actions, createWorkspaceActions(scope, actions));
  Object.assign(actions, createAiActions(scope, actions));
  Object.assign(actions, createShellActions(scope, actions));
  return actions;
}
