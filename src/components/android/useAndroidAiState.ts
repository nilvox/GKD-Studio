import { useRef, useState } from "react";
import {
  loadAiProfileStore,
  loadAiConfig,
  loadConnectionStatus,
  type AiConnectionStatus,
  type AiModelConfig,
  type AiModelProfileStore,
  type AiRuleCandidate,
} from "../../lib/aiModel";
import type { InlineRuleTestingState } from "../../lib/inlineRuleTesting";
import { loadInlineTestingState } from "../../lib/androidLite/storage";
import { createEmptyTestSubscription, type TestSubscriptionDraft } from "../../lib/testSubscription";
import type { LibraryTest } from "../../types/subscriptionLibrary";
import type { AndroidAiConfigDialogHandle } from "../AndroidAiConfigDialog";
import type { AiOperation, AiUiMessage } from "../AndroidAiShared";

// AI, inline-testing and library state owned by AndroidLiteApp.
export function useAndroidAiState() {
  const [libraryTests, setLibraryTests] = useState<LibraryTest[]>([]);
  const libraryTestRef = useRef<LibraryTest | null>(null);
  const [testSubscription, setTestSubscription] = useState<TestSubscriptionDraft>(createEmptyTestSubscription);
  const [inlineTesting, setInlineTesting] = useState<InlineRuleTestingState>(loadInlineTestingState);
  const inlineTestingRef = useRef(inlineTesting);
  const [aiProfileStore, setAiProfileStore] = useState<AiModelProfileStore>(loadAiProfileStore);
  const [aiConfig, setAiConfig] = useState<AiModelConfig>(loadAiConfig);
  const [aiConfigOpen, setAiConfigOpen] = useState(false);
  const [aiModelPickerOpen, setAiModelPickerOpen] = useState(false);
  const aiConfigDialogRef = useRef<AndroidAiConfigDialogHandle | null>(null);
  const [aiConnectionStatus, setAiConnectionStatus] = useState<AiConnectionStatus>(loadConnectionStatus);
  const [aiCandidates, setAiCandidates] = useState<AiRuleCandidate[]>([]);
  const [activeAiSessionId, setActiveAiSessionId] = useState<string | null>(
    () => loadInlineTestingState().aiSessions[0]?.id ?? null,
  );
  const [aiPendingCount, setAiPendingCount] = useState(0);
  const [aiOperation, setAiOperation] = useState<AiOperation>(null);
  const [aiRequestStartedAt, setAiRequestStartedAt] = useState<number | null>(null);
  const [aiElapsedSeconds, setAiElapsedSeconds] = useState(0);
  const [aiMessage, setAiMessageState] = useState<AiUiMessage | null>(null);
  const [externalAiMessage, setExternalAiMessage] = useState<string | null>(null);
  const [externalAiStaticFailurePrompt, setExternalAiStaticFailurePrompt] = useState<string | null>(null);
  const [aiPasteText, setAiPasteText] = useState("");
  const [aiGeneratedMode, setAiGeneratedMode] = useState<"single" | "flow" | null>(null);
  const [externalAiCandidates, setExternalAiCandidates] = useState<AiRuleCandidate[]>([]);
  const [externalAiMode, setExternalAiMode] = useState<"single" | "flow" | null>(null);
  const [externalAiSessionId, setExternalAiSessionId] = useState<string | null>(null);
  const [aiDebugLogs, setAiDebugLogs] = useState<string[]>([]);
  const [aiSessionManagerOpen, setAiSessionManagerOpen] = useState(false);
  const [inlineSyncError, setInlineSyncError] = useState<string | null>(null);
  const [importingItemIds, setImportingItemIds] = useState<Set<string>>(() => new Set());
  const importingItemIdsRef = useRef<Set<string>>(new Set());
  const aiRequestSeqRef = useRef(0);

  return {
    libraryTests, setLibraryTests, libraryTestRef, testSubscription, setTestSubscription,
    inlineTesting, setInlineTesting, inlineTestingRef, aiProfileStore, setAiProfileStore,
    aiConfig, setAiConfig, aiConfigOpen, setAiConfigOpen, aiModelPickerOpen,
    setAiModelPickerOpen, aiConfigDialogRef, aiConnectionStatus, setAiConnectionStatus,
    aiCandidates, setAiCandidates, activeAiSessionId, setActiveAiSessionId,
    aiPendingCount, setAiPendingCount, aiOperation, setAiOperation, aiRequestStartedAt,
    setAiRequestStartedAt, aiElapsedSeconds, setAiElapsedSeconds, aiMessage, setAiMessageState,
    externalAiMessage, setExternalAiMessage, externalAiStaticFailurePrompt,
    setExternalAiStaticFailurePrompt, aiPasteText, setAiPasteText, aiGeneratedMode,
    setAiGeneratedMode, externalAiCandidates, setExternalAiCandidates, externalAiMode,
    setExternalAiMode, externalAiSessionId, setExternalAiSessionId, aiDebugLogs,
    setAiDebugLogs, aiSessionManagerOpen, setAiSessionManagerOpen, inlineSyncError,
    setInlineSyncError, importingItemIds, setImportingItemIds, importingItemIdsRef,
    aiRequestSeqRef,
  };
}
