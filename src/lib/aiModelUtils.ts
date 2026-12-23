/** Split from aiModel.ts — preserve behavior; public exports are re-exported by ../aiModel. */


export function firstNonEmptyString(...values: unknown[]): string {
  for (const value of values) {
    if (typeof value === "string" && value.trim()) return value;
  }
  return "";
}

export function firstFiniteNumber(...values: unknown[]): number | undefined {
  for (const value of values) {
    if (typeof value === "number" && Number.isFinite(value)) return value;
  }
  return undefined;
}

export function summarizeTextForLog(text: string): string {
  const compact = text.replace(/\s+/g, " ").trim();
  if (compact.length <= 420) return compact || "<empty>";
  return `${compact.slice(0, 240)} ... ${compact.slice(-160)}`;
}

export function summarizeAiResponseShape(response: unknown): string {
  if (!isRecord(response)) return "shape=non-object";
  const keys = Object.keys(response).slice(0, 12).join(",");
  const choice = Array.isArray(response.choices) ? response.choices[0] : null;
  const choiceKeys = isRecord(choice) ? Object.keys(choice).slice(0, 12).join(",") : "-";
  const message = isRecord(choice) && isRecord(choice.message) ? choice.message : null;
  const messageKeys = message ? Object.keys(message).slice(0, 12).join(",") : "-";
  const finishReason = isRecord(choice) ? firstNonEmptyString(choice.finish_reason) || "-" : "-";
  const contentValue = message ? message.content : undefined;
  const reasoningValue = message ? message.reasoning_content : undefined;
  const contentLength = typeof contentValue === "string" ? contentValue.length : "-";
  const reasoningLength =
    typeof reasoningValue === "string" ? reasoningValue.length : "-";
  const messagePreview =
    typeof contentValue === "string" && contentValue.trim()
      ? ` content=${summarizeTextForLog(contentValue)}`
      : "";
  return `keys=${keys || "-"} choiceKeys=${choiceKeys} messageKeys=${messageKeys} finish=${finishReason} contentLen=${contentLength} reasoningLen=${reasoningLength}${messagePreview}`;
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
