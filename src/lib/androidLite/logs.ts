import { redactSecrets } from "../secretRedaction";

export function formatRedactedAiLogText(
  aiRequestLogs: readonly string[],
  secrets?: readonly string[],
): string {
  return redactSecrets(aiRequestLogs.join("\n"), { secrets });
}
