/** Split from appearance.ts — behavior preserved; public API is re-exported by ./appearance. */
/**
 * 外观控制器与 Android 原生主题桥接适配层。
 * 管理 5 套视觉预设、3 档明暗模式、2 档字号、Material You 动态壁纸色注入、
 * 系统栏着色同步与显式本地/原生键值持久化（禁止打 Storage.prototype 补丁）。
 */

export type ThemePresetId =
  | "m3-sky"
  | "workspace"
  | "ai-studio"
  | "material-you"
  | "cyberpunk";

export type ColorModePreference = "system" | "light" | "dark";

export type ResolvedColorMode = "light" | "dark";

export type FontScale = "standard" | "large";

export interface AppearanceState {
  preset: ThemePresetId;
  colorMode: ColorModePreference;
  fontScale: FontScale;
}

export interface DynamicColorPalette {
  supported?: boolean;
  accent1_100?: string;
  accent1_200?: string;
  accent1_600?: string;
  accent1_700?: string;
  accent1_800?: string;
  accent1_900?: string;
  neutral1_10?: string;
  neutral1_50?: string;
  neutral1_100?: string;
  neutral1_800?: string;
  neutral1_900?: string;
}

export interface ThemePresetMeta {
  id: ThemePresetId;
  name: string;
  subtitle: string;
  swatch: string;
  darkOnly: boolean;
}

export interface SystemBarAppearance {
  surfaceBgHex: string;
  navBarBgHex: string;
  lightStatusIcons: boolean;
  lightNavIcons: boolean;
}

export interface NativeThemeChangedPayload {
  isSystemDark?: boolean;
  dynamicColors?: DynamicColorPalette | string | null;
}

export interface ResolvedAppearance {
  state: AppearanceState;
  resolvedMode: ResolvedColorMode;
  dynamicColors: DynamicColorPalette | null;
  systemBar: SystemBarAppearance;
}

export interface GkdThemeAndroidBridge {
  isSystemDarkMode?: () => boolean;
  getDynamicColors?: () => string | null;
  setSystemBarAppearance?: (
    surfaceBgHex: string,
    navBarBgHex: string,
    lightStatusIcons: boolean,
    lightNavIcons: boolean,
  ) => void;
  getNativeUiPref?: (key: string) => string | null;
  setNativeUiPref?: (key: string, value: string) => void;
  removeNativeUiPref?: (key: string) => void;
}

declare global {
  interface Window {
    __GkdNativeThemeChanged?: (payload?: NativeThemeChangedPayload | null) => void;
  }
}

export type AppearanceListener = (resolved: ResolvedAppearance) => void;

export const VALID_PRESETS = new Set<ThemePresetId>([
  "m3-sky",
  "workspace",
  "ai-studio",
  "material-you",
  "cyberpunk",
]);

export const VALID_MODES = new Set<ColorModePreference>(["system", "light", "dark"]);

export const VALID_FONTS = new Set<FontScale>(["standard", "large"]);

export interface ApplyAppearanceOptions {
  persist?: boolean;
  syncSystemBar?: boolean;
}
