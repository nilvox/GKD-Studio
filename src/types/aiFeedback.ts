/**
 * AI 生成规则后的用户反馈枚举。
 *
 * 属于领域契约，供 authoringFeedback、aiModel 和 UI 共同引用，避免这些模块互相依赖。
 */

export type AiFeedbackResult =
  | "success"
  | "not-triggered"
  | "triggered-no-close"
  | "mistouch"
  | "swipe-no-effect"
  | "swipe-wrong-direction"
  | "swipe-loop"
  | "swipe-mistouch"
  | "other";
