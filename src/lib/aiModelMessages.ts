/** Split from aiModelPrompts.ts — behavior preserved; public API is re-exported by ./aiModelPrompts. */
import { AiChatMessage, BuildAiGenerateMessagesInput } from "./aiModelTypes";
import { promptLooksLikeSwipe } from "./aiModelSwipe";
import { compactPromptForAi } from "./aiModelPromptCompact";
import { buildSystemPrompt } from "./aiModelSystemPrompt";
import { buildUserContent } from "./aiModelMessageUtils";

export function buildAiGenerateMessages({
  mode,
  prompt,
  imageUrl,
  compactPrompt = true,
}: BuildAiGenerateMessagesInput): AiChatMessage[] {
  const promptForAi = compactPrompt ? compactPromptForAi(prompt) : prompt;
  const userText = [
    mode === "flow" ? "请生成多步骤流程规则候选。" : "请生成单步规则候选。",
    "候选必须按诊断矩阵覆盖不同失败原因，不要只改标题或重复同一种 selector。",
    imageUrl
      ? "已附带当前快照截图，请结合截图视觉位置、节点树和候选 selector 判断真实按钮层。"
      : "",
    "下面是工具生成的关键上下文 prompt：",
    promptForAi,
  ]
    .filter(Boolean)
    .join("\n\n");
  return [
    {
      role: "system",
      content: buildSystemPrompt(mode, promptLooksLikeSwipe(prompt)),
    },
    {
      role: "user",
      content: buildUserContent(userText, imageUrl),
    },
  ];
}

export function buildAiAutoRepairMessages({
  originalPrompt,
  failurePrompt,
  imageUrl,
}: {
  originalPrompt: string;
  failurePrompt: string;
  imageUrl?: string;
}): AiChatMessage[] {
  const userText = [
    "上一轮候选未能直接通过本地静态快照验靶或稳定性检查，请严格对照下面的失败诊断直接修正并重新返回 2-3 个候选。",
    imageUrl ? "已附带当前快照截图，请结合视觉布局和同屏文案锚点修正。" : "",
    "",
    failurePrompt,
    "",
    "原始快照上下文参考：",
    compactPromptForAi(originalPrompt),
    "",
    "重要：只返回一个单一 JSON5 对象，将修正后的所有候选放入同一个 candidates 数组：{ candidates: [...] }。不要返回 Markdown 解释或测试反馈格式。",
  ]
    .filter((line) => line !== "")
    .join("\n");
  return [
    {
      role: "system",
      content: buildSystemPrompt(
        "single",
        promptLooksLikeSwipe(`${originalPrompt}\n${failurePrompt}`),
      ),
    },
    {
      role: "user",
      content: buildUserContent(userText, imageUrl),
    },
  ];
}
