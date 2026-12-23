/** Split from aiModelPrompts.ts — behavior preserved; public API is re-exported by ./aiModelPrompts. */
import JSON5 from "json5";
import { classifyAuthoringFeedback, formatAuthoringFeedbackPrompt, isSwipeGestureOrLoopFeedback, normalizeAuthoringFeedbackResult } from "./authoringFeedback";
import { AiCandidateFeedback, AiChatMessage, AiFeedbackHistoryItem, AiFeedbackHistoryRound, BuildAiBatchFeedbackMessagesInput, BuildAiFeedbackMessagesInput } from "./aiModelTypes";
import { candidateHasSwipeRule, collectCandidateSwipeSummaries, promptLooksLikeSwipe } from "./aiModelSwipe";
import { MAX_AI_FEEDBACK_MESSAGE_CHARS } from "./aiModelConfig";
import { compactPromptForAi } from "./aiModelPromptCompact";
import { buildSystemPrompt } from "./aiModelSystemPrompt";
import { buildUserContent } from "./aiModelMessageUtils";

export function buildAiFeedbackMessages({
  mode,
  originalPrompt,
  candidate,
  result,
  category,
  note,
  imageUrl,
  snapshotId,
  appId,
  staticValidation,
  diagnostics,
  limitations,
  knownLimitations,
}: BuildAiFeedbackMessagesInput): AiChatMessage[] {
  const feedback = formatAuthoringFeedbackPrompt({
    description: classifyAuthoringFeedback({
      result,
      category,
      note,
      staticValidation,
      diagnostics,
      limitations,
      knownLimitations,
      snapshotId,
      appId,
    }),
    staticValidation,
  });
  const userText = [
    mode === "flow"
      ? "用户测试了一个流程规则候选，请根据反馈修正并重新给出 1-3 个候选。"
      : "用户测试了一个单步规则候选，请根据反馈修正并重新给出 1-3 个候选。",
    imageUrl ? "已附带当前会话截图，请结合截图和测试反馈修正规则。" : "",
    "",
    "原始上下文：",
    compactPromptForAi(originalPrompt),
    "",
    "上次 AI 候选：",
    JSON5.stringify(candidate, null, 2),
    "",
    "测试结果：",
    normalizeAuthoringFeedbackResult(category ?? result),
    feedback,
    "",
    "用户补充说明：",
    note.trim() || "-",
    "",
    "重要：只返回一个单一 JSON5 对象，将修正后的所有候选放入同一个 candidates 数组：{ candidates: [...] }。不要返回 Markdown 解释或测试反馈格式。",
  ]
    .filter((line) => line !== "")
    .join("\n");
  return [
    {
      role: "system",
      content: buildSystemPrompt(
        mode,
        candidateHasSwipeRule(candidate) || promptLooksLikeSwipe(originalPrompt),
      ),
    },
    {
      role: "user",
      content: buildUserContent(fitAiFeedbackUserText(userText), imageUrl),
    },
  ];
}

export function buildAiBatchFeedbackMessages({
  mode,
  originalPrompt,
  feedbacks,
  imageUrl,
  feedbackHistory,
}: BuildAiBatchFeedbackMessagesInput): AiChatMessage[] {
  const historyLines = formatFeedbackHistoryForPrompt(feedbackHistory);
  const hasGestureOrLoopFeedback = feedbacks.some((feedback) =>
    isSwipeGestureOrLoopFeedback(String(feedback.category ?? feedback.result)),
  );
  const selectorConstraintLine = hasGestureOrLoopFeedback
    ? "重要：只返回一个单一 JSON5 对象，将修正后的所有候选放入同一个 candidates 数组：{ candidates: [...] }。不要返回 Markdown 解释或测试反馈格式。本轮返回的每个候选都必须是针对最新反馈修正后的新方案：对于“未触发/误滑”类失败严禁原样返回失败 selector；对于“手势未滑走/方向位置偏移/反复狂滑”类失败，允许保留已验证命中的触发 matches，集中调整 swipeArg（起终点/方向/时长）或 [visibleToUser=true]/actionCd/actionDelay。"
    : "重要：只返回一个单一 JSON5 对象，将修正后的所有候选放入同一个 candidates 数组：{ candidates: [...] }。不要返回 Markdown 解释或测试反馈格式。本轮返回的每个候选都必须是针对最新反馈修正后的新方案，严禁原样返回上一轮或历史轮次已被反馈失败的 selector。";
  const userText = [
    mode === "flow"
      ? "用户批量测试了多个流程规则候选，请根据所有反馈修正并重新给出 1-3 个候选。"
      : "用户批量测试了多个单步规则候选，请根据所有反馈修正并重新给出 1-3 个候选。",
    imageUrl ? "已附带当前会话截图，请结合截图和批量测试反馈修正规则。" : "",
    "",
    "原始上下文：",
    compactPromptForAi(originalPrompt),
    ...(historyLines ? ["", historyLines] : []),
    "",
    "本轮批量测试反馈：",
    JSON5.stringify(
      feedbacks.map((feedback) => ({
        candidateId: feedback.candidate.id,
        title: feedback.candidate.title,
        result: normalizeAuthoringFeedbackResult(feedback.category ?? feedback.result),
        note: feedback.note.trim() || "-",
        summary: formatAuthoringFeedbackPrompt({
          description: classifyAuthoringFeedback(feedback),
          staticValidation: feedback.staticValidation,
        }),
        candidate: feedback.candidate,
      })),
      null,
      2,
    ),
    "",
    selectorConstraintLine,
  ]
    .filter((line) => line !== "")
    .join("\n");
  return [
    {
      role: "system",
      content: buildSystemPrompt(
        mode,
        feedbacks.some((feedback) => candidateHasSwipeRule(feedback.candidate)) ||
          promptLooksLikeSwipe(originalPrompt),
      ),
    },
    {
      role: "user",
      content: buildUserContent(fitAiFeedbackUserText(userText), imageUrl),
    },
  ];
}

export function formatFeedbackHistoryForPrompt(
  feedbackHistory: AiFeedbackHistoryRound[] | undefined,
): string {
  if (!feedbackHistory || feedbackHistory.length === 0) return "";
  const anyGestureOrLoop = feedbackHistory.some((round) =>
    (round.items ?? []).some((item) => isSwipeGestureOrLoopFeedback(item.result)),
  );
  const lines = feedbackHistory.map((round, index) => {
    const roundNum = round.generation ?? index + 1;
    if (round.items && round.items.length > 0) {
      const details = round.items
        .map((item) => {
          const selectors =
            item.selectors && item.selectors.length > 0
              ? `（已失败 selector: ${item.selectors.join(" && ")}）`
              : "";
          const noteText = item.note?.trim() ? `，备注：${item.note.trim()}` : "";
          const swipeDetail = formatHistorySwipeDetail(item);
          const selectorPolicy = isTriggerOrMistouchFeedback(item.result)
            ? "（触发/误触类：必须更换已失败的 selector）"
            : isSwipeGestureOrLoopFeedback(item.result)
              ? "（手势/防连滑类：允许保留已验证命中的 matches，重点调 swipeArg / 可见性 / 冷却）"
              : "";
          return `  - ${item.title}: ${item.result}${swipeDetail}${selectors}${noteText}${selectorPolicy}`;
        })
        .join("\n");
      return `第 ${roundNum} 轮历史反馈：\n${details}`;
    }
    return `第 ${roundNum} 轮历史反馈：${round.note}`;
  });
  return [
    anyGestureOrLoop
      ? "历史轮次失败记录（触发/误触类失败须更换 selector；滑动手势或防连滑类失败允许保留已验证命中的 matches，重点调整 swipeArg、[visibleToUser=true]、actionCd/actionDelay）："
      : "历史轮次失败记录（严禁重复以下已被真机测试证实失败的 selector 或方案）：",
    ...lines,
  ].join("\n");
}

export function formatHistorySwipeDetail(item: AiFeedbackHistoryItem): string {
  const parts: string[] = [];
  if (item.action) parts.push(`action=${item.action}`);
  if (item.swipeArg) parts.push(`swipeArg=${JSON.stringify(item.swipeArg)}`);
  if (typeof item.actionCd === "number") parts.push(`actionCd=${item.actionCd}`);
  if (typeof item.actionDelay === "number") parts.push(`actionDelay=${item.actionDelay}`);
  return parts.length > 0 ? `｜${parts.join(" ")}` : "";
}

export function isTriggerOrMistouchFeedback(category: string): boolean {
  return (
    category === "not-triggered" ||
    category === "mistouch" ||
    category === "swipe-mistouch"
  );
}

export function fitAiFeedbackUserText(text: string): string {
  if (text.length <= MAX_AI_FEEDBACK_MESSAGE_CHARS) return text;
  const instructionIndex = text.lastIndexOf("\n重要：");
  if (instructionIndex > 400) {
    const tail = text.slice(instructionIndex);
    const headBudget = MAX_AI_FEEDBACK_MESSAGE_CHARS - tail.length - 100;
    if (headBudget > 400) {
      return [
        text.slice(0, headBudget).trimEnd(),
        "",
        `... 已按 AI 反馈上下文预算省略 ${text.length - headBudget - tail.length} 个字符`,
        tail.trimStart(),
      ].join("\n");
    }
  }
  const keepHead = MAX_AI_FEEDBACK_MESSAGE_CHARS - 100;
  return [
    text.slice(0, keepHead).trimEnd(),
    "",
    `... 已按 AI 反馈上下文预算省略 ${text.length - keepHead} 个字符`,
  ].join("\n");
}

/**
 * 外部 AI 精简反馈文本：粘回同一个对话时用。
 * 不重发原始 prompt 或完整规则 JSON，仅附每版关键选择器摘要与结构化测试诊断。
 */
export function buildExternalFeedbackPrompt(
  feedbacks: AiCandidateFeedback[],
  flowMode: boolean,
  feedbackHistory?: AiFeedbackHistoryRound[],
): string {
  const historyLines = formatFeedbackHistoryForPrompt(feedbackHistory);
  let allowKeepSelector = false;
  const lines = feedbacks.map((feedback) => {
    const description = classifyAuthoringFeedback(feedback);
    const gestureOrLoop = isSwipeGestureOrLoopFeedback(description.category);
    if (gestureOrLoop) allowKeepSelector = true;
    const label = feedback.result === "flow-note" ? "流程备注" : description.label;
    const selectors = feedback.candidate.app.groups.flatMap((group) =>
      group.rules.flatMap((rule) => [
        ...(rule.matches ?? []),
        ...(rule.anyMatches ?? []),
      ]),
    );
    const selectorSummary =
      selectors.length > 0 ? selectors.slice(0, 4).join(" && ") : "-";
    const swipeSummaries = collectCandidateSwipeSummaries(feedback.candidate);
    const structured = {
      result: description.category,
      label: description.label,
      evidence: description.evidence,
      confidence: description.confidence,
      userNote: description.note || null,
      snapshotId: description.snapshotId ?? null,
      appId: description.appId ?? null,
      staticValidation: feedback.staticValidation ?? null,
      reasons: description.reasons,
      knownLimitations: description.knownLimitations,
      repairHint: description.repairHint,
      swipe: swipeSummaries.map((summary) => ({
        action: summary.action,
        swipeArg: summary.swipeArg,
        actionCd: summary.actionCd,
        actionDelay: summary.actionDelay,
      })),
      selectorPolicy: gestureOrLoop
        ? "keep-trigger-selector"
        : isTriggerOrMistouchFeedback(description.category)
          ? "replace-selector"
          : "unspecified",
    };
    return [
      `- ${feedback.candidate.title}：${label}（选择器：${selectorSummary}）`,
      ...(swipeSummaries.length > 0
        ? [
            `滑动手势参数：${swipeSummaries
              .map(
                (summary) =>
                  `action=${summary.action} swipeArg=${JSON.stringify(summary.swipeArg)} actionCd=${summary.actionCd ?? "-"} actionDelay=${summary.actionDelay ?? "-"}`,
              )
              .join("；")}`,
          ]
        : []),
      "testing feedback (structured):",
      JSON.stringify(structured, null, 2),
    ].join("\n");
  });
  return [
    flowMode
      ? "以上流程测试版的测试结果如下（每步是否触发、停在哪、是否误触见备注）："
      : "以上各测试版的测试结果如下：",
    ...lines,
    ...(historyLines ? ["", historyLines] : []),
    "",
    "证据规则：user-observation 只代表用户观察而非已确认根因；静态验证结果单独列出；修正版必须重新验证测试。",
    allowKeepSelector
      ? "请基于本对话上面已经给出的测试版规则修正，只返回修正后的 JSON5 代码块，所有修正版必须放在唯一一个 ```json5 代码块中，作为一个 candidates 数组统一输出。格式：{ candidates: [...] }。该条反馈属于滑动手势或防连滑调参问题，允许保留已验证命中的 matches 触发选择器，请重点调整 swipeArg（起终点/方向/时长）或 [visibleToUser=true]/actionCd/actionDelay；但触发/误触类反馈仍必须更换已失败 selector，不要复述节点树或原始 prompt。"
      : "请基于本对话上面已经给出的测试版规则修正，只返回修正后的 JSON5 代码块，所有修正版必须放在唯一一个 ```json5 代码块中，作为一个 candidates 数组统一输出。格式：{ candidates: [...] }。本轮候选严禁重复前面轮次已被证实失败的 selector，不要复述节点树或原始 prompt。",
  ].join("\n");
}
