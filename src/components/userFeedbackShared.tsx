/** Split from UserFeedbackPanel.tsx — behavior preserved; public API is re-exported by ./UserFeedbackPanel. */
import type { GkdTargetChannel } from "../lib/gkdTarget";
import type { ParsedGkdSnapshot } from "../types/gkdSnapshot";

export interface Props {
  snapshot: ParsedGkdSnapshot | null;
  snapshotOptions?: Array<{ id: number; label: string }>;
  selectedSnapshotId?: number | null;
  snapshotLoading?: boolean;
  snapshotError?: string;
  ruleText: string;
  errors: string;
  page: string;
  gkdVersion?: string;
  gkdChannel?: GkdTargetChannel | "";
  secrets: string[];
  onSnapshotSelect?: (id: number | null) => void;
  onClose: () => void;
}

export function encodeText(value: string): string {
  const bytes = new TextEncoder().encode(value);
  return encodeBytes(bytes);
}

export function encodeBytes(bytes: Uint8Array): string {
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += 8192) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 8192));
  }
  return btoa(binary);
}

export function decodeText(value: string): string {
  return new TextDecoder().decode(Uint8Array.from(atob(value), (char) => char.charCodeAt(0)));
}

export const MAX_RULES_FILE_BYTES = 512 * 1024;

export const MAX_DIAGNOSTIC_FILE_BYTES = 8 * 1024 * 1024;

export const RULE_FILE_ACCEPT = ".json,.json5,.txt,application/json,text/plain";

export const DIAGNOSTIC_FILE_ACCEPT = ".zip,application/zip,application/x-zip-compressed";

export const MASK_MIN_DRAG_SCREEN_PX = 6;

export const MASK_HISTORY_BASE = "gkdFeedbackMaskEditorBase";

export function fileName(value: string): string {
  return value.replace(/[\\/]/g, "_").trim().slice(0, 255);
}

export function gkdChannelLabel(channel: GkdTargetChannel | ""): string {
  if (channel === "beta") return "测试版";
  if (channel === "stable") return "正式版";
  return "未确认";
}
