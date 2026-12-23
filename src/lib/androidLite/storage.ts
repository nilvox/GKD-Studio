import type { NodePoint } from "../../types/gkdSnapshot";
import {
  createEmptyInlineRuleTestingState,
  prunePersistentInlineRuleTestingState,
  type InlineAiSession,
  type InlineRuleTestItem,
  type InlineRuleTestingState,
} from "../inlineRuleTesting";
import { readMirroredPref, writeMirroredPref } from "../nativePrefs";

export const INLINE_TESTING_STORAGE_KEY = "gkd-rule-studio-inline-testing";
export const SNAPSHOT_MEMORY_STORAGE_KEY = "gkd-rule-studio-snapshot-memory";

export interface SnapshotWorkspaceMemory {
  point: NodePoint | null;
  nodeId?: number;
  selectedCandidateId: string | null;
}

export function loadInlineTestingState(): InlineRuleTestingState {
  const raw = readMirroredPref(INLINE_TESTING_STORAGE_KEY);
  if (!raw) return createEmptyInlineRuleTestingState();
  try {
    const parsed = JSON.parse(raw) as Partial<InlineRuleTestingState>;
    if (parsed.version !== 1 || !Array.isArray(parsed.items)) {
      return createEmptyInlineRuleTestingState();
    }
    return prunePersistentInlineRuleTestingState({
      version: 1,
      items: parsed.items as InlineRuleTestItem[],
      aiSessions: Array.isArray(parsed.aiSessions)
        ? (parsed.aiSessions as InlineAiSession[]).map((session) => ({
            ...session,
            source:
              session.source === undefined && session.title?.startsWith("外部 AI /")
                ? ("external" as const)
                : session.source,
            generation: session.generation ?? 0,
          }))
        : [],
      updatedAt: parsed.updatedAt,
    });
  } catch {
    return createEmptyInlineRuleTestingState();
  }
}

export function saveInlineTestingState(state: InlineRuleTestingState): void {
  try {
    writeMirroredPref(
      INLINE_TESTING_STORAGE_KEY,
      JSON.stringify(prunePersistentInlineRuleTestingState(state)),
    );
  } catch {
    // localStorage 满或不可用时仅保留当前会话内存态，避免打断界面交互。
  }
}

export function loadSnapshotWorkspaceMemory(): Record<string, SnapshotWorkspaceMemory> {
  try {
    const raw = readMirroredPref(SNAPSHOT_MEMORY_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, SnapshotWorkspaceMemory>;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    return parsed;
  } catch {
    return {};
  }
}

export function saveSnapshotWorkspaceMemory(
  memory: Record<string, SnapshotWorkspaceMemory>,
): void {
  try {
    writeMirroredPref(SNAPSHOT_MEMORY_STORAGE_KEY, JSON.stringify(memory));
  } catch {
    // 存储受限或配额已满时保留当前会话内存态，避免阻断节点选择和规则编辑。
  }
}
