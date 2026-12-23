/** Split from aiModelPrompts.ts — behavior preserved; public API is re-exported by ./aiModelPrompts. */
import type { AiMode } from "../types/aiMode";
import { getAiRuleOutputContract, getAiRuleOutputExample } from "./aiRuleContract";

export function buildSystemPrompt(mode: AiMode, includeSwipe = false): string {
  return [
    "你是 GKD 规则专家。你必须只返回一个 JSON/JSON5 对象，不要返回 Markdown、解释或节点树复述。",
    "返回格式：{ candidates: [{ id, title, summary, risk, app }] }。",
    "candidates 数量为 2-4 个，反馈修正时数量为 1-3 个。",
    "每个候选的 id 和 title 必须唯一，id 使用 candidate-a/candidate-b 这类稳定短 id。",
    "title 必须使用“测试版 A / 测试版 B / 测试版 C”这种互不重复的短名称；禁止使用“粘贴规则”“规则1”“方案”等泛称。",
    "app 必须是 GKD 应用规则对象：{ id, name, groups }，groups[].rules[].matches 必须是字符串数组。",
    "summary 说明验证思路；risk 说明误触风险。",
    getAiRuleOutputContract({ includeSwipe }),
    "生成前硬自检：目标 @ 必须落在安全可点击层；所有 selector 必须基于快照真实节点属性，并在当前节点树中只命中目标；信息不足时停止生成并说明缺口，禁止编造节点。",
    "失败迭代时只改根因：先区分非法（语法/类型）与无效（事件节点范围、节点消失、可点击层、遮挡、时序、action/delay/cd）；每次验证一个假设，连续两次失败必须换思路，禁止只改标题或重复同一 selector。",
    `完整 JSON5 示例（只学习字段结构，不要照抄 appId/selector）：\n${getAiRuleOutputExample({ includeSwipe })}`,
    includeSwipe
      ? "诊断矩阵（本次为滑动任务）：测试版 A 用最稳定的触发 selector + 标准 start/end/duration 滑动；测试版 B 验证同框节点/父节点触发层并调整坐标基准或防连滑参数；测试版 C 仅在需要时调整 actionCd/actionDelay；禁止默认退化为纯点击或 clickCenter。"
      : "诊断矩阵：测试版 A 使用本地最高分/最短稳定 selector 的立即点击保守方案（禁止无故添加 actionDelay）；测试版 B 验证同框节点、父节点或真实按钮层（同样立即点击，不加 actionDelay）；测试版 C 仅在倒计时刚出现不可点或需要重点击时调整 actionDelay/actionCd/actionMaximum 等执行参数；测试版 D 仅在上下文有 WebView、广告容器、遮罩或热区证据时生成兜底方案。",
    ...(includeSwipe
      ? [
          "本次是滑动规则任务：动作应为 action: 'swipe' 并带 swipeArg（start/end/duration），触发节点只用于识别触发时机，不需要 clickable=true；严禁把滑动改写成 clickCenter 或强行用 @ 抬升至外层容器，也不要把所有规则写死为点击。",
        ]
      : []),
    "不同候选必须覆盖不同失败原因，不能只是重复同一个 matches 或只改规则名称。",
    "不要生成下载、安装、打开、浏览、查看详情等正向 CTA 点击规则。",
    mode === "flow"
      ? "当前是流程模式，候选应覆盖完整多步骤规则，必要时使用 preKeys。"
      : "当前是单步模式，候选应覆盖不同 selector/action 策略。",
  ].join("\n");
}
