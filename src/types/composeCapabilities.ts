/**
 * 规则组装能力相关的领域类型。
 *
 * 这一层只描述数据形状，不依赖能力清单等运行时数据，避免 `types -> data` 的反向依赖。
 */

export type GkdActionName =
  | "click"
  | "clickNode"
  | "clickCenter"
  | "longClick"
  | "longClickNode"
  | "longClickCenter"
  | "back"
  | "swipe"
  | "none";

export type SelectorTextForm =
  | "full"
  | "startsWith"
  | "endsWith"
  | "prefixSuffix"
  | "contains"
  | "regex";
