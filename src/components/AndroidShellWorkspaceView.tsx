import { ChevronLeft, Copy, Layers, ListChecks } from "lucide-react";
import { copyTextToClipboard } from "../lib/clipboard";
import { controlKeyForPick } from "../lib/androidLite/snapshot";
import { nodeLabel } from "../types/gkdSnapshot";
import { ScreenshotCanvas } from "./ScreenshotCanvas";
import { SwipeTrajectoryBar } from "./SwipeTrajectoryBar";
import { RulePreviewPanel } from "./RulePreviewPanel";
import { NodeSelectionPanel } from "./NodeSelectionPanel";
import { ConditionEditor } from "./ConditionEditor";
import { NodeInspectorBar } from "./NodeInspectorBar";
import { AndroidAiPanel } from "./AndroidAiPanel";
import { ARCHIVED_RELEASE_UI } from "../lib/androidLite/uiConstants";
import { AndroidWorkspaceTabs } from "./android/WorkspaceTabs";
import { AndroidFlowCanvasNav, AndroidFlowStepRail } from "./android/FlowWorkspace";
import { AndroidScenePanel } from "./android/ScenePanel";
import { AndroidPromptPanel } from "./android/PromptPanel";
import { AndroidFlowEditor } from "./android/FlowEditor";
import { CandidateSummary } from "./android/CandidateSummary";
import type { AndroidLiteActions } from "./android/actionContracts";
import type { AndroidShellViewProps } from "./android/shellViewProps";

type ShellSectionProps = Pick<AndroidShellViewProps, "actionMode" | "activeAiSession" | "activeFlowSnapshotIndex" | "activeFlowStep" | "activeFlowStepId" | "activeRuleDraft" | "activeRuleValidation" | "activeSelectedSnapshotIndex" | "activeSwipeArg" | "activeSwipeDraft" | "activeTab" | "activeTestingCount" | "activeTriggerNode" | "aiCandidates" | "aiConfig" | "aiElapsedSeconds" | "aiGeneratedMode" | "aiLoading" | "aiMessage" | "aiOperation" | "aiPasteText" | "aiSwipeCandidate" | "aiValidation" | "canGenerateAiRules" | "candidateContext" | "candidates" | "canvasPickIntent" | "copied" | "currentEditorCandidate" | "customScenarioEditorOpen" | "customScenarioName" | "customScenarioText" | "customScenarios" | "effectiveRuleSettings" | "effectiveScenarioId" | "externalAiCandidates" | "externalAiMessage" | "externalAiMode" | "externalAiSession" | "externalAiStaticFailurePrompt" | "extraFeatureChipItems" | "extraFeatureNodes" | "flowCanvasSnapshots" | "flowDesc" | "flowDraft" | "flowName" | "flowPreparing" | "flowPreview" | "flowSteps" | "importingItemIds" | "inlineTesting" | "loading" | "message" | "pickResult" | "selectedAiCandidateId" | "selectedCandidate" | "selectedSnapshotList" | "setActiveTab" | "setAiPasteText" | "setAiSessionManagerOpen" | "setCandidateDrawerOpen" | "setCandidateEdits" | "setCanvasPickIntent" | "setCustomScenarioName" | "setCustomScenarioText" | "setEditingCandidate" | "setEditingPreview" | "setExternalAiStaticFailurePrompt" | "setFlowDesc" | "setFlowName" | "setMessage" | "setNodeTreeOpen" | "setSelectedAiCandidateId" | "setSelectedCandidateId" | "setTestPageOpen" | "setWorkspaceMode" | "showSwipeUi" | "snapshot" | "swipeErrorFocusTick" | "swipeEvaluation" | "swipeGuardrailRule" | "swipeTriggerSummary" | "testSubscription" | "visibleAiSessions" | "workspaceMode" | "workspaceNodeStats"> & {
  actions: Pick<AndroidLiteActions, "addAiCandidateToTestZone" | "addCurrentSnapshotToFlow" | "addExternalAiCandidateToTestZone" | "backHome" | "copyAiFeedbackPrompt" | "copyCurrentSwipeRule" | "copyFlowDraft" | "copyFlowPrompt" | "copyRulePrompt" | "copyScenePrompt" | "createNewAiSession" | "deleteCustomScenario" | "endInlineTest" | "generateAiRules" | "handleAiCandidateSelect" | "handleCandidateSelect" | "handlePointSelected" | "handleRemoveExtraFeature" | "handleRestoreAiSwipe" | "handleStepScenarioChange" | "handleSwipeDraftChange" | "handleSwipePixelsChange" | "importCustomScenario" | "importInlineItem" | "importPastedAiResult" | "markInlineTestResult" | "openComposePanel" | "removeFlowStep" | "reorderFlowStep" | "selectAdjacentFlowSnapshot" | "selectAdjacentSingleSnapshot" | "selectFlowStep" | "selectScenario" | "sendAiFeedback" | "showExternalAiTransient" | "startCandidateInlineTest" | "startFlowInlineTest" | "switchActionMode" | "switchToFlowMode" | "syncActiveFlowStep" | "updateFlowStep" | "validateCurrentSwipeDraftBeforeAction" | "validateSwipeDraftForApp">;
};

export function AndroidShellWorkspaceView(props: ShellSectionProps) {
  const { actionMode, activeAiSession, activeFlowSnapshotIndex, activeFlowStep, activeFlowStepId, activeRuleDraft, activeRuleValidation, activeSelectedSnapshotIndex, activeSwipeArg, activeSwipeDraft, activeTab, activeTestingCount, activeTriggerNode, aiCandidates, aiConfig, aiElapsedSeconds, aiGeneratedMode, aiLoading, aiMessage, aiOperation, aiPasteText, aiSwipeCandidate, aiValidation, canGenerateAiRules, candidateContext, candidates, canvasPickIntent, copied, currentEditorCandidate, customScenarioEditorOpen, customScenarioName, customScenarioText, customScenarios, effectiveRuleSettings, effectiveScenarioId, externalAiCandidates, externalAiMessage, externalAiMode, externalAiSession, externalAiStaticFailurePrompt, extraFeatureChipItems, extraFeatureNodes, flowCanvasSnapshots, flowDesc, flowDraft, flowName, flowPreparing, flowPreview, flowSteps, importingItemIds, inlineTesting, pickResult, selectedAiCandidateId, selectedCandidate, selectedSnapshotList, setActiveTab, setAiPasteText, setAiSessionManagerOpen, setCandidateDrawerOpen, setCandidateEdits, setCanvasPickIntent, setCustomScenarioName, setCustomScenarioText, setEditingCandidate, setEditingPreview, setExternalAiStaticFailurePrompt, setFlowDesc, setFlowName, setMessage, setNodeTreeOpen, setSelectedAiCandidateId, setSelectedCandidateId, setTestPageOpen, setWorkspaceMode, showSwipeUi, snapshot, swipeErrorFocusTick, swipeEvaluation, swipeGuardrailRule, swipeTriggerSummary, testSubscription, visibleAiSessions, workspaceMode, workspaceNodeStats } = props;
  const { addAiCandidateToTestZone, addCurrentSnapshotToFlow, addExternalAiCandidateToTestZone, backHome, copyAiFeedbackPrompt, copyCurrentSwipeRule, copyFlowDraft, copyFlowPrompt, copyRulePrompt, copyScenePrompt, createNewAiSession, deleteCustomScenario, endInlineTest, generateAiRules, handleAiCandidateSelect, handleCandidateSelect, handlePointSelected, handleRemoveExtraFeature, handleRestoreAiSwipe, handleStepScenarioChange, handleSwipeDraftChange, handleSwipePixelsChange, importCustomScenario, importInlineItem, importPastedAiResult, markInlineTestResult, openComposePanel, removeFlowStep, reorderFlowStep, selectAdjacentFlowSnapshot, selectAdjacentSingleSnapshot, selectFlowStep, selectScenario, sendAiFeedback, showExternalAiTransient, startCandidateInlineTest, startFlowInlineTest, switchActionMode, switchToFlowMode, syncActiveFlowStep, updateFlowStep, validateCurrentSwipeDraftBeforeAction, validateSwipeDraftForApp } = props.actions;

  return (
    <>
      <section className="android-workspace-stage">
        <div className="android-workspace-meta">
          <button
            aria-label="返回快照列表"
            className="android-icon-button gkd-ws-back-btn"
            title="返回快照列表"
            type="button"
            onClick={backHome}
          >
            <ChevronLeft size={20} />
          </button>
          <div className="android-workspace-title">
            <strong>{snapshot?.appInfo?.name ?? snapshot?.appId ?? "未加载快照"}</strong>
            {workspaceNodeStats ? (
              <small className="android-workspace-node-stats">
                {workspaceNodeStats.total} 节点 · {workspaceNodeStats.clickable} 可点
                {workspaceNodeStats.missingAttr > 0
                  ? ` · ${workspaceNodeStats.missingAttr} 缺失属性`
                  : ""}
              </small>
            ) : null}
          </div>
          <div className="gkd-ws-meta-actions">
            <button
              aria-label="当前测试"
              className={[
                "android-button",
                "android-test-manager-button",
                activeTestingCount > 0 ? "android-button-primary" : "",
              ]
                .filter(Boolean)
                .join(" ")}
              type="button"
              onClick={() => setTestPageOpen(true)}
            >
              <ListChecks size={15} />
              <span>
                {activeTestingCount > 0
                  ? `测试中 ${activeTestingCount}`
                  : inlineTesting.items.length > 0
                    ? `测试 (${inlineTesting.items.length})`
                    : "当前测试"}
              </span>
            </button>
            <div className="mode-switch android-workspace-mode-switch">
              <button
                className={workspaceMode === "single" ? "mode-switch-active" : ""}
                disabled={aiLoading}
                type="button"
                onClick={() => setWorkspaceMode("single")}
              >
                单步
              </button>
              <button
                className={workspaceMode === "flow" ? "mode-switch-active" : ""}
                disabled={flowPreparing || aiLoading}
                type="button"
                onClick={() => void switchToFlowMode()}
              >
                {flowPreparing ? "载入" : "多步"}
              </button>
            </div>
          </div>
        </div>
        <div className="gkd-action-mode-row">
          <div
            aria-label="动作模式"
            className="mode-switch gkd-action-mode-switch"
            role="group"
          >
            <button
              aria-pressed={actionMode === "click"}
              className={actionMode === "click" ? "mode-switch-active" : ""}
              type="button"
              onClick={() => switchActionMode("click")}
            >
              点击
            </button>
            <button
              aria-pressed={actionMode === "swipe"}
              className={actionMode === "swipe" ? "mode-switch-active" : ""}
              type="button"
              onClick={() => switchActionMode("swipe")}
            >
              滑动
            </button>
          </div>
        </div>
        {snapshot ? (
          <>
            {workspaceMode === "flow" && (
              <>
                <AndroidFlowCanvasNav
                  activeSnapshotIndex={activeFlowSnapshotIndex}
                  snapshotCount={flowCanvasSnapshots.length}
                  onPrevious={() => void selectAdjacentFlowSnapshot(-1)}
                  onNext={() => void selectAdjacentFlowSnapshot(1)}
                />
              </>
            )}
            {workspaceMode === "single" && selectedSnapshotList.length > 1 && (
              <AndroidFlowCanvasNav
                activeSnapshotIndex={activeSelectedSnapshotIndex}
                snapshotCount={selectedSnapshotList.length}
                onPrevious={() => void selectAdjacentSingleSnapshot(-1)}
                onNext={() => void selectAdjacentSingleSnapshot(1)}
              />
            )}
            <div className="gkd-ws-canvas-wrap">
              <ScreenshotCanvas
                extraFeatureNodes={extraFeatureNodes}
                interactionMode="dragMagnifier"
                magnifierForceReady={canvasPickIntent !== "normal"}
                magnifierPickDisabled={
                  showSwipeUi &&
                  Boolean(activeTriggerNode) &&
                  canvasPickIntent === "normal"
                }
                pickResult={pickResult}
                selectedCandidate={selectedCandidate && activeRuleValidation
                  ? { ...selectedCandidate, validation: activeRuleValidation } : null}
                aiValidation={activeRuleValidation ?? aiValidation}
                snapshot={snapshot}
                swipeOverlay={
                  showSwipeUi &&
                  activeSwipeArg &&
                  (activeTriggerNode || aiSwipeCandidate)
                    ? {
                        swipeArg: activeSwipeArg,
                        triggerNode: activeTriggerNode,
                        editable: true,
                        onChangePixels: handleSwipePixelsChange,
                      }
                    : null
                }
                onPointSelected={handlePointSelected}
              />
              <div aria-hidden="true" className="gkd-stage-legend">
                <span className="gkd-legend-pill">
                  <span className="gkd-legend-dot is-picked" />
                  选点
                </span>
                <span className="gkd-legend-pill">
                  <span className="gkd-legend-dot is-hit" />
                  {showSwipeUi ? "触发节点" : "命中"}
                </span>
                <span className="gkd-legend-pill">
                  <span className="gkd-legend-dot is-support" />
                  支持
                </span>
                {showSwipeUi &&
                  swipeEvaluation &&
                  activeSwipeArg &&
                  !swipeEvaluation.isPressOnly &&
                  (activeTriggerNode || aiSwipeCandidate) && (
                    <>
                      <span className="gkd-legend-pill">
                        <span className="gkd-legend-dot is-swipe-start" />
                        起点
                      </span>
                      <span className="gkd-legend-pill">
                        <span className="gkd-legend-dot is-swipe-end" />
                        终点（{activeSwipeArg.duration}ms）
                      </span>
                    </>
                  )}
              </div>
            </div>
            {!showSwipeUi && snapshot && pickResult && (
              <NodeInspectorBar
                pickResult={pickResult}
                snapshot={snapshot}
                onOpenTree={() => setNodeTreeOpen(true)}
                onSelectNode={(node) => handlePointSelected(pickResult.point, node)}
              />
            )}
            {showSwipeUi ? (
              <SwipeTrajectoryBar
                addFeatureArmed={canvasPickIntent === "addFeature"}
                aiCandidate={aiSwipeCandidate}
                draft={activeSwipeDraft}
                extraFeatures={extraFeatureChipItems}
                focusErrorTrigger={swipeErrorFocusTick}
                guardrailRule={swipeGuardrailRule}
                readOnlyPressOnly={Boolean(swipeEvaluation?.isPressOnly)}
                repickArmed={canvasPickIntent === "repick"}
                snapshot={snapshot}
                triggerNode={activeTriggerNode}
                triggerSummary={swipeTriggerSummary}
                onDraftChange={handleSwipeDraftChange}
                onRemoveExtraFeature={handleRemoveExtraFeature}
                onToggleAddFeature={() =>
                  setCanvasPickIntent((current) =>
                    current === "addFeature" ? "normal" : "addFeature",
                  )
                }
                onToggleRepick={() =>
                  setCanvasPickIntent((current) =>
                    current === "repick" ? "normal" : "repick",
                  )
                }
                onRestoreAiSwipe={
                  aiSwipeCandidate
                    ? () => handleRestoreAiSwipe(aiSwipeCandidate.id)
                    : undefined
                }
                onCopyRule={() => void copyCurrentSwipeRule()}
                copyRuleDisabled={!activeRuleDraft || !activeSwipeArg || !swipeEvaluation?.inBounds}
              />
            ) : (
              pickResult && (
                <section className="gkd-feature-bar" aria-label="目标与联合特征">
                  <div className="gkd-feature-bar-row">
                    <span className="gkd-feature-bar-label">
                      {canvasPickIntent === "addFeature"
                        ? "添加补充特征：在截图上拖动放大镜选另一个特征节点"
                        : `主目标：${nodeLabel(pickResult.pickedNode)}`}
                    </span>
                    <button
                      aria-pressed={canvasPickIntent === "addFeature"}
                      className={`swipe-repick-btn ${
                        canvasPickIntent === "addFeature" ? "is-active" : ""
                      }`}
                      disabled={
                        canvasPickIntent !== "addFeature" &&
                        extraFeatureChipItems.length >= 4
                      }
                      type="button"
                      onClick={() =>
                        setCanvasPickIntent((current) =>
                          current === "addFeature" ? "normal" : "addFeature",
                        )
                      }
                    >
                      {canvasPickIntent === "addFeature" ? "取消加特征" : "+ 加特征"}
                    </button>
                  </div>
                  {extraFeatureChipItems.length > 0 && (
                    <div className="gkd-feature-chips" aria-label="补充特征节点">
                      {extraFeatureChipItems.map((item, idx) => (
                        <span key={item.id} className="gkd-feature-chip">
                          <span>
                            特征 {idx + 2}：{item.label}
                          </span>
                          <button
                            aria-label={`移除特征 ${item.label}`}
                            className="gkd-feature-chip-remove"
                            type="button"
                            onClick={() => handleRemoveExtraFeature(item.id)}
                          >
                            ×
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </section>
              )
            )}
            {ARCHIVED_RELEASE_UI.nodeSelectionPanel && <NodeSelectionPanel
              snapshot={snapshot}
              pickResult={pickResult}
              clickNodes={activeRuleValidation?.clickNodes ?? []}
              onChooseSnapshot={backHome}
              onSelectNode={(node) => handlePointSelected(
                pickResult?.point ?? {
                  x: (node.attr.left + node.attr.right) / 2,
                  y: (node.attr.top + node.attr.bottom) / 2,
                },
                node,
              )}
            />}
            {ARCHIVED_RELEASE_UI.ruleSnapshotPanel &&
              activeRuleDraft &&
              activeRuleValidation &&
              <RulePreviewPanel
                app={activeRuleDraft} snapshot={snapshot} validation={activeRuleValidation}
              />}
            {workspaceMode === "flow" && (
              <AndroidFlowStepRail
                activeStepId={activeFlowStepId}
                steps={flowSteps}
                onAddCurrentStep={addCurrentSnapshotToFlow}
                onReorderStep={reorderFlowStep}
                onSelectStep={selectFlowStep}
              />
            )}
          </>
        ) : (
          <div className="android-empty">未选择快照</div>
        )}
      </section>

      <AndroidWorkspaceTabs
        activeTab={activeTab}
        flowMode={workspaceMode === "flow"}
        onChange={setActiveTab}
      />

      <section className="android-card android-tab-panel">
        {activeTab === "scene" && (
          <AndroidScenePanel
            actionMode={actionMode}
            copied={copied}
            customScenarioEditorOpen={customScenarioEditorOpen}
            customScenarioName={customScenarioName}
            customScenarioText={customScenarioText}
            customScenarios={customScenarios}
            ruleSettings={effectiveRuleSettings}
            scenarioId={effectiveScenarioId}
            onCopyScenePrompt={() => void copyScenePrompt()}
            onCustomScenarioNameChange={setCustomScenarioName}
            onCustomScenarioTextChange={setCustomScenarioText}
            onImportCustomScenario={importCustomScenario}
            onDeleteCustomScenario={deleteCustomScenario}
            onScenarioChange={selectScenario}
          />
        )}
        {activeTab === "candidates" && (
          <div className="android-tab-content">
            <div className="gkd-candidates-head">
              <div className="android-section-title">
                <h2>候选 selector</h2>
              </div>
              <div className="gkd-candidates-actions">
                {selectedCandidate && (
                  <button
                    className="android-button gkd-compose-btn"
                    type="button"
                    onClick={() => openComposePanel(selectedCandidate)}
                  >
                    <Copy size={14} />
                    <span>组装并复制</span>
                  </button>
                )}
                {candidates.length > 0 && (
                  <button
                    className="android-button gkd-all-candidates-btn"
                    type="button"
                    onClick={() => setCandidateDrawerOpen(true)}
                  >
                    <Layers size={14} />
                    <span>查看全部候选 ({candidates.length})</span>
                  </button>
                )}
              </div>
            </div>
            {ARCHIVED_RELEASE_UI.locatorEditor &&
              snapshot &&
              currentEditorCandidate &&
              <ConditionEditor
                snapshot={snapshot} candidate={currentEditorCandidate}
                onPreview={setEditingPreview}
                onCancel={() => { setEditingCandidate(null); setEditingPreview(null); }}
                onApply={(candidate) => {
                  const nextCandidates = [candidate, ...candidates.filter((item) => item.id !== candidate.id)];
                  setCandidateEdits((current) => ({ ...current, [candidateContext]: [candidate,
                    ...(current[candidateContext] ?? []).filter((item) => item.id !== candidate.id)] }));
                  setSelectedCandidateId(candidate.id);
                  setSelectedAiCandidateId(null);
                  setEditingCandidate(null);
                  setEditingPreview(null);
                  syncActiveFlowStep({ candidates: nextCandidates, selectedCandidate: candidate });
                }}
              />}
            <CandidateSummary
              candidates={candidates}
              importingItemIds={importingItemIds}
              inlineTesting={inlineTesting}
              mode={workspaceMode}
              snapshot={snapshot}
              snapshotId={snapshot?.id}
              controlKey={controlKeyForPick(snapshot, pickResult)}
              selectedId={selectedCandidate?.id ?? null}
              testSubscription={testSubscription}
              onEndTest={endInlineTest}
              onImport={(item) => void importInlineItem(item)}
              onMarkTest={markInlineTestResult}
              onSelect={handleCandidateSelect}
              onStartTest={(candidate) => void startCandidateInlineTest(candidate)}
              onBeforeCopyDraft={(app) =>
                validateCurrentSwipeDraftBeforeAction(setMessage) &&
                validateSwipeDraftForApp(app, snapshot, activeTriggerNode, setMessage)
              }
              onEdit={(candidate) => {
                handleCandidateSelect(candidate);
                setEditingPreview(candidate);
                setEditingCandidate({ context: candidateContext, candidate });
              }}
            />
          </div>
        )}
        {activeTab === "prompt" && (
          <AndroidPromptPanel
            aiPasteText={aiPasteText}
            copied={copied}
            externalAiCandidates={externalAiCandidates}
            externalAiMode={externalAiMode}
            externalAiSession={externalAiSession}
            importingItemIds={importingItemIds}
            inlineTesting={inlineTesting}
            loading={aiLoading}
            message={externalAiMessage}
            staticFailurePrompt={externalAiStaticFailurePrompt}
            onDismissStaticFailurePrompt={() => setExternalAiStaticFailurePrompt(null)}
            onCopyStaticFailurePrompt={async () => {
              if (externalAiStaticFailurePrompt) {
                await copyTextToClipboard(externalAiStaticFailurePrompt);
                showExternalAiTransient("已复制静态失败诊断提示词，可直接贴回外部 AI");
              }
            }}
            snapshot={snapshot}
            pickResult={pickResult}
            selectedAiCandidateId={selectedAiCandidateId}
            testSubscription={testSubscription}
            workspaceMode={workspaceMode}
            onAddExternalCandidate={addExternalAiCandidateToTestZone}
            onCopyExternalFeedback={(feedbacks) =>
              void copyAiFeedbackPrompt(feedbacks, externalAiMode)
            }
            onCopyFlowPrompt={() => void copyFlowPrompt()}
            onCopyRulePrompt={() => void copyRulePrompt()}
            onEndCandidateTest={endInlineTest}
            onImportCandidate={(item) => void importInlineItem(item)}
            onImportPastedAiResult={importPastedAiResult}
            onMarkCandidate={markInlineTestResult}
            onPasteAiTextChange={setAiPasteText}
            onSelectAiCandidate={handleAiCandidateSelect}
            onRestoreSwipeCandidate={handleRestoreAiSwipe}
          />
        )}
        {activeTab === "steps" && workspaceMode === "flow" && (
          <AndroidFlowEditor
            activeStep={activeFlowStep}
            activeStepId={activeFlowStepId}
            copied={copied}
            customScenarios={customScenarios}
            flowDesc={flowDesc}
            flowDraft={flowDraft}
            flowName={flowName}
            flowPreview={flowPreview}
            importingItemIds={importingItemIds}
            inlineTesting={inlineTesting}
            snapshot={snapshot}
            steps={flowSteps}
            testSubscription={testSubscription}
            onAddFlowToTestZone={() => void startFlowInlineTest()}
            onCopyFlowDraft={() => void copyFlowDraft()}
            onEndFlowTest={endInlineTest}
            onFlowDescChange={setFlowDesc}
            onFlowNameChange={setFlowName}
            onImportFlowTest={(item) => void importInlineItem(item)}
            onMarkFlowTest={markInlineTestResult}
            onRemoveStep={removeFlowStep}
            onSelectStep={selectFlowStep}
            onStepScenarioChange={handleStepScenarioChange}
            onUpdateStep={updateFlowStep}
          />
        )}
        {activeTab === "ai" && (
            <AndroidAiPanel
              candidates={aiCandidates}
            config={aiConfig}
            generatedMode={aiGeneratedMode}
            elapsedSeconds={aiElapsedSeconds}
            canGenerate={canGenerateAiRules}
            importingItemIds={importingItemIds}
            inlineTesting={inlineTesting}
            loading={aiLoading}
            message={aiMessage}
            operation={aiOperation}
            selectedAiCandidateId={selectedAiCandidateId}
            session={activeAiSession}
            sessionCount={visibleAiSessions.length}
            snapshot={snapshot}
            testSubscription={testSubscription}
            workspaceMode={workspaceMode}
            onAddCandidate={addAiCandidateToTestZone}
            onGenerate={() => void generateAiRules()}
            onNewSession={createNewAiSession}
            onOpenSessions={() => setAiSessionManagerOpen(true)}
            onImportCandidate={(item) => void importInlineItem(item)}
            onMarkCandidate={markInlineTestResult}
            onEndCandidateTest={endInlineTest}
            onSelectAiCandidate={handleAiCandidateSelect}
            onRestoreSwipeCandidate={handleRestoreAiSwipe}
            onSendFeedback={(feedbacks) => void sendAiFeedback(feedbacks)}
          />
        )}
      </section>
    </>
  );
}
