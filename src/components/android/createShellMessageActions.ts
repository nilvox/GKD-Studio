import type { ShellScope } from "./actionScopeTypes";
import { collectConfiguredSecrets } from "../../lib/debugLog";
import { redactSecrets } from "../../lib/secretRedaction";

export function createShellMessageActions(scope: ShellScope) {
  const { MAIN_TRANSIENT_MS, aiConfig, aiMessageTimerRef, aiProfileStore, copiedTimerRef, externalAiMessageTimerRef, mainMessageTimerRef, prolongedMainRef, setAiDebugLogs, setAiMessageState, setCopied, setExternalAiMessage, setMessage } = scope;

function collectAiLogSecrets(extraSecrets?: readonly string[]): string[] {
    const values = [
      ...collectConfiguredSecrets(),
      aiConfig.apiKey,
      ...aiProfileStore.profiles.map((profile) => profile.config.apiKey),
      ...(extraSecrets ?? []),
    ];
    return values
      .map((value) => (typeof value === "string" ? value.trim() : ""))
      .filter((value) => value.length >= 4);
  }

  function appendAiDebugLog(
    line: string,
    extraSecrets?: readonly string[],
  ): void {
    const time = new Date().toLocaleTimeString("zh-CN", { hour12: false });
    const secrets = collectAiLogSecrets(extraSecrets);
    setAiDebugLogs((current) => [
      ...current.slice(-79),
      `[${time}] ${redactSecrets(line, { secrets })}`,
    ]);
  }

  function clearTransientAiMessage(): void {
    if (aiMessageTimerRef.current === null) return;
    window.clearTimeout(aiMessageTimerRef.current);
    aiMessageTimerRef.current = null;
  }

  function clearTransientMainMessage(): void {
    if (mainMessageTimerRef.current === null) return;
    window.clearTimeout(mainMessageTimerRef.current);
    mainMessageTimerRef.current = null;
  }

  function clearTransientExternalAiMessage(): void {
    if (externalAiMessageTimerRef.current === null) return;
    window.clearTimeout(externalAiMessageTimerRef.current);
    externalAiMessageTimerRef.current = null;
  }

  function setPersistentExternalAiMessage(text: string | null): void {
    clearTransientExternalAiMessage();
    setExternalAiMessage(text);
  }

  function clearAllTransientMessages(): void {
    clearTransientAiMessage();
    clearTransientMainMessage();
    clearTransientExternalAiMessage();
  }

  function showMainTransient(text: string): void {
    clearTransientMainMessage();
    prolongedMainRef.current = false;
    setMessage(text);
    mainMessageTimerRef.current = window.setTimeout(() => {
      mainMessageTimerRef.current = null;
      setMessage(null);
    }, MAIN_TRANSIENT_MS);
  }

  function prolongMainMessage(): void {
    if (mainMessageTimerRef.current === null) return;
    if (prolongedMainRef.current) return;
    prolongedMainRef.current = true;
    window.clearTimeout(mainMessageTimerRef.current);
    mainMessageTimerRef.current = window.setTimeout(() => {
      mainMessageTimerRef.current = null;
      setMessage(null);
    }, MAIN_TRANSIENT_MS);
  }

  function dismissMainMessage(): void {
    clearTransientMainMessage();
    prolongedMainRef.current = false;
    setMessage(null);
  }

  function clearAiMessage(): void {
    clearTransientAiMessage();
    setAiMessageState(null);
  }

  function setAiErrorMessage(text: string): void {
    clearTransientAiMessage();
    setAiMessageState({ text, isError: true });
  }

  function setAiNoticeMessage(text: string): void {
    clearTransientAiMessage();
    setAiMessageState({ text, isError: false });
  }

  function showAiTransient(text: string): void {
    clearTransientAiMessage();
    setAiMessageState({ text, isError: false });
    aiMessageTimerRef.current = window.setTimeout(() => {
      aiMessageTimerRef.current = null;
      setAiMessageState(null);
    }, MAIN_TRANSIENT_MS);
  }

  function showExternalAiTransient(text: string): void {
    clearTransientExternalAiMessage();
    setExternalAiMessage(text);
    externalAiMessageTimerRef.current = window.setTimeout(() => {
      externalAiMessageTimerRef.current = null;
      setExternalAiMessage(null);
    }, MAIN_TRANSIENT_MS);
  }

  function markCopied(
    kind: "scene" | "rule" | "draft" | "flowDraft" | "flowPrompt",
  ) {
    if (copiedTimerRef.current !== null) {
      window.clearTimeout(copiedTimerRef.current);
    }
    setCopied(kind);
    copiedTimerRef.current = window.setTimeout(() => {
      copiedTimerRef.current = null;
      setCopied(null);
    }, 1300);
  }

  return {
    collectAiLogSecrets,
    appendAiDebugLog,
    clearTransientAiMessage,
    clearTransientMainMessage,
    clearTransientExternalAiMessage,
    setPersistentExternalAiMessage,
    clearAllTransientMessages,
    showMainTransient,
    prolongMainMessage,
    dismissMainMessage,
    clearAiMessage,
    setAiErrorMessage,
    setAiNoticeMessage,
    showAiTransient,
    showExternalAiTransient,
    markCopied,
  };
}
