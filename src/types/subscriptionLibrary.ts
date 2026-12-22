export interface SubscriptionRule {
  key?: number;
  matches?: string | string[];
  anyMatches?: string | string[];
  preKeys?: number | number[];
  actionCdKey?: number;
  actionMaximumKey?: number;
  [field: string]: unknown;
}

export interface SubscriptionGlobalApp {
  id: string;
  enable?: boolean;
  [field: string]: unknown;
}

export interface SubscriptionGroup {
  key: number;
  name: string;
  desc?: string;
  enable?: boolean;
  rules: SubscriptionRule[];
  [field: string]: unknown;
}

export interface SubscriptionGlobalRule extends SubscriptionRule {
  matchAnyApp?: boolean;
  matchLauncher?: boolean;
  matchSystemApp?: boolean;
  apps?: SubscriptionGlobalApp[];
}

export interface SubscriptionGlobalGroup extends SubscriptionGroup {
  rules: SubscriptionGlobalRule[];
  matchAnyApp?: boolean;
  matchLauncher?: boolean;
  matchSystemApp?: boolean;
  apps?: SubscriptionGlobalApp[];
  disableIfAppGroupMatch?: string;
}

export interface SubscriptionCategory {
  key: number;
  name: string;
  enable?: boolean | null;
}

export interface SubscriptionApp {
  id: string;
  name: string;
  groups: SubscriptionGroup[];
  [field: string]: unknown;
}

export interface LibraryApp {
  id: string;
  name?: string;
  groups: unknown[];
  [field: string]: unknown;
}

export interface LibrarySource {
  url: string;
  refreshedAt: number;
  error?: string;
  subscription: {
    id: number;
    name: string;
    version: number;
    author?: string;
    apps: LibraryApp[];
    globalGroups?: SubscriptionGlobalGroup[];
    categories?: SubscriptionCategory[];
    updateUrl?: string;
    checkUpdateUrl?: string;
    supportUri?: string;
    [field: string]: unknown;
  };
}

export interface LibrarySelectionBase {
  id: string;
  sourceUrl: string;
  subscriptionId: number;
  subscriptionName: string;
  version: number;
}

export interface AppLibrarySelection extends LibrarySelectionBase {
  kind: "app";
  app: SubscriptionApp;
}

export interface GlobalLibrarySelection extends LibrarySelectionBase {
  kind: "global";
  globalGroup: SubscriptionGlobalGroup;
}

export type LibrarySelection = AppLibrarySelection | GlobalLibrarySelection;

export interface LibraryImportRecord extends AppLibrarySelection {
  complete?: boolean;
  importedAt: number;
  deviceOrigin: string;
  /** Official GKD records use li.songe.gkd (with legacy stable/beta kept compatible); other IDs are historical fork records. */
  targetPackage: string;
  submittedApp: SubscriptionApp;
}

export type LibraryTest = LibrarySelection & {
  status: "syncing" | "testing" | "ended" | "valid" | "invalid" | "failed";
  error?: string;
};

export interface LibraryTestSubscription {
  id: number;
  name: string;
  version: number;
  author: string;
  apps: SubscriptionApp[];
  globalGroups?: SubscriptionGlobalGroup[];
}
