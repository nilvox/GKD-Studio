/** Split from testSubscription.ts — behavior preserved; public API is re-exported by ./testSubscription. */
import type { AppRuleDraft, GlobalRuleGroup, SubscriptionCategoryDraft } from "../types/ruleDraft";

export interface RawSubscriptionDraft {
  id: number;
  name: string;
  version: number;
  author: string;
  apps: AppRuleDraft[];
  globalGroups?: GlobalRuleGroup[];
  categories?: SubscriptionCategoryDraft[];
}

export interface TestSubscriptionDraft {
  apps: AppRuleDraft[];
  globalGroups?: GlobalRuleGroup[];
  dirty: boolean;
  lastImportedAt?: number;
  lastImportedSummary?: TestSubscriptionSummary;
  importedSelectors: string[];
  importedRules: ImportedRuleRecord[];
}

export interface TestSubscriptionSummary {
  appCount: number;
  groupCount: number;
  ruleCount: number;
}

export interface ImportedRuleRecord {
  id: string;
  importedAt: number;
  appId: string;
  appName: string;
  groupName: string;
  ruleName: string;
  activityIds?: string | string[];
  matches: string[];
}

export interface AppIdentity {
  id: string;
  name: string;
}
