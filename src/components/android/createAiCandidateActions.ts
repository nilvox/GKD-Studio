import { describeRulePreview } from "../../lib/authoringPreview";
import { copyTextToClipboard } from "../../lib/clipboard";
import { buildExternalFeedbackPrompt, collectCandidateSwipeSummaries, parseAiCandidates, type AiCandidateFeedback, type AiRuleCandidate } from "../../lib/aiModel";
import { collectAppDraftSwipeHardErrors } from "../../lib/swipeGuardrails";
import { assessAiAutoRepairNeed, verifyAiCandidates, rerankAiCandidates, buildAiStaticFailurePrompt } from "../../lib/aiCandidateVerification";
import { validateAiCandidateAgainstSnapshot } from "../../lib/selectorMatcher";
import { addAiSession, appendAiSessionFeedback, setAiSessionCandidates, startAiCandidateTest, type InlineAiFeedbackHistoryEntry, type InlineAiFeedbackHistoryItem } from "../../lib/inlineRuleTesting";
import type { NormalizedSnapshotNode, ParsedGkdSnapshot } from "../../types/gkdSnapshot";
import { collectAiCandidateSelectors } from "../AndroidAiShared";
import type { AiScope } from "./actionScopeTypes";
import type { AndroidLiteActions, AiActions } from "./actionContracts";

// AiCandidate actions, split from createAiActions.ts. Cross-group calls go through the composed action registry.
export function createAiCandidateActions(
  scope: AiScope,
  actions: AndroidLiteActions,
): Pick<AiActions, "importPastedAiResult" | "resolveSnapshotNodeById" | "verifyCandidateBeforeTestZone" | "addExternalAiCandidateToTestZone" | "addAiCandidateToTestZone" | "buildAiFeedbackHistoryItems" | "enrichCurrentFeedback" | "copyAiFeedbackPrompt"> {
  const { actionMode, activeAiSession, aiCandidates, aiGeneratedMode, aiPasteText, effectiveRuleSettings, externalAiCandidates, externalAiSession, externalAiSessionId, generatedCandidates, inlineTestingRef, pickResult, setAiPasteText, setExternalAiCandidates, setExternalAiMode, setExternalAiSessionId, setExternalAiStaticFailurePrompt, setSelectedAiCandidateId, snapshot, workspaceMode } = scope;

async function importPastedAiResult(): Promise<void> {
    const text = aiPasteText.trim();
    if (!text) {
      actions.setPersistentExternalAiMessage("请先粘贴 AI 返回内容");
      return;
    }

    const input = actions.createCurrentAiSessionInput(
      false,
      await actions.createSessionThumbnailForMode(workspaceMode).catch(() => undefined),
      actions.setPersistentExternalAiMessage,
    );
    if (!input) return;

    try {
      const rawCandidates = parseAiCandidates(text);
      if (rawCandidates.length === 0) {
        actions.setPersistentExternalAiMessage("没有提取到可用规则");
        return;
      }

      const allowActionDelay =
        effectiveRuleSettings.actionDelay !== null &&
        effectiveRuleSettings.actionDelay !== undefined &&
        effectiveRuleSettings.actionDelay >= 1000;
      let nextCandidates = rawCandidates;
      if (snapshot && input.mode === "single") {
        const pickedNode = pickResult?.pickedNode ?? null;
        const reranked = rerankAiCandidates(
          snapshot,
          rawCandidates,
          pickedNode,
          { allowActionDelay },
        );
        nextCandidates = reranked.rankedCandidates;
        const assessment = assessAiAutoRepairNeed(
          snapshot,
          reranked,
          pickedNode,
          { allowActionDelay },
        );
        const machineBest = generatedCandidates.find(
          (c) =>
            c.validation.status === "satisfied" &&
            c.validation.hitCount === 1 &&
            c.risk.finalScore >= 70,
        );
        const machineHint = machineBest
          ? { matches: machineBest.rule.matches, action: machineBest.rule.action }
          : null;

        if (!reranked.bestPassed || assessment.needsRepair) {
          const failurePrompt = buildAiStaticFailurePrompt({
            snapshot,
            candidates: reranked.rankedCandidates,
            verifications: reranked.verifications,
            pickedNode,
            qualityReasons: assessment.reasons,
            machineHint,
            audience: "external",
            options: { allowActionDelay },
          });
          setExternalAiStaticFailurePrompt(failurePrompt);
          actions.setPersistentExternalAiMessage(
            !reranked.bestPassed
              ? "⚠️ 提示：候选未通过快照静态验靶（0命中、错靶或存在高危规则）。可点击下方按钮一键复制诊断提示词贴回 AI 修正。"
              : `⚠️ 提示：候选存在稳定性隐患（${assessment.reasons[0] ?? "需按诊断加固"}）。可点击下方按钮一键复制诊断提示词贴回 AI 修正。`,
          );
        } else {
          setExternalAiStaticFailurePrompt(null);
          if (reranked.repairedCount > 0) {
            actions.showExternalAiTransient(
              `已提取 ${nextCandidates.length} 个规则（已自动纠偏 ${reranked.repairedCount} 处机械错误并按静态置信度排序）`,
            );
          } else {
            actions.showExternalAiTransient(`已提取 ${nextCandidates.length} 个外部 AI 规则候选（已按静态置信度排序）`);
          }
        }
      } else {
        setExternalAiStaticFailurePrompt(null);
        actions.showExternalAiTransient(`已提取 ${nextCandidates.length} 个外部 AI 规则候选`);
      }

      const reusableExternalSession =
        externalAiSessionId
          ? inlineTestingRef.current.aiSessions.find(
              (session) =>
                session.id === externalAiSessionId &&
                session.mode === input.mode &&
                String(session.snapshotId ?? "") === String(input.snapshotId ?? "") &&
                session.controlKey === input.controlKey,
            ) ?? null
          : null;
      const hadActiveTestsInSession = reusableExternalSession
        ? inlineTestingRef.current.items.some(
            (item) =>
              item.aiSessionId === reusableExternalSession.id &&
              item.status === "testing",
          )
        : false;
      const withSession = reusableExternalSession
        ? inlineTestingRef.current
        : addAiSession(inlineTestingRef.current, {
            ...input,
            source: "external",
            title: `外部 AI / ${input.title}`,
          });
      const sessionId = reusableExternalSession?.id ?? withSession.aiSessions[0]?.id ?? null;
      const nextState = sessionId
        ? setAiSessionCandidates(withSession, sessionId, nextCandidates)
        : withSession;
      actions.commitInlineTestingState(nextState);
      if (hadActiveTestsInSession) {
        void actions.syncInlineTestsToGkd(nextState, "已替换外部 AI 新一轮候选并停止上一轮测试");
      }
      setExternalAiSessionId(sessionId);
      setExternalAiCandidates(nextCandidates);
      setSelectedAiCandidateId(nextCandidates[0]?.id ?? null);
      setExternalAiMode(input.mode);
      setAiPasteText("");
    } catch (cause) {
      actions.setPersistentExternalAiMessage(cause instanceof Error ? cause.message : "解析 AI 返回内容失败");
    }
  }

function resolveSnapshotNodeById(
    targetSnapshot: ParsedGkdSnapshot,
    nodeId: number | string | undefined,
  ): NormalizedSnapshotNode | null {
    if (nodeId === undefined || nodeId === "") return null;
    const numericId = typeof nodeId === "number" ? nodeId : Number(nodeId);
    if (!Number.isFinite(numericId)) return null;
    return targetSnapshot.nodeById.get(numericId) ?? null;
  }

function verifyCandidateBeforeTestZone(
    candidate: AiRuleCandidate,
    reportError: (msg: string) => void,
    sessionSnapshotId?: number | string,
    sessionNodeId?: number | string,
    sessionMode?: "single" | "flow",
  ): boolean {
    const effectiveMode = sessionMode ?? workspaceMode;
    const snapshotMatches =
      Boolean(snapshot) &&
      (sessionSnapshotId === undefined ||
        String(sessionSnapshotId) === String(snapshot?.id));
    const targetNode =
      snapshot && snapshotMatches
        ? resolveSnapshotNodeById(snapshot, sessionNodeId) ??
          pickResult?.pickedNode ??
          null
        : null;
    const swipeHardErrors = collectAppDraftSwipeHardErrors(
      candidate.app,
      snapshotMatches ? snapshot : null,
      targetNode,
    );
    if (swipeHardErrors.length > 0) {
      if (actionMode === "swipe") {
        actions.triggerSwipeFormErrorFocus();
      }
      reportError(`无法加入测试：${candidate.title} ${swipeHardErrors[0]}`);
      return false;
    }
    if (effectiveMode !== "single" || !snapshot) return true;
    if (!snapshotMatches) {
      return true;
    }
    const verification = verifyAiCandidates(snapshot, [candidate], targetNode)[0];
    if (!verification) return true;
    if (verification.failureCodes.includes("invalid_selector")) {
      reportError(
        `无法加入测试：${candidate.title} 包含无效选择器（${verification.diagnostics[0] || "语法无法解析"}）`,
      );
      return false;
    }
    if (verification.failureCodes.includes("wrong_target")) {
      const confirmed = window.confirm(
        `⚠️ 风险提示：${candidate.title} 在当前快照上命中了非目标节点（${verification.diagnostics[0] || "错靶"}）。\n\n确定仍要加入测试集合吗？`,
      );
      if (!confirmed) {
        reportError(`已取消加入测试：${candidate.title} 存在错靶风险`);
        return false;
      }
    }
    return true;
  }

function addExternalAiCandidateToTestZone(candidate: AiRuleCandidate): void {
    if (!externalAiSessionId) {
      actions.setPersistentExternalAiMessage("请先提取外部 AI 规则");
      return;
    }
    if (
      !verifyCandidateBeforeTestZone(
        candidate,
        actions.setPersistentExternalAiMessage,
        externalAiSession?.snapshotId,
        externalAiSession?.nodeId,
        externalAiSession?.mode,
      )
    ) {
      return;
    }
    const nextState = startAiCandidateTest(
      inlineTestingRef.current,
      externalAiSessionId,
      candidate,
    );
    actions.commitInlineTestingState(nextState);
    void actions.syncInlineTestsToGkd(nextState, `${candidate.title} 已加入当前测试集合`);
  }

function addAiCandidateToTestZone(candidate: AiRuleCandidate): void {
    if (!activeAiSession) {
      actions.setAiNoticeMessage("请先生成一个 AI 会话");
      return;
    }
    if (
      !verifyCandidateBeforeTestZone(
        candidate,
        actions.setAiNoticeMessage,
        activeAiSession.snapshotId,
        activeAiSession.nodeId,
        activeAiSession.mode,
      )
    ) {
      return;
    }
    const nextState = startAiCandidateTest(
      inlineTestingRef.current,
      activeAiSession.id,
      candidate,
    );
    actions.commitInlineTestingState(nextState);
    void actions.syncInlineTestsToGkd(nextState, `${candidate.title} 已加入当前测试集合`);
  }

function buildAiFeedbackHistoryItems(
    feedbacks: AiCandidateFeedback[],
  ): InlineAiFeedbackHistoryItem[] {
    return feedbacks.map((f) => {
      const swipeSummary = collectCandidateSwipeSummaries(f.candidate)[0];
      const firstGroup = f.candidate.app.groups[0];
      const firstRule = firstGroup?.rules[0];
      const action =
        swipeSummary?.action ?? firstRule?.action ?? firstGroup?.action;
      const actionCd =
        swipeSummary?.actionCd ?? firstRule?.actionCd ?? firstGroup?.actionCd;
      const actionDelay =
        swipeSummary?.actionDelay ??
        firstRule?.actionDelay;
      return {
        candidateId: f.candidate.id,
        title: f.candidate.title,
        result: String(f.category ?? f.result),
        note: f.note.trim(),
        selectors: collectAiCandidateSelectors(f.candidate).slice(0, 4),
        ...(action ? { action } : {}),
        ...(swipeSummary?.swipeArg ? { swipeArg: swipeSummary.swipeArg } : {}),
        ...(typeof actionCd === "number" ? { actionCd } : {}),
        ...(typeof actionDelay === "number" ? { actionDelay } : {}),
      };
    });
  }

function enrichCurrentFeedback(feedbacks: AiCandidateFeedback[]): AiCandidateFeedback[] {
    return feedbacks.map((feedback) => {
      const sourceSession = aiCandidates.includes(feedback.candidate) ? activeAiSession
        : externalAiCandidates.includes(feedback.candidate) ? externalAiSession : null;
      const snapshotId = feedback.snapshotId ?? sourceSession?.snapshotId ?? snapshot?.id;
      if (!snapshot || String(snapshotId) !== String(snapshot.id)
        || feedback.candidate.app.id !== snapshot.appId) {
        return { ...feedback, snapshotId, appId: feedback.candidate.app.id,
          staticValidation: "unknown", knownLimitations: ["当前工作区快照不属于该反馈会话，未重新验证。"] };
      }
      const validation = validateAiCandidateAgainstSnapshot(feedback.candidate, snapshot);
      return { ...feedback, snapshotId: snapshot.id, appId: snapshot.appId,
        staticValidation: validation.status === "invalid" ? "unknown" : validation.status,
        diagnostics: validation.diagnostics,
        knownLimitations: describeRulePreview(feedback.candidate.app, snapshot, validation).unknowns };
    });
  }

async function copyAiFeedbackPrompt(
    feedbacks: AiCandidateFeedback[],
    modeOverride?: "single" | "flow" | null,
  ): Promise<void> {
    if (feedbacks.length === 0) {
      actions.setPersistentExternalAiMessage("请先填写至少一条测试反馈");
      return;
    }
    const mode = modeOverride ?? aiGeneratedMode ?? workspaceMode;
    actions.setPersistentExternalAiMessage(null);
    try {
      const session = externalAiSession;
      const enriched = enrichCurrentFeedback(feedbacks);
      await copyTextToClipboard(
        buildExternalFeedbackPrompt(enriched, mode === "flow", session?.feedbackHistory),
      );
      if (session) {
        const feedbackEntry: InlineAiFeedbackHistoryEntry = {
          at: Date.now(),
          generation: session.generation > 0 ? session.generation : 1,
          note: feedbacks
            .map((f) => `${f.candidate.title}: ${f.result}${f.note.trim() ? ` (${f.note.trim()})` : ""}`)
            .join("；"),
          items: buildAiFeedbackHistoryItems(feedbacks),
        };
        actions.commitInlineTestingState(
          appendAiSessionFeedback(inlineTestingRef.current, session.id, feedbackEntry),
        );
      }
      actions.showExternalAiTransient("已复制测试反馈 prompt，可粘贴给外部 AI 修正规则");
      actions.appendAiDebugLog(`feedback:copied mode=${mode} count=${feedbacks.length}`);
    } catch (cause) {
      actions.setPersistentExternalAiMessage(cause instanceof Error ? cause.message : "复制测试反馈失败");
      actions.appendAiDebugLog(`feedback:error ${cause instanceof Error ? cause.message : "copy failed"}`);
    }
  }

  return { importPastedAiResult, resolveSnapshotNodeById, verifyCandidateBeforeTestZone, addExternalAiCandidateToTestZone, addAiCandidateToTestZone, buildAiFeedbackHistoryItems, enrichCurrentFeedback, copyAiFeedbackPrompt };
}
