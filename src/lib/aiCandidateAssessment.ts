/** Split from aiCandidateVerification.ts — behavior preserved; public API is re-exported by ./aiCandidateVerification. */
import type { AiRuleCandidate } from "../types/aiRuleCandidate";
import type { NormalizedSnapshotNode, ParsedGkdSnapshot } from "../types/gkdSnapshot";
import type { GkdSwipeArg } from "../types/ruleDraft";
import { isDynamicActivityId } from "./countdownText";
import { canSelectorFastQuery } from "./selectorAdapter";
import { evaluateSwipeGuardrails } from "./swipeGuardrails";
import { AiAutoRepairAssessment, AiCandidateVerification, AiCandidateVerificationOptions, CENTER_CLICK_ACTIONS, CandidateRuleEntry, NON_CLICK_ACTIONS, RerankedAiCandidatesResult } from "./aiCandidateVerificationTypes";
import { collectContextualAnchorLiterals, hasDynamicCountdownLiteral, hasHardcodedPositionAttrs, hasNonGenericContextualAnchor, hasOnlyGenericSystemId, isDangerousCtaNode, isNodeInsideWebView, isOverlayOrHotAreaNode, shortName } from "./aiCandidateHeuristics";
import { candidateHasSwipeRule, getEffectiveAction, getEffectivePosition, getEffectiveSwipeArg, isEffectiveSwipeRule, resolveEffectiveDelay, uniqueStrings } from "./aiCandidateVerificationEvaluation";

export function collectCandidateRuleEntries(
  snapshot: ParsedGkdSnapshot,
  candidate: AiRuleCandidate,
  verification?: AiCandidateVerification,
): CandidateRuleEntry[] {
  const entries: CandidateRuleEntry[] = [];
  for (const [groupIndex, group] of candidate.app.groups.entries()) {
    for (const [ruleIndex, rule] of group.rules.entries()) {
      const ruleVerification = verification?.rules.find(
        (r) => r.groupIndex === groupIndex && r.ruleIndex === ruleIndex,
      );
      const matches = rule.matches ?? [];
      const anyMatches = rule.anyMatches ?? [];
      const allMatches = [...matches, ...anyMatches];
      const hitNodes = (ruleVerification?.hitNodes ?? [])
        .map((n) => snapshot.nodeById.get(n.id))
        .filter((node): node is NormalizedSnapshotNode => Boolean(node));
      const primaryHitNode = hitNodes[0] ?? null;

      entries.push({
        group,
        groupIndex,
        rule,
        ruleIndex,
        ruleVerification,
        matches,
        anyMatches,
        allMatches,
        hitNodes,
        primaryHitNode,
      });
    }
  }
  return entries;
}

export function hasIncompatibleFastQuery(
  snapshot: ParsedGkdSnapshot,
  entry: CandidateRuleEntry,
): boolean {
  const effectiveFastQuery = entry.rule.fastQuery ?? entry.group.fastQuery;
  if (effectiveFastQuery !== true) return false;
  const allSelectors = [
    ...entry.allMatches,
    ...(entry.rule.excludeMatches ?? []),
    ...(entry.rule.excludeAllMatches ?? []),
  ];
  if (allSelectors.some((sel) => !canSelectorFastQuery(sel))) return true;
  return entry.hitNodes.some((node) => isNodeInsideWebView(snapshot, node));
}

/**
 * 评估经过静态校验与重排后的 AI 候选是否仍存在硬伤，需要静默自动返修。
 */
export function assessAiAutoRepairNeed(
  snapshot: ParsedGkdSnapshot,
  reranked: RerankedAiCandidatesResult,
  pickedNode: NormalizedSnapshotNode | null,
  options?: AiCandidateVerificationOptions,
): AiAutoRepairAssessment {
  const reasons: string[] = [];
  const topCandidate = reranked.rankedCandidates[0];
  const topVerification = reranked.verifications[0];

  if (!topCandidate || !topVerification) {
    reasons.push("未返回有效候选或未能完成本地快照静态验证");
    return { needsRepair: true, reasons };
  }

  if (!reranked.bestPassed) {
    if (topVerification.failureCodes.includes("zero_hit")) {
      reasons.push("候选在当前快照中 0 命中");
    } else if (topVerification.failureCodes.includes("wrong_target")) {
      reasons.push("候选未命中用户选中的目标节点（错靶）");
    } else if (topVerification.failureCodes.includes("invalid_selector")) {
      reasons.push("候选选择器语法无法解析");
    } else if (topVerification.failureCodes.includes("multi_hit")) {
      reasons.push("候选命中多个非视觉摞节点，存在高误触风险");
    } else if (topVerification.failureCodes.includes("unsatisfied_condition")) {
      reasons.push("候选被禁用（enable=false）或条件不满足（excludeMatches / anyMatches 未命中）");
    } else {
      reasons.push("首选候选未达到静态稳定性通过线（可能缺少锚点或含硬编码风险）");
    }
  }

  const entries = collectCandidateRuleEntries(snapshot, topCandidate, topVerification);
  const contextLiterals = collectContextualAnchorLiterals(snapshot);
  const targetLacksSelfKey =
    !pickedNode || (!pickedNode.attr.id && !pickedNode.attr.vid);

  let flaggedCoords = false;
  let flaggedUnclickable = false;
  let flaggedOverlay = false;
  let flaggedDangerousCta = false;
  let flaggedCountdown = false;
  let flaggedDynamicActivity = false;
  let flaggedFastQuery = false;
  let flaggedMissingAnchor = false;
  let flaggedSwipeNoArg = false;
  let flaggedSwipePosition = false;
  let flaggedSwipeHard = false;

  for (const entry of entries) {
    const action = getEffectiveAction(entry.group, entry.rule);
    const isNonClickAction = Boolean(action && NON_CLICK_ACTIONS.has(action));
    const isCenterClick = Boolean(action && CENTER_CLICK_ACTIONS.has(action));

    if (isEffectiveSwipeRule(entry.group, entry.rule)) {
      const effectiveSwipeArg = getEffectiveSwipeArg(entry.group, entry.rule);
      const effectivePosition = getEffectivePosition(entry.group, entry.rule);
      if (!flaggedSwipeNoArg && action === "swipe" && !effectiveSwipeArg) {
        flaggedSwipeNoArg = true;
        reasons.push(
          "滑动规则 action: swipe 缺少 swipeArg，必须补全 start/end（无 null 键）与正整数 duration",
        );
      }
      if (!flaggedSwipePosition && effectivePosition !== undefined && effectivePosition !== null) {
        flaggedSwipePosition = true;
        reasons.push("滑动规则混带 position 坐标，必须移除 position（滑动与坐标点击互斥）");
      }
      if (!flaggedSwipeHard && effectiveSwipeArg) {
        const report = evaluateSwipeGuardrails({
          swipeArg: effectiveSwipeArg,
          snapshot,
          triggerNode: entry.primaryHitNode,
          rule: entry.rule,
          group: entry.group,
        });
        if (report.hardErrors.length > 0) {
          flaggedSwipeHard = true;
          reasons.push(`滑动轨迹静态校验失败：${report.hardErrors.join("；")}`);
        }
      }
    }

    if (!flaggedCoords && hasHardcodedPositionAttrs(entry.allMatches)) {
      flaggedCoords = true;
      reasons.push("规则硬编码了 left/top/right/bottom 屏幕像素坐标，换分辨率或弹窗位移易失效");
    }

    if (
      !flaggedUnclickable &&
      !isNonClickAction &&
      !isCenterClick &&
      entry.primaryHitNode &&
      !entry.primaryHitNode.attr.clickable
    ) {
      flaggedUnclickable = true;
      reasons.push("实际点击目标 clickable=false 但未设置 action: \"clickCenter\"");
    }

    if (
      !flaggedOverlay &&
      !isNonClickAction &&
      entry.hitNodes.some((node) => isOverlayOrHotAreaNode(snapshot, node))
    ) {
      flaggedOverlay = true;
      reasons.push("命中目标面积过大（>35%）或包含广告遮罩/热区关键词（shade/mask/hotArea/click_area 等），极易误触广告跳转");
    }

    if (
      !flaggedDangerousCta &&
      !isNonClickAction &&
      entry.hitNodes.some((node) => isDangerousCtaNode(node))
    ) {
      flaggedDangerousCta = true;
      reasons.push("命中目标包含下载/安装/打开/查看详情/跳转/购买等正向危险 CTA 文案，禁止作为点击目标");
    }

    if (!flaggedCountdown && hasDynamicCountdownLiteral(entry.allMatches)) {
      flaggedCountdown = true;
      reasons.push("选择器写死了动态倒计时数字，应改用前缀/后缀匹配（text^=/text$=）或稳定容器属性");
    }

    const scopes = [entry.group.activityIds, entry.rule.activityIds]
      .flat()
      .filter((item): item is string => typeof item === "string" && item.length > 0);
    if (!flaggedDynamicActivity && scopes.some((act) => isDynamicActivityId(act))) {
      flaggedDynamicActivity = true;
      reasons.push("规则写死了带动态数字/匿名后缀的 activityIds，下次启动极易失效");
    }

    if (!flaggedFastQuery && hasIncompatibleFastQuery(snapshot, entry)) {
      flaggedFastQuery = true;
      reasons.push("规则开启了 fastQuery: true 但选择器不满足官方 fastQuery 条件或位于 WebView 内");
    }

    if (
      !flaggedMissingAnchor &&
      targetLacksSelfKey &&
      contextLiterals.length > 0 &&
      entry.allMatches.length > 0 &&
      (!hasNonGenericContextualAnchor(entry.matches, entry.anyMatches) ||
        hasOnlyGenericSystemId(entry.allMatches))
    ) {
      flaggedMissingAnchor = true;
      reasons.push(
        `缺少非泛用业务文案上下文锚点（例如 ${contextLiterals.slice(0, 3).map((t) => JSON.stringify(t)).join(" / ")}），裸写泛用词或系统容器极易误触`,
      );
    }
  }

  const passingCandidates = reranked.rankedCandidates.filter(
    (_, index) => reranked.verifications[index]?.status === "pass",
  );
  if (
    !options?.allowActionDelay &&
    passingCandidates.length > 0 &&
    passingCandidates.every((cand) =>
      cand.app.groups.some((g) =>
        g.rules.some((r) => resolveEffectiveDelay(g, r) >= 1000),
      ),
    )
  ) {
    reasons.push(
      "所有通过验靶的候选均设置了 >=1000ms 的 actionDelay，3 秒开屏/弹窗会直接超时错过；首选测试版 A/B 必须去掉 actionDelay 实现立即点击",
    );
  }

  return {
    needsRepair: reasons.length > 0,
    reasons: uniqueStrings(reasons),
  };
}

/**
 * 生成全静态失败时的打回重修提示词（既供外部 AI 一键贴回，也供内置 AI 自动返修使用）
 */
export function buildAiStaticFailurePrompt(
  input: {
    snapshot: ParsedGkdSnapshot;
    candidates: AiRuleCandidate[];
    verifications: AiCandidateVerification[];
    pickedNode: NormalizedSnapshotNode | null;
    qualityReasons?: string[];
    machineHint?: {
      matches: string[];
      action?: string;
      swipeArg?: GkdSwipeArg;
    } | null;
    audience?: "external" | "builtin";
    options?: AiCandidateVerificationOptions;
  },
  options?: AiCandidateVerificationOptions,
): string {
  const {
    snapshot,
    candidates,
    verifications,
    pickedNode,
    qualityReasons = [],
    machineHint = null,
    audience = "external",
  } = input;
  const allowActionDelay = Boolean(
    options?.allowActionDelay ?? input.options?.allowActionDelay,
  );
  const involvesSwipe = candidates.some((candidate) => candidateHasSwipeRule(candidate));
  const lines: string[] = [
    "你上一轮生成的 GKD 规则测试版未能通过本地静态快照验证或稳定性体检，具体失败诊断如下：",
    "",
  ];

  if (qualityReasons.length > 0) {
    lines.push("【首选候选稳定性诊断】");
    for (const reason of qualityReasons) {
      lines.push(`- ${reason}`);
    }
    lines.push("");
  }

  candidates.forEach((c) => {
    const v = verifications.find((item) => item.candidateId === c.id);
    const entries = collectCandidateRuleEntries(snapshot, c, v);
    lines.push(`【${c.title} (${c.id})】`);

    if (entries.length === 0) {
      lines.push("- 诊断: 候选不包含任何规则。");
      lines.push("");
      return;
    }

    for (const entry of entries) {
      const rulePrefix =
        entries.length > 1
          ? `[组${entry.groupIndex + 1}/规则${entry.ruleIndex + 1}] `
          : "";
      const selectorParts: string[] = [];
      if (entry.matches.length > 0) {
        selectorParts.push(`matches: ${entry.matches.join(" && ")}`);
      }
      if (entry.anyMatches.length > 0) {
        selectorParts.push(`anyMatches: ${entry.anyMatches.join(" || ")}`);
      }
      lines.push(`- ${rulePrefix}生成的选择器: ${selectorParts.join(" | ") || "-"}`);

      const rv = entry.ruleVerification;
      const codes = rv?.failureCodes ?? v?.failureCodes ?? [];
      const hasChainedSpaceText = entry.allMatches.some((expr) =>
        /\[(?:text|desc)[^\]]*\][^\n]*\s+\[(?:text|desc)/.test(expr),
      );

      if (codes.includes("zero_hit")) {
        lines.push(
          `- ${rulePrefix}诊断: 快照中未找到任何匹配节点（0 命中）！请检查是否编造了不存在的 vid 或属性名。`,
        );
        if (hasChainedSpaceText) {
          lines.push(
            `- ${rulePrefix}语法纠偏: 你用连续空格串联了两个 [text=...]/[desc=...]（在 GKD 里空格表示祖先后代关系，平行同框节点必 0 命中！）。请拆成 matches 多段数组，如 ["[text=\\"文案A\\"]", "@ImageView[width<120 && height<120]"]，或使用 <<n / +。`,
          );
        }
      } else if (codes.includes("wrong_target")) {
        lines.push(
          `- ${rulePrefix}诊断: 匹配到了错误节点（${rv?.diagnostics.join("；") || "错靶"}），未命中用户选中的目标区域。`,
        );
      } else if (codes.includes("invalid_selector")) {
        lines.push(
          `- ${rulePrefix}诊断: 选择器语法无效，无法解析（${rv?.diagnostics.join("；") || "语法错误"}）。`,
        );
      } else if (codes.includes("app_mismatch")) {
        lines.push(
          `- ${rulePrefix}诊断: 规则 appId (${c.app.id}) 与快照 appId (${snapshot.appId}) 不匹配。`,
        );
      } else if (codes.includes("multi_hit")) {
        lines.push(
          `- ${rulePrefix}诊断: 命中了多个非目标节点（${rv?.diagnostics.join("；") || "多命中"}），必须补充上下文或祖先/兄弟锚点收窄到唯一目标。`,
        );
      } else if (codes.includes("unsatisfied_condition")) {
        lines.push(
          `- ${rulePrefix}诊断: ${rv?.diagnostics.join("；") || "规则被禁用（enable=false）或被 excludeMatches / anyMatches 条件拦下。"}`,
        );
      } else if (rv) {
        lines.push(
          `- ${rulePrefix}诊断: ${rv.diagnostics.join("；") || "静态验证通过，但需按上方稳定性诊断加固"}`,
        );
      }

      if (hasHardcodedPositionAttrs(entry.allMatches)) {
        lines.push(
          `- ${rulePrefix}坐标禁忌: 严禁使用 left=/top=/right=/bottom= 像素坐标！请删除坐标属性，改为使用弹窗内真实业务文案作前置 matches 锚点。`,
        );
      }
      if (hasDynamicCountdownLiteral(entry.allMatches)) {
        lines.push(
          `- ${rulePrefix}倒计时禁忌: 请勿写死倒计时数字，改用 text^=/text$= 或稳定容器 vid/id。`,
        );
      }
      if (hasIncompatibleFastQuery(snapshot, entry)) {
        lines.push(
          `- ${rulePrefix}fastQuery 纠偏: 当前选择器或 WebView 环境不支持 fastQuery: true，请设为 false 或省略。`,
        );
      }
      const effectiveDelay = resolveEffectiveDelay(entry.group, entry.rule);
      if (!allowActionDelay && effectiveDelay >= 1000) {
        lines.push(
          `- ${rulePrefix}延迟纠偏: 设置了 ${effectiveDelay}ms 延迟（actionDelay/delay），首选测试版 A/B 必须去掉延迟立即点击。`,
        );
      }
      const scopes = [entry.group.activityIds, entry.rule.activityIds]
        .flat()
        .filter((item): item is string => typeof item === "string" && item.length > 0);
      if (scopes.some((act) => isDynamicActivityId(act))) {
        lines.push(
          `- ${rulePrefix}动态 Activity 禁忌: activityIds 含动态数字/匿名后缀（${scopes.join(", ")}），请删去动态 activityIds。`,
        );
      }
      const isNonClickAction = Boolean(
        getEffectiveAction(entry.group, entry.rule) &&
          NON_CLICK_ACTIONS.has(getEffectiveAction(entry.group, entry.rule) as string),
      );
      if (
        !isNonClickAction &&
        entry.hitNodes.some((node) => isDangerousCtaNode(node))
      ) {
        lines.push(
          `- ${rulePrefix}危险 CTA 禁忌: 命中节点包含下载/安装/打开/查看详情/跳转/购买等正向 CTA，严禁点击！`,
        );
      }
      if (
        !isNonClickAction &&
        entry.hitNodes.some((node) => isOverlayOrHotAreaNode(snapshot, node))
      ) {
        lines.push(
          `- ${rulePrefix}遮罩/热区禁忌: 命中节点面积占比 >35% 或含 shade/mask/hotArea/click_area 等热区词，严禁点击外层遮罩/热区！`,
        );
      }
      if (isEffectiveSwipeRule(entry.group, entry.rule)) {
        const effSwipeArg = getEffectiveSwipeArg(entry.group, entry.rule);
        const effPosition = getEffectivePosition(entry.group, entry.rule);
        const effAction = getEffectiveAction(entry.group, entry.rule);
        const swipeReasons: string[] = [];
        if (effAction === "swipe" && !effSwipeArg) {
          swipeReasons.push("缺少 swipeArg（必须补 start/end 与正整数 duration）");
        }
        if (effPosition !== undefined && effPosition !== null) {
          swipeReasons.push("混带 position（滑动规则禁止 position）");
        }
        if (effSwipeArg) {
          const report = evaluateSwipeGuardrails({
            swipeArg: effSwipeArg,
            snapshot,
            triggerNode: entry.primaryHitNode,
            rule: entry.rule,
            group: entry.group,
          });
          swipeReasons.push(...report.hardErrors);
        }
        lines.push(
          `- ${rulePrefix}滑动修复指导（GKD v1.13+）: ${swipeReasons.join("；") || "按参考 swipeArg 修正起终点/方向/时长，触发节点无需 clickable，不要改成 clickCenter 或强行 @ 抬升。"}`,
        );
        if (effSwipeArg) {
          lines.push(`- ${rulePrefix}参考当前 swipeArg: ${JSON.stringify(effSwipeArg)}`);
        }
      }
    }
    lines.push("");
  });

  const contextAnchors = collectContextualAnchorLiterals(snapshot);
  if (pickedNode) {
    lines.push(
      "目标区域真实参考事实：",
      `- 目标节点: #${pickedNode.id} ${shortName(pickedNode.attr.name)} (clickable=${pickedNode.attr.clickable})`,
      pickedNode.attr.text ? `- 真实文本: [text=${JSON.stringify(pickedNode.attr.text)}]` : "",
      pickedNode.attr.desc ? `- 真实描述: [desc=${JSON.stringify(pickedNode.attr.desc)}]` : "",
      pickedNode.attr.vid ? `- 真实 vid: [vid="${pickedNode.attr.vid}"]` : "- vid: 无",
      pickedNode.attr.id ? `- 真实 id: [id="${pickedNode.attr.id}"]` : "- id: 无",
      contextAnchors.length > 0
        ? `- 同屏可用于防误触的业务文案锚点: ${contextAnchors.map((t) => JSON.stringify(t)).join("、")}`
        : "",
      "",
    );
  }

  if (machineHint && machineHint.matches.length > 0) {
    lines.push(
      "可运行的本地结构化参考基线（已通过本快照命中校验，可在此基础上补充多分支或兄弟防误触，不要退化为坐标定位）：",
      `- matches: ${JSON.stringify(machineHint.matches)}${machineHint.action ? ` | action: ${machineHint.action}` : ""}${machineHint.swipeArg ? ` | swipeArg: ${JSON.stringify(machineHint.swipeArg)}` : ""}`,
      "",
    );
  }

  const swipeRepairInstruction =
    "2. 滑动规则必须显式 action: \"swipe\" 且不混带 position，提供 swipeArg.start/end（横纵轴各至少一项、无 null 键）与正整数 duration；坐标只能用 left/top/right/bottom/width/height/screenWidth/screenHeight/random 的四则表达式，禁止 ^、函数、隐式乘法与写死像素常量，并带 [visibleToUser=true] 防狂滑。";
  const clickRepairInstruction =
    "2. 若目标文本节点的 clickable=false，必须在可点击父容器前加 @，例如 @[clickable=true] > [text=\"...\"]；若无安全 clickable=true 祖先则必须设置 action: \"clickCenter\"。";
  lines.push(
    "请根据上述具体诊断重新生成 2-3 个符合 JSON5 规范的候选规则：",
    "1. 严格使用快照中真实存在的属性，严禁编造 vid；树中只有 id= 的必须写 [id=\"...\"]。",
    involvesSwipe ? swipeRepairInstruction : clickRepairInstruction,
    "3. 禁止使用 left=/top=/right=/bottom= 坐标、动态倒计时数字、动态 activityIds 或点击正向 CTA；多文案锚点请写成 matches 多段数组（前段写上下文锚点、最后一段写点击目标），不要用连续空格串联。",
    audience === "builtin"
      ? "4. 只返回一个单一 JSON5 对象：{ candidates: [...] }，不要输出 Markdown 解释或测试反馈格式。"
      : "4. 所有测试版必须放在唯一一个 ```json5 代码块中，块内格式为 { candidates: [...] }。",
  );

  return lines.filter(Boolean).join("\n");
}
