/** Split from gkdRuleValidation.ts — behavior preserved; public API is re-exported by ./gkdRuleValidation. */
export const APP_FIELDS = new Set(["id", "name", "groups"]);

export const GROUP_FIELDS = new Set([
  "key",
  "name",
  "desc",
  "enable",
  "rules",
  "activityIds",
  "excludeActivityIds",
  "versionCode",
  "excludeVersionCodes",
  "versionCodes",
  "versionName",
  "excludeVersionNames",
  "versionNames",
  "actionCd",
  "cd",
  "actionDelay",
  "delay",
  "fastQuery",
  "matchRoot",
  "matchDelay",
  "matchTime",
  "actionMaximum",
  "resetMatch",
  "actionCdKey",
  "actionMaximumKey",
  "order",
  "forcedTime",
  "snapshotUrls",
  "excludeSnapshotUrls",
  "exampleUrls",
  "priorityTime",
  "priorityActionMaximum",
  "scopeKeys",
  "ignoreGlobalGroupMatch",
  "action",
  "position",
  "swipeArg",
]);

export const RULE_FIELDS = new Set([
  "key",
  "name",
  "preKeys",
  "action",
  "matches",
  "anyMatches",
  "excludeMatches",
  "excludeAllMatches",
  "activityIds",
  "excludeActivityIds",
  "fastQuery",
  "matchRoot",
  "actionDelay",
  "matchDelay",
  "matchTime",
  "actionMaximum",
  "actionCd",
  "cd",
  "delay",
  "forcedTime",
  "resetMatch",
  "versionCode",
  "versionCodes",
  "excludeVersionCodes",
  "versionName",
  "versionNames",
  "excludeVersionNames",
  "snapshotUrls",
  "excludeSnapshotUrls",
  "exampleUrls",
  "actionCdKey",
  "actionMaximumKey",
  "order",
  "priorityTime",
  "priorityActionMaximum",
  "position",
  "swipeArg",
]);

/**
 * 官方 RawGlobalGroup 继承 RawCommonProps + RawGroupProps + RawGlobalRuleProps，
 * 不包含应用规则组的 activityIds/version/action/position/swipeArg/ignoreGlobalGroupMatch。
 */
export const GLOBAL_GROUP_FIELDS = new Set([
  "key",
  "name",
  "desc",
  "enable",
  "rules",
  "scopeKeys",
  "actionCd",
  "actionDelay",
  "fastQuery",
  "matchRoot",
  "matchDelay",
  "matchTime",
  "actionMaximum",
  "resetMatch",
  "actionCdKey",
  "actionMaximumKey",
  "order",
  "forcedTime",
  "snapshotUrls",
  "excludeSnapshotUrls",
  "exampleUrls",
  "priorityTime",
  "priorityActionMaximum",
  "matchAnyApp",
  "matchLauncher",
  "matchSystemApp",
  "apps",
  "disableIfAppGroupMatch",
]);

/** 官方 RawGlobalRule 继承 RawRuleProps + RawGlobalRuleProps，不包含应用作用域字段。 */
export const GLOBAL_RULE_FIELDS = new Set([
  "key",
  "name",
  "preKeys",
  "action",
  "matches",
  "anyMatches",
  "excludeMatches",
  "excludeAllMatches",
  "fastQuery",
  "matchRoot",
  "actionDelay",
  "matchDelay",
  "matchTime",
  "actionMaximum",
  "actionCd",
  "forcedTime",
  "resetMatch",
  "snapshotUrls",
  "excludeSnapshotUrls",
  "exampleUrls",
  "actionCdKey",
  "actionMaximumKey",
  "order",
  "priorityTime",
  "priorityActionMaximum",
  "position",
  "swipeArg",
  "matchAnyApp",
  "matchLauncher",
  "matchSystemApp",
  "apps",
]);

export const GLOBAL_APP_FIELDS = new Set([
  "id",
  "enable",
  "activityIds",
  "excludeActivityIds",
  "versionCode",
  "versionCodes",
  "excludeVersionCodes",
  "versionName",
  "versionNames",
  "excludeVersionNames",
]);

/**
 * 官方 RawGlobalRuleApp：全局规则 apps 项没有 enable 字段
 * （RawGlobalApp 才有 enable，只用于 RawGlobalGroup.apps）。
 */
export const GLOBAL_RULE_APP_FIELDS = new Set([
  "id",
  "activityIds",
  "excludeActivityIds",
  "versionCode",
  "versionCodes",
  "excludeVersionCodes",
  "versionName",
  "versionNames",
  "excludeVersionNames",
]);

export const SUBSCRIPTION_FIELDS = new Set([
  "id",
  "name",
  "version",
  "author",
  "apps",
  "globalGroups",
  "categories",
  "updateUrl",
  "checkUpdateUrl",
  "supportUri",
]);

export const CATEGORY_FIELDS = new Set(["key", "name", "enable", "desc"]);

export const ACTION_NAMES = new Set([
  "click",
  "clickNode",
  "clickCenter",
  "longClick",
  "longClickNode",
  "longClickCenter",
  "back",
  "swipe",
  "none",
]);

export const RESET_MATCH_VALUES = new Set(["app", "activity", "match"]);

export const POSITION_FIELDS = new Set(["left", "top", "right", "bottom", "x", "y"]);

export const SWIPE_ARG_FIELDS = new Set(["start", "end", "duration"]);

export const SELECTOR_FIELDS = [
  "matches",
  "anyMatches",
  "excludeMatches",
  "excludeAllMatches",
] as const;
