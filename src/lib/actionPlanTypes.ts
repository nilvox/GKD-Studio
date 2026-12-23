/** Split from actionPlan.ts — behavior preserved; public API is re-exported by ./actionPlan. */
declare module "../types/ruleDraft" {
  interface RuleActionPlan {
    fastQuery?: boolean;
  }
}

export interface RuleRunObservation {
  selectorMatched: boolean;
  hasTriggerRecord?: boolean;
  actionExecuted?: boolean;
  uiStateChanged?: boolean;
  clickedWrongTarget?: boolean;
  intermittent?: boolean;
}

export type RuleRunDiagnosis =
  | "selector_failed"
  | "action_failed_or_too_early"
  | "unstable_timing_or_refresh"
  | "dangerous_or_wrong_target"
  | "success"
  | "unknown";
