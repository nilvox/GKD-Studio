import { debugLog } from "../../lib/debugLog";
import { buildAiAutoRepairMessages, buildAiBatchFeedbackMessages, buildAiGenerateMessages, aiMessageTextContent, normalizeAiConfig, pickAiAutoTunePatch, withAiGenerationTimeout, type AiCandidateFeedback, type AiModelConfig } from "../../lib/aiModel";
import { runAiAutoRepairLoop } from "../../lib/aiCandidateVerification";
import { addAiSession, aiCandidateSourceKey, markInlineTestItemResult, setAiSessionCandidates, type InlineAiFeedbackHistoryEntry, type InlineTestStatus } from "../../lib/inlineRuleTesting";
import { controlKeyForPick, formatSnapshotAppName } from "../../lib/androidLite/snapshot";
import { nodeLabel } from "../../types/gkdSnapshot";
import { formatAiError } from "../AndroidAiShared";
import type { AiScope } from "./actionScopeTypes";
import type { AndroidLiteActions, AiActions } from "./actionContracts";

// AiRun actions, split from createAiActions.ts. Cross-group calls go through the composed action registry.
export function createAiRunActions(
  scope: AiScope,
  actions: AndroidLiteActions,
): Pick<AiActions, "generateAiRules" | "sendAiFeedback"> {
  const { activeAiSession, activeFlowStep, aiConfig, aiGeneratedMode, aiProfileStore, aiRequestSeqRef, canGenerateAiRules, effectiveRuleSettings, flowName, flowSteps, generatedCandidates, getFlowPrompt, getSingleAiPrompt, inlineTestingRef, pickResult, setActiveAiSessionId, setActiveTab, setAiCandidates, setAiGeneratedMode, setSelectedAiCandidateId, snapshot, workspaceMode } = scope;

async function generateAiRules(): Promise<void> {
    const mode = workspaceMode;
    if (mode === "single" && (!snapshot || !pickResult)) {
      actions.setAiNoticeMessage("请先在截图上选择目标控件");
      return;
    }
    if (mode === "flow" && flowSteps.length === 0) {
      actions.setAiNoticeMessage("流程里还没有步骤");
      return;
    }
    if (!canGenerateAiRules) {
      actions.setAiNoticeMessage("当前 session 已有候选或正在测试，请先开启新 session");
      setActiveTab("ai");
      return;
    }

    const requestSeq = ++aiRequestSeqRef.current;
    const targetProfileId = aiProfileStore.activeId;
    const originConfig = normalizeAiConfig(aiConfig);
    let requestConfig = withAiGenerationTimeout(aiConfig);
    const handleConfigAdjusted = (patch: Partial<AiModelConfig>): void => {
      const autoTunePatch = pickAiAutoTunePatch(patch);
      if (Object.keys(autoTunePatch).length > 0) {
        requestConfig = normalizeAiConfig({ ...requestConfig, ...autoTunePatch });
      }
      actions.applyAiConfigAdjustment(targetProfileId, originConfig, patch);
    };
    const logAiRequest = (line: string): void => {
      actions.appendAiDebugLog(line, [originConfig.apiKey]);
    };
    actions.startAiOperation("generate");
    actions.clearAiMessage();
    debugLog("ai", "generate:start", `mode=${mode}`, {
      mode,
      snapshotId: mode === "flow" ? activeFlowStep?.snapshot.id : snapshot?.id,
      multimodal: originConfig.supportsMultimodal,
      model: originConfig.model,
    });
    try {
      logAiRequest(`generate:start mode=${mode}`);
      const originalPrompt = mode === "flow" ? getFlowPrompt() : getSingleAiPrompt();
      const imageUrl = originConfig.supportsMultimodal
        ? await actions.createAiImageForMode(mode).catch(() => undefined)
        : undefined;
      const messages = buildAiGenerateMessages({
        mode,
        prompt: originalPrompt,
        imageUrl,
      });
      logAiRequest(
        `generate:messages count=${messages.length} chars=${messages.reduce(
          (sum, item) => sum + aiMessageTextContent(item.content).length,
          0,
        )} multimodal=${Boolean(imageUrl)}`,
      );
      logAiRequest(
        `generate:timeout savedMs=${originConfig.timeoutMs} effectiveMs=${requestConfig.timeoutMs}`,
      );
      const nextCandidates = await actions.requestAiCandidatesWithTextFallback({
        config: requestConfig,
        messages,
        phase: "generate",
        onDebugLog: logAiRequest,
        onConfigAdjusted: handleConfigAdjusted,
      });
      const sessionInput = {
        mode,
        snapshotId: mode === "flow" ? activeFlowStep?.snapshot.id : snapshot?.id,
        controlKey:
          mode === "flow"
            ? `flow:${flowSteps.map((step) => step.snapshot.id).join(",")}`
            : controlKeyForPick(snapshot, pickResult),
        title:
          mode === "flow"
            ? `${flowName || "流程规则"}`
            : nodeLabel(pickResult!.pickedNode),
        originalPrompt,
        contextSummary:
          mode === "flow"
            ? `${flowSteps.length} 个步骤`
            : `${nodeLabel(pickResult!.pickedNode)} / ${snapshot?.activityId ?? ""}`,
        appName: formatSnapshotAppName(mode === "flow" ? activeFlowStep?.snapshot ?? snapshot : snapshot),
        nodeId: mode === "flow" ? activeFlowStep?.pickResult?.pickedNode.id : pickResult?.pickedNode.id,
        thumbnailUrl: await actions.createSessionThumbnailForMode(mode).catch(() => undefined),
      } satisfies Parameters<typeof addAiSession>[1];
      const allowActionDelay =
        effectiveRuleSettings.actionDelay !== null &&
        effectiveRuleSettings.actionDelay !== undefined &&
        effectiveRuleSettings.actionDelay >= 1000;
      let finalCandidates = nextCandidates;
      let autoRepaired = false;
      if (snapshot && mode === "single") {
        const machineBest = generatedCandidates.find(
          (c) =>
            c.validation.status === "satisfied" &&
            c.validation.hitCount === 1 &&
            c.risk.finalScore >= 70,
        );
        const loopResult = await runAiAutoRepairLoop({
          snapshot,
          pickedNode: pickResult?.pickedNode ?? null,
          initialCandidates: nextCandidates,
          machineHint: machineBest
            ? {
                matches: machineBest.rule.matches,
                action: machineBest.rule.action,
                swipeArg: machineBest.rule.swipeArg,
              }
            : null,
          options: { allowActionDelay },
          requestRepairCandidates: async (failurePrompt) => {
            logAiRequest("generate:auto-repair:start");
            return actions.requestAiCandidatesWithTextFallback({
              config: requestConfig,
              messages: buildAiAutoRepairMessages({
                originalPrompt,
                failurePrompt,
                imageUrl,
              }),
              phase: "generate",
              onDebugLog: logAiRequest,
              onConfigAdjusted: handleConfigAdjusted,
            });
          },
        });
        finalCandidates = loopResult.rankedCandidates;
        autoRepaired = loopResult.autoRepairTriggered && loopResult.autoRepairSucceeded;
        if (loopResult.autoRepairError) {
          actions.appendAiDebugLog(
            `generate:auto-repair:error ${loopResult.autoRepairError}`,
          );
          actions.setAiErrorMessage(`自动返修未完成：${loopResult.autoRepairError}`);
        }
        if (loopResult.repairedCount > 0) {
          actions.appendAiDebugLog(`generate:auto-repaired count=${loopResult.repairedCount}`);
        }
        if (loopResult.autoRepairTriggered) {
          actions.appendAiDebugLog(
            `generate:auto-repair:done improved=${loopResult.autoRepairSucceeded} reasons=${loopResult.autoRepairReasons.join(";")}`,
          );
        }
      }

      // 等返修完成后再基于最新的 inlineTestingRef.current 创建/复用 session，避免覆盖等待期间的用户操作
      const latestTestingState = inlineTestingRef.current;
      const latestActiveSession = activeAiSession
        ? latestTestingState.aiSessions.find((s) => s.id === activeAiSession.id) ?? null
        : null;
      const reusableSession =
        latestActiveSession &&
        latestActiveSession.mode === sessionInput.mode &&
        String(latestActiveSession.snapshotId ?? "") === String(sessionInput.snapshotId ?? "") &&
        latestActiveSession.controlKey === sessionInput.controlKey &&
        latestActiveSession.candidates.length === 0
          ? latestActiveSession
          : latestTestingState.aiSessions.find(
              (s) =>
                s.source !== "external" &&
                s.mode === sessionInput.mode &&
                String(s.snapshotId ?? "") === String(sessionInput.snapshotId ?? "") &&
                s.controlKey === sessionInput.controlKey &&
                s.candidates.length === 0 &&
                s.candidateIds.length === 0 &&
                s.feedbackHistory.length === 0,
            ) ?? null;
      const withSession = reusableSession
        ? latestTestingState
        : addAiSession(latestTestingState, sessionInput);
      const sessionId = reusableSession?.id ?? withSession.aiSessions[0]?.id ?? null;
      const withCandidates = sessionId
        ? setAiSessionCandidates(withSession, sessionId, finalCandidates)
        : withSession;
      actions.commitInlineTestingState(withCandidates);
      if (requestSeq === aiRequestSeqRef.current) {
        setActiveAiSessionId(sessionId);
        setAiCandidates(finalCandidates);
        setSelectedAiCandidateId(finalCandidates[0]?.id ?? null);
        setAiGeneratedMode(mode);
        setActiveTab("ai");
        actions.showAiTransient(
          autoRepaired
            ? `AI 返回 ${finalCandidates.length} 个候选（已自动验靶返修并重排）`
            : `AI 返回 ${finalCandidates.length} 个候选（已按静态置信度排序）`,
        );
      } else {
        actions.showAiTransient(`后台 AI 生成已完成（${finalCandidates.length} 个候选已写入原 session）`);
      }
      logAiRequest(`generate:done candidates=${finalCandidates.length}`);
      debugLog("ai", "generate:ok", `${nextCandidates.length} candidates`, {
        mode,
        candidateCount: nextCandidates.length,
        sessionId,
      });
    } catch (cause) {
      const errMsg = formatAiError(cause, originConfig.apiKey);
      if (requestSeq === aiRequestSeqRef.current) {
        actions.setAiErrorMessage(errMsg);
      }
      logAiRequest(`generate:error ${errMsg}`);
      debugLog("error", "ai:generate:fail", errMsg, { mode });
    } finally {
      actions.finishAiOperation();
    }
  }

async function sendAiFeedback(feedbacks: AiCandidateFeedback[]): Promise<void> {
    if (feedbacks.length === 0) {
      actions.setAiNoticeMessage("请先填写至少一条测试反馈");
      return;
    }
    const requestSeq = ++aiRequestSeqRef.current;
    const mode = aiGeneratedMode ?? workspaceMode;
    let session = activeAiSession;
    if (!session) {
      const fallbackInput = actions.createCurrentAiSessionInput(false);
      if (fallbackInput) {
        const createdState = addAiSession(inlineTestingRef.current, fallbackInput);
        actions.commitInlineTestingState(createdState);
        session = createdState.aiSessions[0] ?? null;
        if (session) {
          setActiveAiSessionId(session.id);
        }
      }
    }
    const originSessionId = session?.id ?? null;
    const originRound = session?.generation && session.generation > 0 ? session.generation : 1;
    const snapshotMatchesSession = Boolean(
      snapshot &&
        (session?.snapshotId === undefined ||
          String(session.snapshotId) === String(snapshot.id)),
    );
    const originalPrompt =
      session?.originalPrompt ?? (mode === "flow" ? getFlowPrompt() : getSingleAiPrompt());
    const targetProfileId = aiProfileStore.activeId;
    const originConfig = normalizeAiConfig(aiConfig);
    let requestConfig = withAiGenerationTimeout(aiConfig);
    const handleConfigAdjusted = (patch: Partial<AiModelConfig>): void => {
      const autoTunePatch = pickAiAutoTunePatch(patch);
      if (Object.keys(autoTunePatch).length > 0) {
        requestConfig = normalizeAiConfig({ ...requestConfig, ...autoTunePatch });
      }
      actions.applyAiConfigAdjustment(targetProfileId, originConfig, patch);
    };
    const logAiRequest = (line: string): void => {
      actions.appendAiDebugLog(line, [originConfig.apiKey]);
    };
    actions.startAiOperation("feedback");
    actions.clearAiMessage();
    try {
      const canAttachImage =
        originConfig.supportsMultimodal && (mode === "flow" || snapshotMatchesSession);
      const imageUrl = canAttachImage
        ? await actions.createAiImageForMode(mode, session?.nodeId ?? null).catch(() => undefined)
        : undefined;
      const enrichedFeedbacks = actions.enrichCurrentFeedback(feedbacks);
      const messages = buildAiBatchFeedbackMessages({
        mode,
        originalPrompt,
        feedbacks: enrichedFeedbacks,
        imageUrl,
        feedbackHistory: session?.feedbackHistory,
      });
      logAiRequest(
        `feedback:start mode=${mode} round=${originRound} count=${feedbacks.length} multimodal=${Boolean(imageUrl)} snapshotMatch=${snapshotMatchesSession}`,
      );
      const nextCandidates = await actions.requestAiCandidatesWithTextFallback({
        config: requestConfig,
        messages,
        phase: "feedback",
        onDebugLog: logAiRequest,
        onConfigAdjusted: handleConfigAdjusted,
      });
      let finalCandidates = nextCandidates;
      let autoRepaired = false;
      if (snapshot && mode === "single" && snapshotMatchesSession) {
        const feedbackPickedNode =
          actions.resolveSnapshotNodeById(snapshot, session?.nodeId) ??
          pickResult?.pickedNode ??
          null;
        const machineBest =
          feedbackPickedNode && pickResult?.pickedNode.id === feedbackPickedNode.id
            ? generatedCandidates.find(
                (c) =>
                  c.validation.status === "satisfied" &&
                  c.validation.hitCount === 1 &&
                  c.risk.finalScore >= 70,
              )
            : undefined;
        const allowActionDelay =
          (effectiveRuleSettings.actionDelay !== null &&
            effectiveRuleSettings.actionDelay !== undefined &&
            effectiveRuleSettings.actionDelay >= 1000) ||
          feedbacks.some((feedback) => {
            const rawResult = String(feedback.result);
            const rawCategory = String(feedback.category ?? "");
            return (
              rawResult === "triggered-no-close" ||
              rawCategory === "triggered-no-close" ||
              rawResult === "action-or-target-failed" ||
              rawCategory === "action-or-target-failed"
            );
          });
        const loopResult = await runAiAutoRepairLoop({
          snapshot,
          pickedNode: feedbackPickedNode,
          initialCandidates: nextCandidates,
          maxRepairRounds: 1,
          machineHint: machineBest
            ? {
                matches: machineBest.rule.matches,
                action: machineBest.rule.action,
                swipeArg: machineBest.rule.swipeArg,
              }
            : null,
          options: { allowActionDelay },
          requestRepairCandidates: async (failurePrompt) => {
            logAiRequest("feedback:auto-repair:start");
            return actions.requestAiCandidatesWithTextFallback({
              config: requestConfig,
              messages: buildAiAutoRepairMessages({
                originalPrompt,
                failurePrompt,
                imageUrl,
              }),
              phase: "feedback",
              onDebugLog: logAiRequest,
              onConfigAdjusted: handleConfigAdjusted,
            });
          },
        });
        finalCandidates = loopResult.rankedCandidates;
        autoRepaired = loopResult.autoRepairTriggered && loopResult.autoRepairSucceeded;
        if (loopResult.autoRepairError) {
          actions.appendAiDebugLog(
            `feedback:auto-repair:error ${loopResult.autoRepairError}`,
          );
          actions.setAiErrorMessage(`自动返修未完成：${loopResult.autoRepairError}`);
        }
        if (loopResult.repairedCount > 0) {
          actions.appendAiDebugLog(`feedback:auto-repaired count=${loopResult.repairedCount}`);
        }
        if (loopResult.autoRepairTriggered) {
          actions.appendAiDebugLog(
            `feedback:auto-repair:done improved=${loopResult.autoRepairSucceeded} reasons=${loopResult.autoRepairReasons.join(";")}`,
          );
        }
      } else if (mode === "single" && !snapshotMatchesSession) {
        actions.appendAiDebugLog("feedback:skip-rerank reason=snapshot-mismatch");
      }

      const feedbackEntry: InlineAiFeedbackHistoryEntry = {
        at: Date.now(),
        generation: originRound,
        note: feedbacks
          .map((f) => `${f.candidate.title}: ${f.result}${f.note.trim() ? ` (${f.note.trim()})` : ""}`)
          .join("；"),
        items: actions.buildAiFeedbackHistoryItems(feedbacks),
      };

      let hadActiveTestsInSession = false;
      if (originSessionId) {
        let stateBeforeNextRound = inlineTestingRef.current;
        hadActiveTestsInSession = stateBeforeNextRound.items.some(
          (item) =>
            item.aiSessionId === originSessionId && item.status === "testing",
        );
        // 把本轮已提交失败反馈的候选对应测试项标记为 invalid / mistouch，避免旧轮次测试状态仍停留在 testing/tested
        for (const fb of feedbacks) {
          const itemKey = aiCandidateSourceKey(
            originSessionId,
            fb.candidate.id,
            session?.generation ?? 0,
          );
          const matchedItem = stateBeforeNextRound.items.find(
            (item) =>
              item.aiSessionId === originSessionId && item.sourceKey === itemKey,
          );
          if (matchedItem && matchedItem.status !== "valid") {
            const failureStatus: Exclude<InlineTestStatus, "idle" | "testing"> =
              fb.result === "mistouch" || fb.result === "swipe-mistouch"
                ? "mistouch"
                : "invalid";
            stateBeforeNextRound = markInlineTestItemResult(
              stateBeforeNextRound,
              matchedItem.id,
              failureStatus,
              Date.now(),
              fb.note.trim() || undefined,
            );
          }
        }
        const nextState = setAiSessionCandidates(
          stateBeforeNextRound,
          originSessionId,
          finalCandidates,
          Date.now(),
          feedbackEntry,
        );
        actions.commitInlineTestingState(nextState);
        if (hadActiveTestsInSession) {
          void actions.syncInlineTestsToGkd(
            nextState,
            `已进入第 ${originRound + 1} 轮候选并停止上一轮测试`,
          );
        }
      }
      if (requestSeq === aiRequestSeqRef.current) {
        setAiCandidates(finalCandidates);
        setSelectedAiCandidateId(finalCandidates[0]?.id ?? null);
        setAiGeneratedMode(mode);
        setActiveTab("ai");
        actions.showAiTransient(
          autoRepaired
            ? `第 ${originRound + 1} 轮反馈已返回 ${finalCandidates.length} 个候选（已自动验靶返修并重排）`
            : `第 ${originRound + 1} 轮反馈已返回 ${finalCandidates.length} 个候选`,
        );
      } else {
        actions.showAiTransient(
          `后台第 ${originRound + 1} 轮反馈已完成（${finalCandidates.length} 个候选已写入原 session）`,
        );
      }
      logAiRequest(`feedback:done round=${originRound + 1} candidates=${finalCandidates.length}`);
    } catch (cause) {
      const errMsg = formatAiError(cause, originConfig.apiKey);
      if (requestSeq === aiRequestSeqRef.current) {
        actions.setAiErrorMessage(errMsg);
      }
      logAiRequest(`feedback:error ${errMsg}`);
    } finally {
      actions.finishAiOperation();
    }
  }

  return { generateAiRules, sendAiFeedback };
}
