import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import { ModalLayer } from "./ModalLayer";
import { AndroidAiProfileList } from "./AndroidAiProfileList";
import { AndroidAiModelPicker } from "./AndroidAiModelPicker";
import { AndroidAiConfigToast } from "./AndroidAiConfigToast";
import { AndroidAiConfigActions } from "./AndroidAiConfigActions";
import { AndroidAiConfigHeader } from "./AndroidAiConfigHeader";
import {
  Eye,
  EyeOff,
  ListChecks,
  RefreshCw,
} from "lucide-react";
import {
  AI_PROTOCOL_OPTIONS,
  AI_THINKING_LEVEL_OPTIONS,
  fetchAiModels,
  normalizeAiConfig,
  parseAiExtraBodyParams,
  type AiModelConfig,
  type AiModelProfile,
} from "../lib/aiModel";
import { useSheetResize } from "./hooks/useSheetResize";
import {
  DEFAULT_AI_AUTO_TUNE_FIELDS,
  createEmptyAiModelConfig,
  formatAiError,
  normalizeAiDraftConfig,
  type AiUiMessage,
} from "./AndroidAiShared";

export interface AndroidAiConfigDialogHandle {
  dismissModelPicker: () => boolean;
}

interface NumericConfigInputProps {
  value: number;
  min: number;
  max: number;
  inputMode: "decimal" | "numeric";
  integer?: boolean;
  onCommit: (value: number) => void;
  onFocus: () => void;
}

/**
 * 数字配置输入框：本地字符串承接输入，只在数值有效时同步给草稿，
 * 失焦时再钳位。避免逐键 Number()+钳位吃掉小数点或把 timeout 的 1 变成 5000。
 */
function NumericConfigInput({
  value,
  min,
  max,
  inputMode,
  integer = false,
  onCommit,
  onFocus,
}: NumericConfigInputProps) {
  const [text, setText] = useState(String(value));
  const focusedRef = useRef(false);

  useEffect(() => {
    if (!focusedRef.current) setText(String(value));
  }, [value]);

  const clamp = (candidate: number) => {
    const bounded = Math.min(max, Math.max(min, candidate));
    return integer ? Math.round(bounded) : bounded;
  };

  return (
    <input
      className="android-input"
      inputMode={inputMode}
      value={text}
      onFocus={() => {
        focusedRef.current = true;
        onFocus();
      }}
      onChange={(event) => {
        const nextText = event.target.value;
        setText(nextText);
        if (nextText.trim() === "") return;
        const parsed = Number(nextText);
        if (!Number.isFinite(parsed) || parsed < min || parsed > max) return;
        if (integer && !Number.isInteger(parsed)) return;
        onCommit(clamp(parsed));
      }}
      onBlur={() => {
        focusedRef.current = false;
        if (text.trim() === "") {
          setText(String(value));
          return;
        }
        const parsed = Number(text);
        if (!Number.isFinite(parsed)) {
          setText(String(value));
          return;
        }
        const normalized = clamp(parsed);
        setText(String(normalized));
        onCommit(normalized);
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter") event.currentTarget.blur();
      }}
    />
  );
}

export interface AndroidAiConfigDialogProps {
  profiles: AiModelProfile[];
  activeProfileId: string;
  loading: boolean;
  message: AiUiMessage | null;
  onChangeDraft: (config: AiModelConfig) => void;
  onSaveProfile: (profile: AiModelProfile) => void;
  onSelectProfile: (profileId: string) => void;
  onDeleteProfile: (profileId: string) => void;
  onClearCurrent: (profile: AiModelProfile) => void;
  onShowMessage: (text: string) => void;
  onShowError: (text: string) => void;
  onTestConfig: (config: AiModelConfig) => void;
  onDismissMessage: () => void;
  onModelPickerOpenChange?: (open: boolean) => void;
  onClose: () => void;
}

/**
 * 为内嵌模型选择器绑定 Escape 关闭监听，并返回对称卸载函数。
 */
export function attachModelPickerEscapeListener(
  target: Pick<Window, "addEventListener" | "removeEventListener">,
  onDismiss: () => void,
): () => void {
  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.key !== "Escape") return;
    event.preventDefault();
    event.stopPropagation();
    onDismiss();
  };
  target.addEventListener("keydown", handleKeyDown as EventListener);
  return () => {
    target.removeEventListener("keydown", handleKeyDown as EventListener);
  };
}

/** 内置 AI 模型配置弹窗（含多配置切换、模型拉取与可搜索选择浮层）。 */
export const AndroidAiConfigDialog = forwardRef<
  AndroidAiConfigDialogHandle,
  AndroidAiConfigDialogProps
>(function AndroidAiConfigDialog(
  {
    profiles,
    activeProfileId,
    loading,
    message,
    onChangeDraft,
    onSaveProfile,
    onSelectProfile,
    onDeleteProfile,
    onClearCurrent,
    onShowMessage,
    onShowError,
    onTestConfig,
    onDismissMessage,
    onModelPickerOpenChange,
    onClose,
  },
  ref,
) {
  const NEW_PROFILE_ID_PREFIX = "ai-profile-new-";
  const activeProfile = profiles.find((profile) => profile.id === activeProfileId) ?? profiles[0];
  const [draft, setDraft] = useState<AiModelProfile>(
    activeProfile ?? {
      id: `ai-profile-${Date.now()}`,
      name: "",
      config: normalizeAiConfig({}),
    },
  );
  const [showKey, setShowKey] = useState(false);
  const [modelOptions, setModelOptions] = useState<string[]>([]);
  const [modelPickerOpen, setModelPickerOpen] = useState(false);
  const [modelSearchQuery, setModelSearchQuery] = useState("");
  const [modelsLoading, setModelsLoading] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<
    Partial<Record<"baseURL" | "apiKey" | "model", string>>
  >({});
  const baseURLInputRef = useRef<HTMLInputElement | null>(null);
  const apiKeyInputRef = useRef<HTMLInputElement | null>(null);
  const modelInputRef = useRef<HTMLInputElement | null>(null);
  const draftIsNewProfile = !profiles.some((profile) => profile.id === draft.id);
  const modelPickerVisible = modelPickerOpen && modelOptions.length > 0;
  const modelPickerSheet = useSheetResize(modelPickerVisible);
  const modelPickerVisibleRef = useRef(false);
  modelPickerVisibleRef.current = modelPickerVisible;
  const onModelPickerOpenChangeRef = useRef(onModelPickerOpenChange);
  onModelPickerOpenChangeRef.current = onModelPickerOpenChange;

  useImperativeHandle(
    ref,
    () => ({
      dismissModelPicker() {
        if (!modelPickerVisibleRef.current) return false;
        modelPickerVisibleRef.current = false;
        setModelPickerOpen(false);
        return true;
      },
    }),
    [],
  );

  useEffect(() => {
    onModelPickerOpenChangeRef.current?.(modelPickerVisible);
  }, [modelPickerVisible]);

  useEffect(
    () => () => {
      onModelPickerOpenChangeRef.current?.(false);
    },
    [],
  );

  useEffect(() => {
    if (!modelPickerVisible) return;
    return attachModelPickerEscapeListener(window, () => setModelPickerOpen(false));
  }, [modelPickerVisible]);

  useEffect(() => {
    if (!activeProfile) return;
    setDraft(activeProfile);
    setModelOptions([]);
    setModelPickerOpen(false);
    setModelSearchQuery("");
    setFieldErrors({});
  }, [activeProfile?.id]);

  function dismissTransientNoticeOnFocus(): void {
    if (message && !message.isError) {
      onDismissMessage();
    }
  }

  function clearFieldError(field: "baseURL" | "apiKey" | "model"): void {
    setFieldErrors((current) => {
      if (!current[field]) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
  }

  function validateRequiredFields(
    fields: Array<"baseURL" | "apiKey" | "model">,
  ): boolean {
    const messages = {
      baseURL: "请填写 Base URL，例如 https://api.openai.com/v1",
      apiKey: "请填写 API Key",
      model: "请填写模型名称，或点击右侧按钮拉取模型列表",
    };
    const refs = {
      baseURL: baseURLInputRef,
      apiKey: apiKeyInputRef,
      model: modelInputRef,
    };
    const nextErrors: Partial<Record<"baseURL" | "apiKey" | "model", string>> = {};
    for (const field of fields) {
      if (!draft.config[field].trim()) nextErrors[field] = messages[field];
    }
    setFieldErrors(nextErrors);
    const firstInvalid = fields.find((field) => nextErrors[field]);
    if (firstInvalid) {
      refs[firstInvalid].current?.focus();
      return false;
    }
    return true;
  }

  function validateExtraBodyParams(): boolean {
    try {
      parseAiExtraBodyParams(draft.config.extraBodyJson);
      return true;
    } catch (cause) {
      onShowError(cause instanceof Error ? cause.message : "自定义请求参数不是有效 JSON 对象");
      return false;
    }
  }

  function updateDraftConfig(patch: Partial<AiModelConfig>): void {
    if (patch.baseURL !== undefined) clearFieldError("baseURL");
    if (patch.apiKey !== undefined) clearFieldError("apiKey");
    if (patch.model !== undefined) clearFieldError("model");
    const nextBaseURL = patch.baseURL ?? draft.config.baseURL;
    const nextModel = patch.model ?? draft.config.model;
    const targetChanged =
      nextBaseURL !== draft.config.baseURL || nextModel !== draft.config.model;
    const thinkingChanged =
      patch.thinkingLevel !== undefined &&
      patch.thinkingLevel !== draft.config.thinkingLevel;
    const protocolChanged =
      patch.protocol !== undefined && patch.protocol !== draft.config.protocol;
    const nextPatch: Partial<AiModelConfig> = {
      ...patch,
      ...(thinkingChanged || protocolChanged ? { thinkingUnsupported: false } : {}),
      ...(targetChanged ? DEFAULT_AI_AUTO_TUNE_FIELDS : {}),
    };
    const nextDraft = {
      ...draft,
      config: normalizeAiDraftConfig({
        ...draft.config,
        ...nextPatch,
      }),
    };
    setDraft(nextDraft);
    onChangeDraft(nextDraft.config);
  }

  function createNewProfile(): void {
    const nextDraft: AiModelProfile = {
      id: `${NEW_PROFILE_ID_PREFIX}${Date.now()}`,
      name: "",
      config: createEmptyAiModelConfig(),
    };
    setDraft(nextDraft);
    setFieldErrors({});
    onChangeDraft(nextDraft.config);
  }

  function clearCurrentDraft(): void {
    const nextDraft: AiModelProfile = {
      ...draft,
      config: createEmptyAiModelConfig(draft.config),
    };
    setDraft(nextDraft);
    setFieldErrors({});
    onChangeDraft(nextDraft.config);
    onClearCurrent(nextDraft);
  }

  async function loadModelOptions(): Promise<void> {
    if (!validateRequiredFields(["baseURL", "apiKey"])) return;
    if (document.activeElement && typeof (document.activeElement as HTMLElement).blur === "function") {
      (document.activeElement as HTMLElement).blur();
    }
    setModelsLoading(true);
    try {
      const models = await fetchAiModels(draft.config);
      setModelOptions(models);
      if (models.length === 0) {
        onShowMessage("服务商没有返回可用模型");
      } else {
        setModelSearchQuery("");
        setModelPickerOpen(true);
        onDismissMessage();
      }
    } catch (cause) {
      onShowError(formatAiError(cause, draft.config.apiKey));
    } finally {
      setModelsLoading(false);
    }
  }

  return (
    <ModalLayer>
    <div className="android-dialog-backdrop" role="presentation">
      <section aria-modal="true" className="android-dialog" role="dialog">
        <AndroidAiConfigHeader onClose={onClose} />
        <AndroidAiProfileList
          profiles={profiles}
          draftId={draft.id}
          draftIsNewProfile={draftIsNewProfile}
          onSelectProfile={(profile) => {
            setDraft(profile);
            setFieldErrors({});
            onChangeDraft(profile.config);
            onSelectProfile(profile.id);
          }}
          onCreateNewProfile={createNewProfile}
        />
        <div className="android-ai-config-form">
          <label>
            <span>名称</span>
            <input
              className="android-input"
              value={draft.name}
              onChange={(event) => setDraft({ ...draft, name: event.target.value })}
              onFocus={dismissTransientNoticeOnFocus}
            />
          </label>
          <label>
            <span>协议</span>
            <select
              className="android-select"
              value={draft.config.protocol ?? "openai"}
              onChange={(event) =>
                updateDraftConfig({
                  protocol: event.target.value as AiModelConfig["protocol"],
                })
              }
            >
              {AI_PROTOCOL_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>Base URL（必填）</span>
            <input
              ref={baseURLInputRef}
              aria-describedby={
                fieldErrors.baseURL ? "ai-config-base-url-error" : undefined
              }
              aria-invalid={Boolean(fieldErrors.baseURL)}
              className="android-input"
              required
              value={draft.config.baseURL}
              onChange={(event) => updateDraftConfig({ baseURL: event.target.value })}
              onFocus={dismissTransientNoticeOnFocus}
            />
            <small className="android-ai-field-hint">
              OpenAI 兼容填写 .../v1；Anthropic 原生填写 https://api.anthropic.com/v1
            </small>
            {fieldErrors.baseURL && (
              <span
                id="ai-config-base-url-error"
                className="gkd-field-error"
                role="alert"
              >
                {fieldErrors.baseURL}
              </span>
            )}
          </label>
          <label>
            <span>API Key（必填）</span>
            <div className="android-ai-key-row">
              <input
                ref={apiKeyInputRef}
                aria-describedby={
                  fieldErrors.apiKey ? "ai-config-api-key-error" : undefined
                }
                aria-invalid={Boolean(fieldErrors.apiKey)}
                className="android-input"
                required
                type={showKey ? "text" : "password"}
                value={draft.config.apiKey}
                onChange={(event) => updateDraftConfig({ apiKey: event.target.value })}
                onFocus={dismissTransientNoticeOnFocus}
              />
              <button
                aria-label={showKey ? "隐藏 API Key" : "显示 API Key"}
                className="android-icon-button"
                type="button"
                onClick={() => setShowKey((current) => !current)}
              >
                {showKey ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
            {fieldErrors.apiKey && (
              <span
                id="ai-config-api-key-error"
                className="gkd-field-error"
                role="alert"
              >
                {fieldErrors.apiKey}
              </span>
            )}
          </label>
          <label>
            <span>Model（必填）</span>
            <div className="android-ai-key-row">
              <input
                ref={modelInputRef}
                aria-describedby={
                  fieldErrors.model ? "ai-config-model-error" : undefined
                }
                aria-invalid={Boolean(fieldErrors.model)}
                className="android-input"
                required
                value={draft.config.model}
                onChange={(event) =>
                  updateDraftConfig({ model: event.target.value })
                }
                onFocus={dismissTransientNoticeOnFocus}
              />
              <button
                aria-label="拉取模型列表"
                className="android-icon-button"
                disabled={modelsLoading}
                title="从服务商拉取模型列表"
                type="button"
                onClick={() => void loadModelOptions()}
              >
                {modelsLoading ? (
                  <RefreshCw className="spin" size={16} />
                ) : (
                  <ListChecks size={16} />
                )}
              </button>
            </div>
            {modelOptions.length > 0 && (
              <button
                className="android-model-picker-trigger"
                type="button"
                onClick={() => {
                  if (
                    document.activeElement &&
                    typeof (document.activeElement as HTMLElement).blur === "function"
                  ) {
                    (document.activeElement as HTMLElement).blur();
                  }
                  setModelSearchQuery("");
                  setModelPickerOpen(true);
                }}
              >
                <ListChecks size={14} />
                <span>选择已拉取模型（{modelOptions.length} 个）</span>
              </button>
            )}
            {fieldErrors.model && (
              <span
                id="ai-config-model-error"
                className="gkd-field-error"
                role="alert"
              >
                {fieldErrors.model}
              </span>
            )}
          </label>
          <div className="android-ai-config-grid">
            <label>
              <span>Temperature</span>
              <NumericConfigInput
                value={draft.config.temperature}
                min={0}
                max={2}
                inputMode="decimal"
                onCommit={(temperature) => updateDraftConfig({ temperature })}
                onFocus={dismissTransientNoticeOnFocus}
              />
            </label>
            <label>
              <span>Timeout(ms)</span>
              <NumericConfigInput
                value={draft.config.timeoutMs}
                min={5000}
                max={300000}
                inputMode="numeric"
                integer
                onCommit={(timeoutMs) => updateDraftConfig({ timeoutMs })}
                onFocus={dismissTransientNoticeOnFocus}
              />
            </label>
          </div>
          <label>
            <span>Top P</span>
            <NumericConfigInput
              value={draft.config.topP ?? 1}
              min={0}
              max={1}
              inputMode="decimal"
              onCommit={(topP) => updateDraftConfig({ topP })}
              onFocus={dismissTransientNoticeOnFocus}
            />
          </label>
          <label>
            <span>思考档位</span>
            <select
              className="android-select"
              value={draft.config.thinkingLevel}
              onChange={(event) =>
                updateDraftConfig({
                  thinkingLevel: event.target
                    .value as AiModelConfig["thinkingLevel"],
                })
              }
            >
              {AI_THINKING_LEVEL_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>自定义请求参数 JSON（可选）</span>
            <textarea
              className="android-input"
              rows={3}
              value={draft.config.extraBodyJson ?? ""}
              placeholder='{"top_k": 40}'
              onChange={(event) =>
                updateDraftConfig({ extraBodyJson: event.target.value })
              }
              onFocus={dismissTransientNoticeOnFocus}
            />
            <small className="android-ai-field-hint">
              必须是 JSON 对象，会合并进请求体；可填写服务商扩展参数或自定义 thinking JSON。
            </small>
          </label>
          <label className="android-ai-toggle-row">
            <input
              checked={draft.config.supportsMultimodal}
              type="checkbox"
              onChange={(event) =>
                updateDraftConfig({ supportsMultimodal: event.target.checked })
              }
            />
            <span>支持多模态</span>
          </label>
        </div>
        <AndroidAiConfigActions
          loading={loading}
          canDelete={profiles.length > 1}
          onSave={() => {
            if (!validateRequiredFields(["baseURL", "apiKey", "model"])) return;
            if (!validateExtraBodyParams()) return;
            onSaveProfile(draft);
          }}
          onTest={() => {
            if (!validateRequiredFields(["baseURL", "apiKey", "model"])) return;
            if (!validateExtraBodyParams()) return;
            onTestConfig(draft.config);
          }}
          onDelete={() => onDeleteProfile(draft.id)}
          onClear={clearCurrentDraft}
        />
      </section>
      {modelPickerVisible && (
        <AndroidAiModelPicker
          modelOptions={modelOptions}
          selectedModel={draft.config.model}
          searchQuery={modelSearchQuery}
          sheet={modelPickerSheet}
          onSearchQueryChange={setModelSearchQuery}
          onSelect={(model) => {
            updateDraftConfig({ model });
            setModelPickerOpen(false);
          }}
          onClose={() => setModelPickerOpen(false)}
        />
      )}
      {message && (
        <AndroidAiConfigToast
          message={message}
          secrets={[
            draft.config.apiKey,
            ...profiles.map((profile) => profile.config.apiKey),
          ]}
          onDismiss={onDismissMessage}
        />
      )}
    </div>
    </ModalLayer>
  );
});
