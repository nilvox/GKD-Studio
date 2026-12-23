/**
 * 改进版变体 A：画布正下方的紧凑滑动轨迹条。
 * 未选触发特征时只显示第 1 步引导；已选特征后提供方向预设、坐标基准、
 * 护栏提示与默认折叠的高级表达式设置。
 */
export { GKD_SWIPE_TRAJECTORY_HINT } from "./AndroidAiShared";

export { resolveSwipeAxisKeys, parseSwipeDraftDuration, validateSwipeDraftFields, applySwipeDirectionPreset, draftFromSwipeArg, switchSwipeAnchorDraft, resolveSwipeDraftDirection, isSwipeOutsideTriggerNode } from "./swipeTrajectoryBarLogic";
export { SwipeTrajectoryBar } from "./swipeTrajectoryBarMain";
export type { SwipeAxisKeys, SwipeDraftFieldErrors, SwipeTrajectoryBarProps } from "./swipeTrajectoryBarLogic";
