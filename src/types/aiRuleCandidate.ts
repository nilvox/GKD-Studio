import type { AppRuleDraft, GkdSwipeArg } from "./ruleDraft";

export interface AiRuleCandidate {
  id: string;
  title: string;
  summary: string;
  risk: string;
  app: AppRuleDraft;
  /** 画布原地微调前的 AI 原始滑动轨迹，供「恢复 AI 原轨迹」一键还原；可选，不破坏既有字段。 */
  originalSwipeArg?: GkdSwipeArg;
}
