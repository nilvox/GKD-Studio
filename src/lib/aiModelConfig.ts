/** Split from aiModel.ts — preserve behavior; public exports are re-exported by ../aiModel. */
import { readSecretPref, removeSecretPref, writeSecretPref } from "./nativePrefs";
import { AiMaxTokensField, AiModelConfig, AiModelProfile, AiModelProfileStore, AiProtocol, AiThinkingLevel } from "./aiModelTypes";
import { isRecord } from "./aiModelUtils";

export const CONFIG_STORAGE_KEY = "gkd-rule-studio-ai-config";

export const PROFILE_STORAGE_KEY = "gkd-rule-studio-ai-profiles";

export const DEFAULT_CONFIG: AiModelConfig = {
  protocol: "openai",
  baseURL: "https://api.openai.com/v1",
  apiKey: "",
  model: "gpt-4.1-mini",
  temperature: 0.2,
  topP: 1,
  extraBodyJson: "",
  timeoutMs: 120000,
  supportsMultimodal: false,
  thinkingLevel: "none",
  maxTokens: 16384,
  maxTokensCeiling: 0,
  maxTokensField: "auto",
  thinkingUnsupported: false,
};

export const MIN_GENERATION_TIMEOUT_MS = 120000;

export const AI_DEFAULT_MAX_TOKENS = 16384;

export const AI_FALLBACK_MAX_TOKENS = 8192;

export const AI_MIN_MAX_TOKENS = 1024;

export const AI_MAX_MAX_TOKENS = 131072;

export const AI_MAX_SELF_HEAL_ATTEMPTS = 8;

export const MAX_AI_CANDIDATES = 8;

export const MAX_COMPACT_TREE_LINES = 65;

export const MAX_COMPACT_FLOW_STEP_TREE_LINES = 35;

export const MAX_COMPACT_PROMPT_CHARS = 18000;

export const MAX_AI_FEEDBACK_MESSAGE_CHARS = 32000;

export const MIN_COMPACT_TREE_BUDGET_CHARS = 2800;

export function loadAiConfig(): AiModelConfig {
  const store = loadAiProfileStore();
  const active = getActiveAiProfile(store);
  if (active) return active.config;

  const raw = readSecretPref(CONFIG_STORAGE_KEY);
  if (!raw) return DEFAULT_CONFIG;
  try {
    return normalizeAiConfig(JSON.parse(raw) as Partial<AiModelConfig>);
  } catch {
    return DEFAULT_CONFIG;
  }
}

export function saveAiConfig(config: AiModelConfig): void {
  const normalized = normalizeAiConfig(config);
  writeSecretPref(CONFIG_STORAGE_KEY, JSON.stringify(normalized));
  saveAiProfileStore(upsertAiProfile(loadAiProfileStore(), createAiProfile(normalized)));
}

export function clearAiConfig(): void {
  removeSecretPref(CONFIG_STORAGE_KEY);
  removeSecretPref(PROFILE_STORAGE_KEY);
}

export function loadAiProfileStore(): AiModelProfileStore {
  const raw = readSecretPref(PROFILE_STORAGE_KEY);
  if (raw) {
    try {
      return normalizeAiProfileStore(JSON.parse(raw) as Partial<AiModelProfileStore>);
    } catch {
      // Fall through to legacy config migration.
    }
  }

  const legacyRaw = readSecretPref(CONFIG_STORAGE_KEY);
  if (!legacyRaw) {
    const profile = createAiProfile(DEFAULT_CONFIG);
    return { activeId: profile.id, profiles: [profile] };
  }

  try {
    const profile = createAiProfile(JSON.parse(legacyRaw) as Partial<AiModelConfig>);
    return { activeId: profile.id, profiles: [profile] };
  } catch {
    const profile = createAiProfile(DEFAULT_CONFIG);
    return { activeId: profile.id, profiles: [profile] };
  }
}

export function saveAiProfileStore(store: AiModelProfileStore): void {
  const normalized = normalizeAiProfileStore(store);
  writeSecretPref(PROFILE_STORAGE_KEY, JSON.stringify(normalized));
  const active = getActiveAiProfile(normalized);
  if (active) {
    writeSecretPref(CONFIG_STORAGE_KEY, JSON.stringify(active.config));
  }
}

export function createAiProfile(
  config: Partial<AiModelConfig>,
  name?: string,
  id = `ai-profile-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
): AiModelProfile {
  const normalized = normalizeAiConfig(config);
  return {
    id,
    name: normalizeAiProfileName(name, normalized),
    config: normalized,
  };
}

export function upsertAiProfile(
  store: AiModelProfileStore,
  profile: AiModelProfile,
  options: { activate?: boolean } = {},
): AiModelProfileStore {
  const normalizedProfile = normalizeAiProfile(profile);
  const activate = options.activate !== false;
  const nextProfiles = store.profiles.some((item) => item.id === normalizedProfile.id)
    ? store.profiles.map((item) =>
        item.id === normalizedProfile.id ? normalizedProfile : item,
      )
    : [...store.profiles, normalizedProfile];

  return normalizeAiProfileStore({
    activeId: activate
      ? normalizedProfile.id
      : store.activeId || normalizedProfile.id,
    profiles: nextProfiles,
  });
}

export function deleteAiProfile(
  store: AiModelProfileStore,
  profileId: string,
): AiModelProfileStore {
  const nextProfiles = store.profiles.filter((item) => item.id !== profileId);
  if (nextProfiles.length === 0) {
    const profile = createAiProfile(DEFAULT_CONFIG);
    return { activeId: profile.id, profiles: [profile] };
  }
  const activeId =
    store.activeId === profileId ? nextProfiles[0]?.id ?? "" : store.activeId;
  return normalizeAiProfileStore({ activeId, profiles: nextProfiles });
}

export function setActiveAiProfile(
  store: AiModelProfileStore,
  profileId: string,
): AiModelProfileStore {
  return normalizeAiProfileStore({
    ...store,
    activeId: profileId,
  });
}

export function getActiveAiProfile(
  store: AiModelProfileStore,
): AiModelProfile | null {
  return (
    store.profiles.find((profile) => profile.id === store.activeId) ??
    store.profiles[0] ??
    null
  );
}

export function normalizeAiConfig(input: Partial<AiModelConfig>): AiModelConfig {
  const protocol: AiProtocol =
    input.protocol === "anthropic" ? "anthropic" : "openai";
  const baseURL =
    typeof input.baseURL === "string"
      ? input.baseURL.trim().replace(/\/+$/g, "")
      : DEFAULT_CONFIG.baseURL;
  const apiKey = typeof input.apiKey === "string" ? input.apiKey.trim() : "";
  const model =
    typeof input.model === "string" ? input.model.trim() : DEFAULT_CONFIG.model;
  const temperature =
    typeof input.temperature === "number" && Number.isFinite(input.temperature)
      ? Math.min(2, Math.max(0, input.temperature))
      : DEFAULT_CONFIG.temperature;
  const topP =
    typeof input.topP === "number" && Number.isFinite(input.topP)
      ? Math.min(1, Math.max(0, input.topP))
      : DEFAULT_CONFIG.topP!;
  const extraBodyJson =
    typeof input.extraBodyJson === "string" ? input.extraBodyJson : "";
  const timeoutMs =
    typeof input.timeoutMs === "number" && Number.isFinite(input.timeoutMs)
      ? Math.min(300000, Math.max(5000, Math.round(input.timeoutMs)))
      : DEFAULT_CONFIG.timeoutMs;
  const supportsMultimodal = input.supportsMultimodal === true;
  const thinkingLevel: AiThinkingLevel =
    input.thinkingLevel === "none" ||
    input.thinkingLevel === "off" ||
    input.thinkingLevel === "low" ||
    input.thinkingLevel === "medium" ||
    input.thinkingLevel === "high"
      ? input.thinkingLevel
      : DEFAULT_CONFIG.thinkingLevel;
  const maxTokens = clampMaxTokens(
    typeof input.maxTokens === "number" && Number.isFinite(input.maxTokens)
      ? input.maxTokens
      : DEFAULT_CONFIG.maxTokens,
  );
  const maxTokensCeiling =
    typeof input.maxTokensCeiling === "number" &&
    Number.isFinite(input.maxTokensCeiling) &&
    input.maxTokensCeiling > 0
      ? clampMaxTokens(input.maxTokensCeiling)
      : 0;
  const maxTokensField: AiMaxTokensField =
    input.maxTokensField === "max_tokens" ||
    input.maxTokensField === "max_completion_tokens" ||
    input.maxTokensField === "auto"
      ? input.maxTokensField
      : DEFAULT_CONFIG.maxTokensField;
  const thinkingUnsupported = input.thinkingUnsupported === true;

  return {
    protocol,
    baseURL,
    apiKey,
    model,
    temperature,
    topP,
    extraBodyJson,
    timeoutMs,
    supportsMultimodal,
    thinkingLevel,
    maxTokens,
    maxTokensCeiling,
    maxTokensField,
    thinkingUnsupported,
  };
}

export function clampMaxTokens(value: number): number {
  return Math.min(
    AI_MAX_MAX_TOKENS,
    Math.max(AI_MIN_MAX_TOKENS, Math.round(value)),
  );
}

export function effectiveMaxTokens(config: AiModelConfig): number {
  return config.maxTokensCeiling > 0
    ? Math.min(config.maxTokens, config.maxTokensCeiling)
    : config.maxTokens;
}

export function pickAiAutoTunePatch(
  patch: Partial<AiModelConfig>,
): Partial<AiModelConfig> {
  const result: Partial<AiModelConfig> = {};
  if (patch.maxTokens !== undefined) result.maxTokens = patch.maxTokens;
  if (patch.maxTokensCeiling !== undefined) {
    result.maxTokensCeiling = patch.maxTokensCeiling;
  }
  if (patch.maxTokensField !== undefined) {
    result.maxTokensField = patch.maxTokensField;
  }
  if (patch.thinkingUnsupported !== undefined) {
    result.thinkingUnsupported = patch.thinkingUnsupported;
  }
  return result;
}

export function isSameAiModelTarget(
  a: AiModelConfig,
  b: AiModelConfig,
): boolean {
  const normA = normalizeAiConfig(a);
  const normB = normalizeAiConfig(b);
  return normA.baseURL === normB.baseURL && normA.model === normB.model;
}

/**
 * 后台自适应调参持久化到目标档案：原地更新而不强切当前 activeId，并在目标改变时跳过写回。
 */
export function applyAiProfileAutoTune(
  store: AiModelProfileStore,
  targetProfileId: string,
  originConfig: AiModelConfig,
  patch: Partial<AiModelConfig>,
): {
  store: AiModelProfileStore;
  updatedProfile: AiModelProfile | null;
  skippedReason?: "empty-patch" | "profile-missing" | "target-changed";
} {
  const autoTunePatch = pickAiAutoTunePatch(patch);
  if (Object.keys(autoTunePatch).length === 0) {
    return { store, updatedProfile: null, skippedReason: "empty-patch" };
  }
  const targetProfile = store.profiles.find((item) => item.id === targetProfileId);
  if (!targetProfile) {
    return { store, updatedProfile: null, skippedReason: "profile-missing" };
  }
  if (!isSameAiModelTarget(targetProfile.config, originConfig)) {
    return { store, updatedProfile: null, skippedReason: "target-changed" };
  }
  const updatedProfile: AiModelProfile = {
    ...targetProfile,
    config: normalizeAiConfig({
      ...targetProfile.config,
      ...autoTunePatch,
    }),
  };
  return {
    store: upsertAiProfile(store, updatedProfile, { activate: false }),
    updatedProfile,
  };
}

/**
 * 保存配置弹窗草稿时合并持久档案：切换目标则重置自愈状态；目标未变则保留后台刚学会的自愈参数。
 */
export function mergeSavedAiProfileConfig(
  previous: AiModelConfig | undefined,
  draft: AiModelConfig,
): AiModelConfig {
  if (!previous) return normalizeAiConfig(draft);
  const prevNorm = normalizeAiConfig(previous);
  const next = withAiProfileModelChange(prevNorm, draft);
  if (next.baseURL !== prevNorm.baseURL || next.model !== prevNorm.model) {
    return next;
  }
  return normalizeAiConfig({
    ...next,
    maxTokens: prevNorm.maxTokens,
    maxTokensCeiling: prevNorm.maxTokensCeiling,
    maxTokensField: prevNorm.maxTokensField,
    thinkingUnsupported:
      next.thinkingLevel !== prevNorm.thinkingLevel
        ? false
        : prevNorm.thinkingUnsupported,
  });
}

/**
 * 用户改动 Base URL 或模型名时，旧的输出上限记忆不再可信，清空后重新试探。
 */
export function withAiProfileModelChange(
  previous: AiModelConfig,
  next: AiModelConfig,
): AiModelConfig {
  const normalized = normalizeAiConfig(next);
  const before = normalizeAiConfig(previous);
  if (
    normalized.baseURL !== before.baseURL ||
    normalized.model !== before.model
  ) {
    return {
      ...normalized,
      maxTokens: AI_DEFAULT_MAX_TOKENS,
      maxTokensCeiling: 0,
      maxTokensField: "auto",
      thinkingUnsupported: false,
    };
  }
  return normalized;
}

export function withAiGenerationTimeout(config: AiModelConfig): AiModelConfig {
  const normalized = normalizeAiConfig(config);
  return {
    ...normalized,
    timeoutMs: Math.max(normalized.timeoutMs, MIN_GENERATION_TIMEOUT_MS),
  };
}

export function normalizeAiProfileStore(
  store: Partial<AiModelProfileStore>,
): AiModelProfileStore {
  const profiles = Array.isArray(store.profiles)
    ? store.profiles.map(normalizeAiProfile)
    : [];
  const fallback = profiles[0] ?? createAiProfile(DEFAULT_CONFIG);
  const activeId =
    typeof store.activeId === "string" &&
    profiles.some((profile) => profile.id === store.activeId)
      ? store.activeId
      : fallback.id;

  return {
    activeId,
    profiles: profiles.length > 0 ? profiles : [fallback],
  };
}

export function normalizeAiProfile(value: unknown): AiModelProfile {
  if (!isRecord(value)) {
    return createAiProfile(DEFAULT_CONFIG);
  }
  const config = normalizeAiConfig(
    isRecord(value.config) ? (value.config as Partial<AiModelConfig>) : {},
  );
  const id =
    typeof value.id === "string" && value.id.trim()
      ? value.id.trim()
      : `ai-profile-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const name = typeof value.name === "string" ? value.name : "";
  return {
    id,
    name: normalizeAiProfileName(name, config),
    config,
  };
}

export function normalizeAiProfileName(name: string | undefined, config: AiModelConfig): string {
  const trimmed = name?.trim();
  if (trimmed) return trimmed;
  try {
    const host = new URL(config.baseURL).host || config.baseURL;
    return `${config.model} / ${host}`;
  } catch {
    return `${config.model} / ${config.baseURL}`;
  }
}
