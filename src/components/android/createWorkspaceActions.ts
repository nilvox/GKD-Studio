import type { WorkspaceScope } from "./actionScopeTypes";
import type { AndroidLiteActions, WorkspaceActions } from "./actionContracts";
import { createWorkspaceSnapshotActions } from "./createWorkspaceSnapshotActions";
import { createWorkspaceCandidateActions } from "./createWorkspaceCandidateActions";
import { createWorkspaceSwipeActions } from "./createWorkspaceSwipeActions";
import { createWorkspaceFlowActions } from "./createWorkspaceFlowActions";

// Workspace action composition root. Each module owns one cohesive action group.
export function createWorkspaceActions(
  scope: WorkspaceScope,
  actions: AndroidLiteActions,
): WorkspaceActions {
  return {
    ...createWorkspaceSnapshotActions(scope, actions),
    ...createWorkspaceCandidateActions(scope, actions),
    ...createWorkspaceSwipeActions(scope, actions),
    ...createWorkspaceFlowActions(scope, actions),
  };
}
