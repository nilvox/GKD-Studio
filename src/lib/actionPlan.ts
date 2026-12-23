/** 动作计划：为每条候选决定触发后的行为（action/max/cd/delay/matchRoot 等）。 */

export { buildActionPlan } from "./actionPlanBuild";
export { applyActionPlanToRule } from "./actionPlanApply";
export { diagnoseRuleRun } from "./actionPlanDiagnose";
export type { RuleRunObservation, RuleRunDiagnosis } from "./actionPlanTypes";
