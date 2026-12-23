/** Split from helpPrompt.ts — behavior preserved; public API is re-exported by ./helpPrompt. */
import type { NormalizedSnapshotNode } from "../types/gkdSnapshot";
import type { RuleSettings } from "../types/ruleDraft";
import { AI_RULE_OUTPUT_CONTRACT, AI_RULE_OUTPUT_EXAMPLE, AI_SWIPE_RULE_CONTRACT, AI_SWIPE_RULE_EXAMPLE } from "./aiRuleContract";
import { isDynamicActivityId } from "./countdownText";
import { formatFewShotExamples, retrieveOnDeviceFewShot } from "./fewShotRetrieval";
import { detectSwipeAnchor } from "./swipeExpression";
import { formatSwipeSummary, resolveSwipeDraftToArg } from "./swipeGuardrails";
import { PromptInput } from "./helpPromptTypes";
import { GKD_RULE_CONTRAST_EXAMPLES, GKD_RULE_DIAGNOSIS_STEPS, GKD_RULE_HARD_RULES, GKD_RULE_SELF_CHECK, SWIPE_FEW_SHOT_LINES, SWIPE_RULE_HARD_RULES, SWIPE_RULE_SELF_CHECK } from "./helpPromptContent";
import { collectNonGenericAnchorNodes, detectSameScreenConflictsAndMasks, formatNodeDetail, formatNodeLine, formatTreeExcerpt, shortName } from "./helpPromptTree";
import { analyzeClickableTarget, formatClickTargetHint } from "./helpPromptClickTarget";

/** 单步求助 prompt 入口：快照+选点+候选+设置 → 格式化文字。包装了场景、节点树、现有候选和兜底策略。 */
export function buildHelpPrompt(input: PromptInput): string {
  const {
    snapshot,
    pickResult,
    ruleSettings,
    audience = "external",
    includeNodeTree = true,
    includeFullTree = false,
    scenario,
    fewShotExamples,
    extraFeatureNodes,
  } = input;

  if (!snapshot) {
    return "请先导入或连接设备加载一个 GKD 快照。";
  }

  const isBuiltin = audience === "builtin";
  const isSwipeMode = ruleSettings.action === "swipe";

  const outputFormatLines = [
    "输出格式（严格按此格式输出，否则提取失败）：",
    "1. 所有测试版必须放在唯一一个 ```json5 代码块中，块内是一个 JSON 对象：{ candidates: [{ id, title, summary, risk, app }] }。candidates 数量 2-4 个。",
    "2. 每个候选的 id 使用 candidate-a/candidate-b 稳定短 id；title 使用“测试版 A / 测试版 B / 测试版 C”这种唯一短名称。",
    "3. app 必须是完整的 GKD 规则对象 { id, name, groups }，groups[].rules[].matches 是字符串数组。",
    "4. summary 用 1 句话（≤60 字）说明验证思路和可能失败点；risk 用 1 句话（≤60 字）说明误触风险。",
    isSwipeMode
      ? "5. 测试版默认 3 个：A=保守方案（高置信稳定触发节点 selector + 标准 swipeArg 轨迹与合理防连滑参数），B=同框节点/父节点触发层验证或切换更稳的坐标基准/轨迹起终点，C=调整 actionDelay/actionCd/actionMaximum 等防连滑与触发时机参数；不要把滑动退化为 clickCenter，也不要为了凑数输出 4 个。"
      : "5. 测试版默认 3 个：A=保守方案(高置信稳定 selector，不设 actionDelay 立即点击)，B=同框节点/父节点/真实按钮层验证（同样不设 actionDelay），C=调整 actionDelay/actionCd/actionMaximum 等执行参数（若当前已有明确跳过文案/容器，不要全套都加 actionDelay）；只有材料明确显示需要广告容器兜底时才加 D，不要为了凑数输出 4 个。",
    "6. 如果内容接近长度限制，优先保证 JSON 完整闭合；不要重复节点树或规则解释。",
    ...(isBuiltin
      ? []
      : [
          "7. 代码块之后附上“测试反馈格式”，要求用户反馈测试版编号、是否触发、是否关闭、是否误触、失败页面等信息。",
        ]),
    `${isBuiltin ? "7" : "8"}. 不要输出节点树复述、不要输出无关长解释。不要加多个代码块——只允许一个 \`\`\`json5 块。`,
  ];

  const importantPrincipleLines = isSwipeMode
    ? [
        "重要原则：",
        "- 本次生成滑动规则：触发节点只用于识别何时触发，不需要 clickable=true；请按 GKD v1.13+ 契约输出 action: \"swipe\" 与 swipeArg，不要把滑动改写成 clickCenter，也不要为了可点击强行用 @ 抬升外层容器。",
        "- 优先沿用用户已设定的滑动方向与坐标基准；若结合截图发现起点落入边缘手势区，或有更稳的起终点/防连滑参数，可在候选中一并优化。",
      ]
    : [
        "重要原则：",
        "- pickedNode 是用户选中的目标区域，不是可以随意跳过的参考。第一条候选必须命中 pickedNode 本身，或与它矩形重合的视觉摞/它的安全 clickable 父容器；只有材料明确显示遮罩层、WebView 遮挡或真实按钮层时，才允许改点父子层或使用 clickCenter。禁止用同屏标题、兄弟 CTA、无关关闭图标代替目标。",
        "- 不要因为单次 exact text 命中就忽略倒计时、WebView 遮挡、广告热区和 action 执行策略。",
      ];

  const actionDiagnosisRequirement = isSwipeMode
    ? "- 有触发但没滑走或反复狂滑时，优先调整 swipeArg（起终点/方向/时长）与 [visibleToUser=true]/actionCd/actionDelay；触发 selector 命中时可保留，不要只改 selector。"
    : "- 有触发记录但没关时，优先诊断 actionDelay、clickCenter、actionMaximum、actionCd、forcedTime、matchRoot，不要只改 selector。";

  const lines = [
    "你是 GKD 规则专家。请根据下面的快照信息，为我生成稳定、低误触、尽量省电的 GKD 应用规则 JSON5。",
    "",
    ...importantPrincipleLines,
    "",
    "要求：",
    "- 优先使用短、准、唯一命中的 selector。",
    "- 如果目标是关闭/取消/暂不/跳过等泛化文本，请加上下文或 activityIds。",
    "- 避免点击下载、安装、打开、查看详情等正向 CTA。",
    "- 特别注意流氓广告/广告 SDK：资源名含 shade/mask/hotArea/click_area/ad_click/splash_click 的节点通常是遮罩或广告热区，即使同时含 skip/close 也不要当成首选点击目标；优先找真实跳过按钮/布局，例如 *_skip_ll、*_skip_btn、tv_ad_skip。",
    actionDiagnosisRequirement,
    "- 说明 selector 为什么稳定，以及还需要人工确认的风险。",
    "- 输出可放入订阅仓库的 JSON5 规则片段，并保留必要的省电参数。",
    "",
    ...(isSwipeMode
      ? SWIPE_RULE_HARD_RULES
      : [
          ...GKD_RULE_DIAGNOSIS_STEPS,
          "",
          ...GKD_RULE_HARD_RULES,
          "",
          ...GKD_RULE_CONTRAST_EXAMPLES,
        ]),
    "",
    ...outputFormatLines,
    ...(isSwipeMode
      ? [
          ...(isBuiltin ? [] : ["", AI_RULE_OUTPUT_CONTRACT]),
          "",
          AI_SWIPE_RULE_CONTRACT,
          "",
          "标准滑动 JSON5 示例（只学习滑动字段结构，不要照抄 appId/selector）：",
          AI_SWIPE_RULE_EXAMPLE,
          "",
        ]
      : isBuiltin
        ? [""]
        : [
            "",
            AI_RULE_OUTPUT_CONTRACT,
            "",
            "完整 JSON5 示例（只学习字段结构，不要照抄 appId/selector）：",
            AI_RULE_OUTPUT_EXAMPLE,
            "",
          ]),
    "应用信息：",
    `- appId: ${snapshot.appId}`,
    `- appName: ${snapshot.appInfo?.name ?? "-"}`,
    `- activityId: ${snapshot.activityId ?? "-"}`,
    ...(isDynamicActivityId(snapshot.activityId)
      ? [
          `- ⚠️ 注意：当前 activityId（${snapshot.activityId}）带动态数字/匿名后缀，严禁写死进 activityIds！`,
        ]
      : []),
    `- screen: ${snapshot.screenWidth}x${snapshot.screenHeight}`,
    "",
    ...(scenario
      ? [
          "场景：",
          `- 场景名称: ${scenario.label}`,
          ...(scenario.description
            ? [`- 场景说明: ${scenario.description}`]
            : []),
        ]
      : []),
    "期望运行参数：",
    ...formatRuleSettingsLines(ruleSettings),
    "",
  ];

  let conflictNodesForTree: NormalizedSnapshotNode[] = [];
  let fullscreenMasksForTree: NormalizedSnapshotNode[] = [];

  if (pickResult) {
    const pickedNode = pickResult.pickedNode;
    const uniqueExtraFeatures = (extraFeatureNodes ?? []).filter(
      (node, index, list) =>
        node &&
        node.id !== pickedNode.id &&
        list.findIndex((item) => item.id === node.id) === index,
    );
    lines.push(
      "用户点击的目标节点：",
      formatNodeDetail(pickedNode),
      "",
    );
    if (uniqueExtraFeatures.length > 0) {
      lines.push(
        "用户补充的联合特征节点（AND 必须同时出现才触发；请将它们的定位 selector 放在 matches 前置段，主目标节点放在 matches 最后一项）：",
        ...uniqueExtraFeatures.map(
          (node, idx) => `- 特征 ${idx + 2}：\n${formatNodeDetail(node)}`,
        ),
        "",
      );
    }

    // 客观事实 1: 视觉摞与安全可点击性事实
    const clickAnalysis = analyzeClickableTarget(snapshot, pickResult);
    const { visualStackNodes, safeClickableTarget, unsafeClickableCandidate } =
      clickAnalysis;

    lines.push(
      "目标区域与可点击性事实：",
      `- pickedNode 可点击性: clickable=${pickedNode.attr.clickable}`,
    );
    if (visualStackNodes.length > 1) {
      lines.push(
        `- 视觉摞（同坐标重合层）：共 ${visualStackNodes.length} 个节点：`,
        ...visualStackNodes.map(
          (n) =>
            `  * #${n.id} ${shortName(n.attr.name)} clickable=${n.attr.clickable} text=${n.attr.text ? JSON.stringify(n.attr.text) : "-"} desc=${n.attr.desc ? JSON.stringify(n.attr.desc) : "-"} vid=${n.attr.vid ?? "-"} id=${n.attr.id ?? "-"}`,
        ),
      );
    }
    if (isSwipeMode) {
      lines.push(
        `【滑动规则】当前为滑动规则，触发节点 (#${pickedNode.id}) 仅用于识别何时触发，不需要 clickable=true，请勿强行用 @ 抬升或改为 clickCenter，并务必带 [visibleToUser=true]。`,
      );
    } else if (!pickedNode.attr.clickable) {
      if (safeClickableTarget) {
        const hint = formatClickTargetHint(pickedNode);
        const descNote = hint.usesDesc
          ? "（注意：基于 desc 匹配时禁止开启 fastQuery: true）"
          : "";
        lines.push(
          `⚠️ 【关键警示】当前选中的 pickedNode (#${pickedNode.id}) clickable=false，无障碍服务直接点击它通常无效！`,
          `  可响应点击的父容器/同层节点为 #${safeClickableTarget.id} ${shortName(safeClickableTarget.attr.name)} (clickable=true)。`,
          `  如果用子节点属性收窄，必须使用 @ 抬升语法点击父容器，例如 @[clickable=true] > ${hint.expression} 或 @[clickable=true] ${hint.expression}${descNote}，绝对不能只写不可点击的子节点。`,
        );
      } else if (unsafeClickableCandidate) {
        lines.push(
          `⚠️ 【关键警示】当前选中的 pickedNode (#${pickedNode.id}) clickable=false；其外层可点击容器 #${unsafeClickableCandidate.node.id} ${shortName(unsafeClickableCandidate.node.attr.name)}（${unsafeClickableCandidate.reason}）属于大面积/广告热区/危险容器，严禁使用 @ 抬升点击该外层容器！规则必须直接定位目标并显式设置 action: "clickCenter"（坐标点击）。`,
        );
      } else {
        lines.push(
          `⚠️ 【关键警示】pickedNode (#${pickedNode.id}) clickable=false，且父链未发现安全 clickable=true 容器。规则必须显式设置 action: "clickCenter"（坐标点击），否则默认 clickNode 会点不动。`,
        );
      }
    }
    lines.push("");

    // 客观事实 2: 同屏同名/同 desc/同 vid/同 id 冲突与全屏遮罩告警
    const conflictReport = detectSameScreenConflictsAndMasks(
      snapshot,
      pickedNode,
      safeClickableTarget,
      visualStackNodes,
    );
    conflictNodesForTree = [
      ...conflictReport.conflictNodes,
      ...uniqueExtraFeatures,
    ];
    fullscreenMasksForTree = conflictReport.fullscreenMasks;
    if (
      conflictReport.conflictLines.length > 0 ||
      conflictReport.maskLines.length > 0
    ) {
      lines.push(
        "同屏属性冲突与全屏遮罩告警：",
        ...conflictReport.conflictLines,
        ...conflictReport.maskLines,
        "",
      );
    }

    // 客观事实 3: 局部节点真实属性白名单（防编造与 vid/id 混淆）
    const localNodes = [
      ...visualStackNodes,
      pickedNode,
      ...uniqueExtraFeatures,
      ...pickResult.ancestors.slice(0, 6),
      ...pickResult.siblings.slice(0, 10),
      ...pickResult.nearbyTextNodes.slice(0, 10),
    ];
    const realVids = Array.from(
      new Set(
        localNodes
          .map((n) => n.attr.vid)
          .filter((v): v is string => Boolean(v && v.trim().length > 0)),
      ),
    );
    const realIds = Array.from(
      new Set(
        localNodes
          .map((n) => n.attr.id)
          .filter((id): id is string => Boolean(id && id.trim().length > 0)),
      ),
    );

    lines.push(
      "局部节点真实属性白名单（防属性编造与 vid/id 混淆）：",
      `- 真实 vid 清单: ${realVids.length > 0 ? realVids.map((v) => `vid="${v}"`).join(", ") : "无（该局部区域节点均无 vid 属性）"}`,
      `- 真实 id 清单: ${realIds.length > 0 ? realIds.slice(0, 8).map((id) => `id="${id}"`).join(", ") : "无"}`,
      "- ⚠️ 严格约束：树中只有 id= 的节点严禁改写为 [vid=\"...\"]；绝对不要编造上述清单或树中未出现的 vid 名称！",
      "",
    );

    lines.push(
      "祖先链（从近到远）：",
      ...pickResult.ancestors.slice(0, 8).map(formatNodeLine),
      "",
      "同级节点：",
      ...pickResult.siblings.slice(0, 12).map(formatNodeLine),
      "",
      "附近文本/描述节点：",
      ...pickResult.nearbyTextNodes.slice(0, 12).map(formatNodeLine),
      "",
    );

    const pickedGenericOrBlank =
      (!pickedNode.attr.id && !pickedNode.attr.vid) ||
      !pickedNode.attr.text?.trim() ||
      /^(关闭|取消|跳过|确定|确认|知道|知道了|不再提示|close|cancel|skip|ok)$/i.test(
        pickedNode.attr.text.trim(),
      );
    if (pickedGenericOrBlank) {
      const anchorNodes = collectNonGenericAnchorNodes(snapshot, pickedNode);
      if (anchorNodes.length > 0) {
        lines.push(
          "同屏业务文案锚点参考（防误触：严禁写死 left/top 像素坐标，优先拆成 matches 多段数组作前置锚点）：",
          `- ${anchorNodes.map((n) => formatNodeLine(n).trim()).join("；")}`,
          "",
        );
      }
    }
  } else {
    lines.push("用户尚未选择目标节点。请先提示用户点击截图上的目标按钮。", "");
  }

  if (fewShotExamples !== undefined && fewShotExamples.length > 0) {
    lines.push(
      "相似历史案例（来自其它应用的官方标准答案，只学习属性选择、层级/兄弟/联合写法；案例里的 appId、vid、id、text、selector 都不能直接用于当前快照）：",
      ...formatFewShotExamples(fewShotExamples),
      "",
    );
  } else if (isSwipeMode) {
    // 点击模式的官方范例均为点击/关闭类，滑动模式只在存在滑动范例时召回滑动范例。
    lines.push(...SWIPE_FEW_SHOT_LINES, "");
  } else if (snapshot && pickResult) {
    const clickFewShots = retrieveOnDeviceFewShot({ snapshot, pickResult, k: 2 });
    if (clickFewShots.length > 0) {
      lines.push(
        "相似历史案例（来自其它应用的官方标准答案，只学习属性选择、层级/兄弟/联合写法；案例里的 appId、vid、id、text、selector 都不能直接用于当前快照）：",
        ...formatFewShotExamples(clickFewShots),
        "",
      );
    }
  }

  if (includeNodeTree) {
    lines.push(
      "节点树摘要：",
      ...formatTreeExcerpt(
        snapshot,
        pickResult?.pickedNode ?? null,
        includeFullTree,
        audience,
        conflictNodesForTree,
        fullscreenMasksForTree,
      ),
    );
  } else {
    lines.push(
      "节点树说明：",
      "- 本 prompt 不再内嵌节点树，避免与导出文件重复。完整节点树、bounds 坐标和截图请见随消息附上的快照导出文件（在工具首页对快照点导出，得到 Markdown 文档 + PNG 截图）。",
      "- 若未收到导出文件附件，请先要求用户导出并上传，再生成规则。",
    );
  }

  lines.push("", ...(isSwipeMode ? SWIPE_RULE_SELF_CHECK : GKD_RULE_SELF_CHECK));

  return lines.join("\n");
}

/** 运行参数行（不带「期望运行参数：」标题），单步 prompt 和多步每步场景参数共用。 */
export function formatRuleSettingsLines(ruleSettings: RuleSettings): string[] {
  const lines = [
    `- groupName: ${ruleSettings.groupName || "-"}`,
    `- activityIds: ${ruleSettings.activityIds || "(留空)"}`,
    `- matchTime: ${ruleSettings.matchTime ?? "(留空)"}`,
    `- actionMaximum: ${ruleSettings.actionMaximum ?? "(留空)"}`,
    `- actionCd: ${ruleSettings.actionCd ?? "(留空)"}`,
    `- resetMatch: ${ruleSettings.resetMatch || "(留空)"}`,
    `- action: ${ruleSettings.action || "(工具自动判断)"}`,
    `- actionDelay: ${ruleSettings.actionDelay ?? "(工具自动判断)"}`,
    `- forcedTime: ${ruleSettings.forcedTime ?? "(工具自动判断)"}`,
    `- matchRoot: ${ruleSettings.matchRoot ?? "(工具自动判断)"}`,
  ];
  if (ruleSettings.action === "swipe") {
    const draft = ruleSettings.swipeDraft;
    if (draft) {
      const resolved = resolveSwipeDraftToArg(draft);
      if (resolved.ok) {
        const swipeArg = resolved.swipeArg;
        const anchor = detectSwipeAnchor(swipeArg);
        const anchorLabel =
          anchor === "screen" ? "按屏幕滑动" : anchor === "node" ? "按节点滑动" : "自定义轨迹";
        lines.push(
          "- 用户当前滑动轨迹参考（优先沿用用户设定的方向与基准；若结合截图发现起点落入边缘手势区或有更稳的起终点/防连滑参数，可在候选中一并优化）：",
          `  - 基准: ${anchorLabel}`,
          `  - 轨迹摘要: ${formatSwipeSummary(swipeArg)}`,
          `  - start: ${JSON.stringify(swipeArg.start)}`,
          `  - end: ${JSON.stringify(swipeArg.end ?? {})}`,
          `  - duration: ${swipeArg.duration}ms`,
        );
      }
    }
  }
  return lines;
}
