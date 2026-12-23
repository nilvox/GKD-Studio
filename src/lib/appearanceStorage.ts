/** Split from appearance.ts — behavior preserved; public API is re-exported by ./appearance. */
import { AppearanceState, ColorModePreference, FontScale, GkdThemeAndroidBridge, SystemBarAppearance, ThemePresetId, VALID_FONTS, VALID_MODES, VALID_PRESETS } from "./appearanceTypes";
import { APPEARANCE_STORAGE_KEYS, DEFAULT_APPEARANCE_STATE } from "./appearanceColor";

export function isThemePresetId(value: unknown): value is ThemePresetId {
  return typeof value === "string" && VALID_PRESETS.has(value as ThemePresetId);
}

export function isColorModePreference(value: unknown): value is ColorModePreference {
  return typeof value === "string" && VALID_MODES.has(value as ColorModePreference);
}

export function isFontScale(value: unknown): value is FontScale {
  return typeof value === "string" && VALID_FONTS.has(value as FontScale);
}

export function getThemeBridge(): GkdThemeAndroidBridge | undefined {
  if (typeof window === "undefined") return undefined;
  return window.GkdAndroidBridge as GkdThemeAndroidBridge | undefined;
}

export function getSafeLocalStorage(): Storage | undefined {
  if (typeof window === "undefined") return undefined;
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}

/**
 * 显式读取外观键值：优先读取 localStorage；缺失时从原生桥恢复并回写 localStorage。
 */
export function readNativeBackedUiPref(key: string): string | null {
  const storage = getSafeLocalStorage();
  if (storage) {
    try {
      const localVal = storage.getItem(key);
      if (typeof localVal === "string" && localVal.length > 0) {
        return localVal;
      }
    } catch {
      // 忽略受限存储异常，继续回退原生桥
    }
  }

  const bridge = getThemeBridge();
  if (typeof bridge?.getNativeUiPref === "function") {
    try {
      // 必须以 bridge 为接收者直接调用方法
      const nativeVal = bridge.getNativeUiPref(key);
      if (typeof nativeVal === "string" && nativeVal.length > 0) {
        if (storage) {
          try {
            storage.setItem(key, nativeVal);
          } catch {
            // 忽略回写失败
          }
        }
        return nativeVal;
      }
    } catch {
      // 忽略旧版或异常原生桥
    }
  }
  return null;
}

/**
 * 显式写入外观键值：同时写入 localStorage 与可选原生桥。
 */
export function writeNativeBackedUiPref(key: string, value: string): void {
  const storage = getSafeLocalStorage();
  if (storage) {
    try {
      storage.setItem(key, value);
    } catch {
      // 忽略受限存储异常
    }
  }

  const bridge = getThemeBridge();
  if (typeof bridge?.setNativeUiPref === "function") {
    try {
      // 必须以 bridge 为接收者直接调用方法
      bridge.setNativeUiPref(key, value);
    } catch {
      // 忽略异常原生桥
    }
  }
}

export function loadAppearanceState(): AppearanceState {
  const rawPreset = readNativeBackedUiPref(APPEARANCE_STORAGE_KEYS.preset);
  const rawMode = readNativeBackedUiPref(APPEARANCE_STORAGE_KEYS.mode);
  const rawFont = readNativeBackedUiPref(APPEARANCE_STORAGE_KEYS.font);

  return {
    preset: isThemePresetId(rawPreset) ? rawPreset : DEFAULT_APPEARANCE_STATE.preset,
    colorMode: isColorModePreference(rawMode) ? rawMode : DEFAULT_APPEARANCE_STATE.colorMode,
    fontScale: isFontScale(rawFont) ? rawFont : DEFAULT_APPEARANCE_STATE.fontScale,
  };
}

export function saveAppearanceState(
  state: AppearanceState,
  systemBar: SystemBarAppearance,
): void {
  writeNativeBackedUiPref(APPEARANCE_STORAGE_KEYS.preset, state.preset);
  // 切到经典赛博时不得覆写用户保存的 colorMode 偏好
  writeNativeBackedUiPref(APPEARANCE_STORAGE_KEYS.mode, state.colorMode);
  writeNativeBackedUiPref(APPEARANCE_STORAGE_KEYS.font, state.fontScale);
  writeNativeBackedUiPref(APPEARANCE_STORAGE_KEYS.surfaceBg, systemBar.surfaceBgHex);
  writeNativeBackedUiPref(APPEARANCE_STORAGE_KEYS.navBg, systemBar.navBarBgHex);
  writeNativeBackedUiPref(
    APPEARANCE_STORAGE_KEYS.lightIcons,
    systemBar.lightStatusIcons ? "1" : "0",
  );
}
