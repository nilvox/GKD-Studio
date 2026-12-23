// 主界面与子组件共享的界面常量。
export const CUSTOM_SCENARIO_OPTION_ID = "__custom_scenario__";

/**
 * 2026-11-03 发行版下架项。
 * 实现和测试暂时保留，仅从 Android 发行界面隐藏；恢复前需重新做真机验收。
 */
export const ARCHIVED_RELEASE_UI = {
  locatorEditor: false,
  nodeSelectionPanel: false,
  ruleSnapshotPanel: false,
} as const;
