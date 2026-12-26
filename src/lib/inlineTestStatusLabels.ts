import type { InlineTestStatus } from "./inlineRuleTesting";

/** 内联测试状态的统一中文标签，供测试页、流程编辑器与动作层共享。 */
export function inlineStatusLabel(status: InlineTestStatus): string {
  const labels: Record<InlineTestStatus, string> = {
    idle: "未测试",
    testing: "测试中",
    tested: "已测试",
    ended: "已结束",
    valid: "有效",
    invalid: "无效",
    mistouch: "误触",
    other: "其他",
  };
  return labels[status];
}
