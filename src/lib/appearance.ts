/**
 * 外观控制器与 Android 原生主题桥接适配层。
 * 管理 5 套视觉预设、3 档明暗模式、2 档字号、Material You 动态壁纸色注入、
 * 系统栏着色同步与显式本地/原生键值持久化（禁止打 Storage.prototype 补丁）。
 */

export { APPEARANCE_STORAGE_KEYS, DEFAULT_APPEARANCE_STATE, THEME_PRESETS, DYNAMIC_COLOR_CSS_VARS, parseDynamicColorsJson, buildMaterialYouCssVars } from "./appearanceColor";
export { isThemePresetId, isColorModePreference, isFontScale, readNativeBackedUiPref, writeNativeBackedUiPref, loadAppearanceState, saveAppearanceState } from "./appearanceStorage";
export { resolveColorMode, resolveSystemBarAppearance, applyAppearance, getAppearanceState, getResolvedAppearance, setThemePreset, setColorMode, setFontScale, subscribeAppearance, initAppearance, isSystemDarkMode } from "./appearanceState";
export type { ThemePresetId, ColorModePreference, ResolvedColorMode, FontScale, AppearanceState, DynamicColorPalette, ThemePresetMeta, SystemBarAppearance, NativeThemeChangedPayload, ResolvedAppearance, GkdThemeAndroidBridge, ApplyAppearanceOptions } from "./appearanceTypes";
