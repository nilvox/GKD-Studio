import { useRef, useState } from "react";
import { DEFAULT_RULE_SETTINGS } from "../../data/ruleSettings";
import { loadCustomScenarios, type CustomScenario } from "../../lib/customScenario";
import type { FlowRuleStep } from "../../types/flowDraft";
import type { ComposeStep } from "../../types/ruleComposer";
import type { RuleSettings, SelectorCandidate, SwipeDraftConfig } from "../../types/ruleDraft";
import type { NodePickResult } from "../../types/gkdSnapshot";

// Rule authoring workspace state owned by AndroidLiteApp.
export function useAndroidWorkspaceState() {
  const [composePanel, setComposePanel] = useState<{ steps: ComposeStep[]; note: string } | null>(null);
  const [pickResult, setPickResult] = useState<NodePickResult | null>(null);
  const [ruleSettings, setRuleSettings] = useState<RuleSettings>(DEFAULT_RULE_SETTINGS);
  const [scenarioId, setScenarioId] = useState("splash");
  const lastClickScenarioIdRef = useRef("splash");
  const lastSwipeScenarioIdRef = useRef<string | null>(null);
  const [aiSwipeDraftOverride, setAiSwipeDraftOverride] = useState<{
    candidateId: string;
    draft: SwipeDraftConfig;
  } | null>(null);
  const [swipeErrorFocusTick, setSwipeErrorFocusTick] = useState(0);
  const [canvasPickIntent, setCanvasPickIntent] = useState<"normal" | "repick" | "addFeature">("normal");
  const [extraFeatureNodeIds, setExtraFeatureNodeIds] = useState<number[]>([]);
  const [customScenarios, setCustomScenarios] = useState<CustomScenario[]>(() => loadCustomScenarios());
  const [customScenarioName, setCustomScenarioName] = useState("");
  const [customScenarioText, setCustomScenarioText] = useState("");
  const [selectedCandidateId, setSelectedCandidateId] = useState<string | null>(null);
  const [candidateEdits, setCandidateEdits] = useState<Record<string, SelectorCandidate[]>>({});
  const [editingCandidate, setEditingCandidate] = useState<{
    context: string; candidate: SelectorCandidate;
  } | null>(null);
  const [editingPreview, setEditingPreview] = useState<SelectorCandidate | null>(null);
  const [selectedAiCandidateId, setSelectedAiCandidateId] = useState<string | null>(null);
  const [workspaceMode, setWorkspaceMode] = useState<"single" | "flow">("single");
  const [flowName, setFlowName] = useState("多步骤规则");
  const [flowDesc, setFlowDesc] = useState("");
  const [flowSteps, setFlowSteps] = useState<FlowRuleStep[]>([]);
  const [activeFlowStepId, setActiveFlowStepId] = useState<string | null>(null);
  const syncQueueRef = useRef<Promise<boolean>>(Promise.resolve(true));

  return {
    composePanel, setComposePanel, pickResult, setPickResult, ruleSettings, setRuleSettings,
    scenarioId, setScenarioId, lastClickScenarioIdRef, lastSwipeScenarioIdRef,
    aiSwipeDraftOverride, setAiSwipeDraftOverride, swipeErrorFocusTick,
    setSwipeErrorFocusTick, canvasPickIntent, setCanvasPickIntent, extraFeatureNodeIds,
    setExtraFeatureNodeIds, customScenarios, setCustomScenarios, customScenarioName,
    setCustomScenarioName, customScenarioText, setCustomScenarioText, selectedCandidateId,
    setSelectedCandidateId, candidateEdits, setCandidateEdits, editingCandidate,
    setEditingCandidate, editingPreview, setEditingPreview, selectedAiCandidateId,
    setSelectedAiCandidateId, workspaceMode, setWorkspaceMode, flowName, setFlowName,
    flowDesc, setFlowDesc, flowSteps, setFlowSteps, activeFlowStepId, setActiveFlowStepId,
    syncQueueRef,
  };
}
