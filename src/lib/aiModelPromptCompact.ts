/** Split from aiModelPrompts.ts — behavior preserved; public API is re-exported by ./aiModelPrompts. */
import { MAX_COMPACT_FLOW_STEP_TREE_LINES, MAX_COMPACT_PROMPT_CHARS, MAX_COMPACT_TREE_LINES, MIN_COMPACT_TREE_BUDGET_CHARS } from "./aiModelConfig";
import { compactPromptLines, compressRedundantHeaderSections, extractPickedNodeToken, fitTreeLinesWithinBudget, limitCompactPromptChars, selectTreeWindowLines, splitPromptTreeExcerpt, stripRedundantExternalSections, trimHeaderPreservingCriticalFacts } from "./aiModelPromptTree";

export function compactPromptForAi(prompt: string): string {
  if (isFlowHelpPrompt(prompt)) {
    return compactFlowPromptForAi(prompt);
  }

  const [rawBeforeTree, treeExcerpt, afterTree] = splitPromptTreeExcerpt(prompt);
  // 内置 AI 的 system 消息已包含完整 AI_RULE_OUTPUT_CONTRACT 与 AI_RULE_OUTPUT_EXAMPLE，
  // 去掉 user 消息中的重复契约块与外部专用测试反馈格式，腾出空间给目标节点树。
  const strippedBeforeTree = stripRedundantExternalSections(rawBeforeTree);
  const compactLines = compactPromptLines(strippedBeforeTree);
  if (treeExcerpt.length === 0) {
    if (afterTree.length > 0) {
      compactLines.push("", ...afterTree);
    }
    return limitCompactPromptChars(compactLines.join("\n").trim());
  }

  const pickedNodeToken = extractPickedNodeToken(rawBeforeTree);
  const keptTreeLines = selectTreeWindowLines(
    treeExcerpt,
    MAX_COMPACT_TREE_LINES,
    pickedNodeToken,
  );
  const omittedByLineLimit = treeExcerpt.length - keptTreeLines.length;
  let headerText = compactLines.join("\n").trim();
  const tailText = afterTree.length > 0 ? `\n\n${afterTree.join("\n")}` : "";
  const treeHeader = `\n\n节点树摘要（目标相关节选，最多 ${MAX_COMPACT_TREE_LINES} 行，用于判断父子层、遮罩层和真实按钮层）：\n`;

  const omittedNoteReserve = 48;
  const desiredTreeChars = Math.min(
    MIN_COMPACT_TREE_BUDGET_CHARS,
    keptTreeLines.reduce((sum, line) => sum + line.length + 1, 0),
  );
  let availableForTree =
    MAX_COMPACT_PROMPT_CHARS - headerText.length - treeHeader.length - tailText.length - omittedNoteReserve;

  if (availableForTree < desiredTreeChars) {
    headerText = compressRedundantHeaderSections(
      headerText,
      desiredTreeChars - availableForTree,
    );
    availableForTree =
      MAX_COMPACT_PROMPT_CHARS - headerText.length - treeHeader.length - tailText.length - omittedNoteReserve;
  }

  if (availableForTree < Math.min(1200, desiredTreeChars)) {
    const minTreeNeed = Math.min(1800, desiredTreeChars);
    const maxHeaderChars = Math.max(
      400,
      MAX_COMPACT_PROMPT_CHARS - treeHeader.length - tailText.length - minTreeNeed - omittedNoteReserve,
    );
    headerText = trimHeaderPreservingCriticalFacts(headerText, maxHeaderChars);
    availableForTree =
      MAX_COMPACT_PROMPT_CHARS - headerText.length - treeHeader.length - tailText.length - omittedNoteReserve;
  }

  const fittedTreeLines = fitTreeLinesWithinBudget(
    keptTreeLines,
    Math.max(0, availableForTree),
    pickedNodeToken,
  );

  const totalOmitted = omittedByLineLimit + (keptTreeLines.length - fittedTreeLines.length);
  const omittedNote =
    totalOmitted > 0 ? `\n... 已省略 ${totalOmitted} 行节点树摘要` : "";

  const assembled = `${headerText}${treeHeader}${fittedTreeLines.join("\n")}${omittedNote}${tailText}`.trim();
  return limitCompactPromptChars(assembled);
}

export function isFlowHelpPrompt(prompt: string): boolean {
  return (
    prompt.includes("- 当前步骤节点树摘要：") ||
    /\n步骤\s+\d+：/.test(prompt)
  );
}

export function compactFlowPromptForAi(prompt: string): string {
  const cleaned = stripRedundantExternalSections(prompt);
  const segments = cleaned.split(/(?=\n步骤\s+\d+：)/);
  if (segments.length <= 1) {
    return limitCompactPromptChars(compactPromptLines(cleaned).join("\n").trim());
  }

  let preamble = compactPromptLines(segments[0] ?? "").join("\n").trim();
  const parsedSteps = segments.slice(1).map((segment) => {
    const marker = "\n- 当前步骤节点树摘要：";
    const markerIdx = segment.indexOf(marker);
    if (markerIdx < 0) {
      return {
        header: compactPromptLines(segment).join("\n").trim(),
        treeLines: [] as string[],
        pickedToken: extractPickedNodeToken(segment),
      };
    }
    const header = compactPromptLines(segment.slice(0, markerIdx)).join("\n").trim();
    const rawTree = segment.slice(markerIdx + marker.length);
    const treeLines = rawTree
      .split(/\r?\n/)
      .map((line) => line.trimEnd())
      .filter((line) => line.trim().length > 0);
    return {
      header,
      treeLines,
      pickedToken: extractPickedNodeToken(header),
    };
  });

  const stepsWithTreesCount = parsedSteps.filter((s) => s.treeLines.length > 0).length;
  const separatorOverhead = (parsedSteps.length + (preamble ? 1 : 0)) * 2;
  const treeWrapperOverhead = stepsWithTreesCount * 64;
  const fixedOverhead = separatorOverhead + treeWrapperOverhead + 32;

  const computeAvailableForTrees = () => {
    const headersLen = parsedSteps.reduce((sum, s) => sum + s.header.length, 0);
    return MAX_COMPACT_PROMPT_CHARS - preamble.length - headersLen - fixedOverhead;
  };

  const comfortablePerStepTree = 360;
  const minimumPerStepTree = 200;

  if (
    stepsWithTreesCount > 0 &&
    computeAvailableForTrees() < stepsWithTreesCount * comfortablePerStepTree
  ) {
    preamble = compactFlowPreamble(preamble);
  }

  if (
    stepsWithTreesCount > 0 &&
    computeAvailableForTrees() < stepsWithTreesCount * comfortablePerStepTree
  ) {
    for (const step of parsedSteps) {
      step.header = compactFlowStepHeader(step.header, false);
    }
  }

  if (
    stepsWithTreesCount > 0 &&
    computeAvailableForTrees() < stepsWithTreesCount * minimumPerStepTree
  ) {
    for (const step of parsedSteps) {
      step.header = compactFlowStepHeader(step.header, true);
    }
  }

  const minTotalTreeReserve = stepsWithTreesCount * 150;
  const maxHeaderAndPreambleBudget =
    MAX_COMPACT_PROMPT_CHARS - fixedOverhead - minTotalTreeReserve;
  const currentTextLen =
    preamble.length + parsedSteps.reduce((sum, s) => sum + s.header.length, 0);
  if (maxHeaderAndPreambleBudget > 0 && currentTextLen > maxHeaderAndPreambleBudget) {
    const maxPreamble = Math.min(
      preamble.length,
      Math.max(120, Math.floor(maxHeaderAndPreambleBudget * 0.12)),
    );
    if (preamble.length > maxPreamble) {
      preamble = `${preamble.slice(0, Math.max(60, maxPreamble - 12)).trimEnd()}\n...`;
    }
    const remainingForHeaders = Math.max(
      parsedSteps.length * 80,
      maxHeaderAndPreambleBudget - preamble.length,
    );
    const totalStepHeaderChars = parsedSteps.reduce((sum, s) => sum + s.header.length, 0);
    if (totalStepHeaderChars > remainingForHeaders) {
      const perStepCap = Math.max(
        80,
        Math.floor(remainingForHeaders / Math.max(1, parsedSteps.length)),
      );
      for (const step of parsedSteps) {
        if (step.header.length > perStepCap) {
          step.header = capFlowStepHeaderPreservingTarget(step.header, perStepCap);
        }
      }
    }
  }

  const availableForTrees = Math.max(0, computeAvailableForTrees());
  const windowedSteps = parsedSteps.map((step) =>
    step.treeLines.length > 0
      ? selectTreeWindowLines(
          step.treeLines,
          MAX_COMPACT_FLOW_STEP_TREE_LINES,
          step.pickedToken,
        )
      : [],
  );

  const perStepBudgets = allocateProportionalBudgets(
    windowedSteps.map((lines) => (lines.length > 0 ? lines.join("\n").length : 0)),
    availableForTrees,
  );

  const compactedSteps = parsedSteps.map((step, index) => {
    const windowed = windowedSteps[index] ?? [];
    const budget = perStepBudgets[index] ?? 0;
    if (step.treeLines.length === 0) return step.header;
    if (budget <= 0) {
      return [
        step.header,
        `  ... 已按预算省略本步 ${step.treeLines.length} 行节点树摘要`,
      ].join("\n");
    }
    const fitted = fitTreeLinesWithinBudget(windowed, budget, step.pickedToken);
    const omitted = step.treeLines.length - fitted.length;
    const lines = [
      step.header,
      "- 当前步骤节点树摘要：",
      ...fitted,
      ...(omitted > 0 ? [`  ... 已省略 ${omitted} 行本步节点树摘要`] : []),
    ];
    return lines.join("\n");
  });

  const assembled = [preamble, ...compactedSteps].filter(Boolean).join("\n\n").trim();
  return limitCompactPromptChars(assembled);
}

export function compactFlowPreamble(preamble: string): string {
  const flowInfoIdx = preamble.indexOf("流程信息：");
  if (flowInfoIdx > 0) {
    const firstLine = preamble.split("\n")[0]?.trim() ?? "";
    const flowInfo = preamble.slice(flowInfoIdx).trim();
    return [firstLine, "（规则与格式细则见 system 指令）", "", flowInfo]
      .filter((line, i) => i === 2 || Boolean(line))
      .join("\n");
  }
  return preamble;
}

export function compactFlowStepHeader(header: string, aggressive: boolean): string {
  const lines = header.split("\n");
  const out: string[] = [];
  let skipIndentedSection = false;

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i]!;
    if (i === 0) {
      out.push(line);
      continue;
    }
    if (skipIndentedSection) {
      if (/^\s{2,}/.test(line)) {
        continue;
      }
      skipIndentedSection = false;
    }
    if (/^- 场景参数：/.test(line)) {
      skipIndentedSection = true;
      continue;
    }
    if (/^- (?:sourceName|appName):/.test(line)) {
      continue;
    }
    if (/^- (?:note|delayNote):/.test(line) && line.length > 140) {
      out.push(`${line.slice(0, 137)}...`);
      continue;
    }
    if (aggressive && /^- 本步真实 (?:vid|id) 白名单:/.test(line) && line.length > 160) {
      out.push(`${line.slice(0, 157)}...`);
      continue;
    }
    out.push(line);
  }
  return out.join("\n").trim();
}

export function capFlowStepHeaderPreservingTarget(header: string, maxChars: number): string {
  if (header.length <= maxChars) return header;
  const lines = header.split("\n");
  const titleLine = lines[0] ?? "";
  const targetIdx = lines.findIndex((line) => /用户点击的?目标节点/.test(line));
  const criticalLines: string[] = [titleLine];
  if (targetIdx > 0) {
    criticalLines.push(lines[targetIdx]!);
    if (lines[targetIdx + 1] !== undefined) {
      criticalLines.push(lines[targetIdx + 1]!);
    }
  }
  const criticalText = criticalLines.join("\n");
  if (criticalText.length <= maxChars) {
    return criticalText;
  }
  return `${criticalText.slice(0, Math.max(40, maxChars - 3)).trimEnd()}...`;
}

export function allocateProportionalBudgets(needs: number[], totalBudget: number): number[] {
  const budgets = needs.map(() => 0);
  let remaining = Math.max(0, totalBudget);
  const active = new Set<number>();
  needs.forEach((need, index) => {
    if (need > 0) active.add(index);
  });
  while (active.size > 0 && remaining > 0) {
    const share = Math.floor(remaining / active.size);
    if (share <= 0) {
      for (const index of active) {
        if (remaining <= 0) break;
        if (budgets[index]! < needs[index]!) {
          budgets[index]! += 1;
          remaining -= 1;
        }
      }
      break;
    }
    let satisfiedAny = false;
    for (const index of [...active]) {
      const deficit = needs[index]! - budgets[index]!;
      if (deficit <= share) {
        budgets[index]! += deficit;
        remaining -= deficit;
        active.delete(index);
        satisfiedAny = true;
      }
    }
    if (!satisfiedAny) {
      for (const index of active) {
        budgets[index]! += share;
        remaining -= share;
      }
      break;
    }
  }
  return budgets;
}
