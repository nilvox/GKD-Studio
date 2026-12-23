/** Split from aiCandidateVerification.ts — behavior preserved; public API is re-exported by ./aiCandidateVerification. */
import { DANGEROUS_CLICK_WORDS } from "../data/riskWords";
import type { AiRuleCandidate } from "../types/aiRuleCandidate";
import type { NormalizedSnapshotNode } from "../types/gkdSnapshot";
import type { AppRuleDraft, RuleDraft } from "../types/ruleDraft";

export const MAX_AI_REPAIR_ROUNDS = 3;

export type AiVerificationFailureCode =
  | "app_mismatch"
  | "picked_node_missing"
  | "missing_matches"
  | "invalid_selector"
  | "partial_scope"
  | "activity_mismatch"
  | "zero_hit"
  | "unsatisfied_condition"
  | "multi_hit"
  | "wrong_target"
  | "swipe_invalid";

export interface AiVerifiedNode {
  id: number;
  className: string;
  text: string | null;
  desc: string | null;
  bounds: {
    left: number;
    top: number;
    right: number;
    bottom: number;
  };
}

export interface AiRuleVerification {
  groupIndex: number;
  ruleIndex: number;
  matches: string[];
  anyMatches?: string[];
  status: "pass" | "fail" | "unknown";
  hitCount: number;
  hitNodes: AiVerifiedNode[];
  hitNodeIds: number[];
  extraNodeIds: number[];
  hitPickedNode: boolean;
  failureCodes: AiVerificationFailureCode[];
  diagnostics: string[];
}

export interface AiCandidateVerification {
  candidateId: string;
  title: string;
  status: "pass" | "fail" | "unknown";
  allRulesPass: boolean;
  rules: AiRuleVerification[];
  matchedNodeIds: number[];
  extraNodeIds: number[];
  hitPickedNode: boolean;
  failureCodes: AiVerificationFailureCode[];
  diagnostics: string[];
}

export const OVERLAY_RESOURCE_SIGNALS = [
  "shade",
  "mask",
  "hotarea",
  "hot_area",
  "click_area",
  "clickarea",
  "click_group",
  "ad_click",
  "splash_click",
];

export const HIGH_RISK_AREA_RATIO = 0.35;

export const DANGEROUS_CTA_WORDS = [
  ...new Set([
    ...DANGEROUS_CLICK_WORDS,
    "下载",
    "安装",
    "打开",
    "立即打开",
    "查看详情",
    "了解更多",
    "跳转",
    "购买",
  ]),
];

export const NEGATIVE_DISMISS_GUARD_RE =
  /(?:取消|关闭|跳过|暂不|拒绝|放弃|忽略|不感兴趣|不再提示|不了|稍后|以后再说|残忍拒绝|退出)/;

export const NON_CLICK_ACTIONS = new Set(["back", "swipe", "none"]);

export const CENTER_CLICK_ACTIONS = new Set(["clickCenter", "longClickCenter"]);

export interface AiCandidateVerificationOptions {
  allowActionDelay?: boolean;
}

export interface RerankedAiCandidatesResult {
  rankedCandidates: AiRuleCandidate[];
  verifications: AiCandidateVerification[];
  bestPassed: boolean;
  repairedCount: number;
}

export interface ScoredCandidateEntry {
  candidate: AiRuleCandidate;
  verification: AiCandidateVerification | undefined;
  score: number;
  originalIndex: number;
}

export const GENERIC_DISMISS_LABELS = new Set([
  "关闭",
  "取消",
  "跳过",
  "确定",
  "确认",
  "知道",
  "知道了",
  "不再提示",
  "close",
  "cancel",
  "skip",
  "ok",
]);

export interface CandidateRuleEntry {
  group: AppRuleDraft["groups"][number];
  groupIndex: number;
  rule: RuleDraft;
  ruleIndex: number;
  ruleVerification: AiRuleVerification | undefined;
  matches: string[];
  anyMatches: string[];
  allMatches: string[];
  hitNodes: NormalizedSnapshotNode[];
  primaryHitNode: NormalizedSnapshotNode | null;
}

export interface AiAutoRepairAssessment {
  needsRepair: boolean;
  reasons: string[];
}

export interface AutoRepairLoopResult extends RerankedAiCandidatesResult {
  autoRepairTriggered: boolean;
  autoRepairReasons: string[];
  autoRepairSucceeded: boolean;
  autoRepairError?: string;
}
