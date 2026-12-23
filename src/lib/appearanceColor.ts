/** Split from appearance.ts — behavior preserved; public API is re-exported by ./appearance. */
import { AppearanceState, DynamicColorPalette, ResolvedColorMode, ThemePresetId, ThemePresetMeta } from "./appearanceTypes";

export const APPEARANCE_STORAGE_KEYS = {
  preset: "gkd_appearance_preset",
  mode: "gkd_appearance_mode",
  font: "gkd_appearance_font",
  surfaceBg: "gkd_appearance_surface_bg",
  navBg: "gkd_appearance_nav_bg",
  lightIcons: "gkd_appearance_light_icons",
} as const;

export const DEFAULT_APPEARANCE_STATE: AppearanceState = {
  preset: "m3-sky",
  colorMode: "system",
  fontScale: "standard",
};

export const THEME_PRESETS: readonly ThemePresetMeta[] = [
  {
    id: "m3-sky",
    name: "极光",
    subtitle: "旧版紫蓝渐变 · 经典 71 外观",
    swatch: "#6C5CE7",
    darkOnly: false,
  },
  {
    id: "workspace",
    name: "Google Workspace",
    subtitle: "1px 细描边 · 高密度工具",
    swatch: "#1A73E8",
    darkOnly: false,
  },
  {
    id: "ai-studio",
    name: "Google AI Studio",
    subtitle: "极简中性灰 · 代码优先",
    swatch: "#2C2F35",
    darkOnly: false,
  },
  {
    id: "material-you",
    name: "Material You 动态色",
    subtitle: "Android 12+ 壁纸随动",
    swatch: "#256A4D",
    darkOnly: false,
  },
  {
    id: "cyberpunk",
    name: "经典赛博",
    subtitle: "原版青光斜切角 · 固定深色",
    swatch: "#00F0FF",
    darkOnly: true,
  },
] as const;

export const DYNAMIC_COLOR_CSS_VARS = [
  "--gkd-my-bg",
  "--gkd-my-surface",
  "--gkd-my-surface-2",
  "--gkd-my-surface-3",
  "--gkd-my-nav-bg",
  "--gkd-my-nav-indicator",
  "--gkd-my-nav-indicator-fg",
  "--gkd-my-border",
  "--gkd-my-border-strong",
  "--gkd-my-primary",
  "--gkd-my-on-primary",
  "--gkd-my-primary-soft",
  "--gkd-my-on-primary-soft",
  "--gkd-my-code-bg",
  "--gkd-my-code-fg",
  "--gkd-my-input-bg",
  "--gkd-my-brand-bg",
  "--gkd-my-brand-fg",
] as const;

export const PRESET_BAR_COLORS: Record<
  ThemePresetId,
  Record<ResolvedColorMode, { surfaceBgHex: string; navBarBgHex: string }>
> = {
  "m3-sky": {
    light: { surfaceBgHex: "#f3f1ff", navBarBgHex: "#ffffff" },
    dark: { surfaceBgHex: "#070714", navBarBgHex: "#100e20" },
  },
  workspace: {
    light: { surfaceBgHex: "#f8f9fa", navBarBgHex: "#ffffff" },
    dark: { surfaceBgHex: "#17181a", navBarBgHex: "#202124" },
  },
  "ai-studio": {
    light: { surfaceBgHex: "#fafafa", navBarBgHex: "#ffffff" },
    dark: { surfaceBgHex: "#131314", navBarBgHex: "#17181a" },
  },
  "material-you": {
    light: { surfaceBgHex: "#f4faf6", navBarBgHex: "#edf6f0" },
    dark: { surfaceBgHex: "#0f1512", navBarBgHex: "#151c19" },
  },
  cyberpunk: {
    light: { surfaceBgHex: "#070a10", navBarBgHex: "#0a0f17" },
    dark: { surfaceBgHex: "#070a10", navBarBgHex: "#0a0f17" },
  },
};

export const SAGE_DYNAMIC_FALLBACK = {
  accent1_100: "#c5f0d8",
  accent1_200: "#8cd6b4",
  accent1_600: "#256a4d",
  accent1_700: "#104f37",
  accent1_800: "#003824",
  accent1_900: "#052115",
  neutral1_10: "#fbfefc",
  neutral1_50: "#f4faf6",
  neutral1_100: "#e8f3ec",
  neutral1_800: "#202a25",
  neutral1_900: "#0f1512",
} as const;

export function normalizeHexColor(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) {
    return trimmed.toLowerCase();
  }
  if (/^#[0-9a-fA-F]{8}$/.test(trimmed)) {
    return `#${trimmed.slice(3).toLowerCase()}`;
  }
  return null;
}

export function hexToRgb(hex: string): [number, number, number] {
  const normalized = normalizeHexColor(hex) ?? "#000000";
  const intVal = Number.parseInt(normalized.slice(1), 16);
  return [(intVal >> 16) & 255, (intVal >> 8) & 255, intVal & 255];
}

export function mixHex(hexA: string, hexB: string, weightB: number): string {
  const [r1, g1, b1] = hexToRgb(hexA);
  const [r2, g2, b2] = hexToRgb(hexB);
  const w = Math.max(0, Math.min(1, weightB));
  const r = Math.round(r1 * (1 - w) + r2 * w);
  const g = Math.round(g1 * (1 - w) + g2 * w);
  const b = Math.round(b1 * (1 - w) + b2 * w);
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}

export function hexToRgba(hex: string, alpha: number): string {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/**
 * 解析 Android 12+ 动态壁纸色 JSON 或对象。
 * 仅在 supported === true 且至少包含有效色值时返回规范化对象，否则返回 null。
 */
export function parseDynamicColorsJson(
  raw: string | DynamicColorPalette | null | undefined,
): DynamicColorPalette | null {
  if (!raw) return null;
  let parsed: unknown = raw;
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      return null;
    }
  }
  if (typeof parsed !== "object" || parsed === null) return null;
  const obj = parsed as Record<string, unknown>;
  if (obj.supported !== true) return null;

  const keys = [
    "accent1_100",
    "accent1_200",
    "accent1_600",
    "accent1_700",
    "accent1_800",
    "accent1_900",
    "neutral1_10",
    "neutral1_50",
    "neutral1_100",
    "neutral1_800",
    "neutral1_900",
  ] as const;

  const result: DynamicColorPalette = { supported: true };
  let validCount = 0;
  for (const key of keys) {
    const hex = normalizeHexColor(obj[key]);
    if (hex) {
      result[key] = hex;
      validCount += 1;
    }
  }
  if (validCount === 0) return null;
  return result;
}

/**
 * 构建 Material You 动态壁纸色的 `--gkd-my-*` CSS 变量映射。
 */
export function buildMaterialYouCssVars(
  resolvedMode: ResolvedColorMode,
  dynamicColors: DynamicColorPalette | null,
): Record<(typeof DYNAMIC_COLOR_CSS_VARS)[number], string> | null {
  if (!dynamicColors || dynamicColors.supported !== true) return null;

  const p = {
    accent1_100: dynamicColors.accent1_100 ?? SAGE_DYNAMIC_FALLBACK.accent1_100,
    accent1_200: dynamicColors.accent1_200 ?? SAGE_DYNAMIC_FALLBACK.accent1_200,
    accent1_600: dynamicColors.accent1_600 ?? SAGE_DYNAMIC_FALLBACK.accent1_600,
    accent1_700: dynamicColors.accent1_700 ?? SAGE_DYNAMIC_FALLBACK.accent1_700,
    accent1_800: dynamicColors.accent1_800 ?? SAGE_DYNAMIC_FALLBACK.accent1_800,
    accent1_900: dynamicColors.accent1_900 ?? SAGE_DYNAMIC_FALLBACK.accent1_900,
    neutral1_10: dynamicColors.neutral1_10 ?? SAGE_DYNAMIC_FALLBACK.neutral1_10,
    neutral1_50: dynamicColors.neutral1_50 ?? SAGE_DYNAMIC_FALLBACK.neutral1_50,
    neutral1_100: dynamicColors.neutral1_100 ?? SAGE_DYNAMIC_FALLBACK.neutral1_100,
    neutral1_800: dynamicColors.neutral1_800 ?? SAGE_DYNAMIC_FALLBACK.neutral1_800,
    neutral1_900: dynamicColors.neutral1_900 ?? SAGE_DYNAMIC_FALLBACK.neutral1_900,
  };

  if (resolvedMode === "light") {
    return {
      "--gkd-my-bg": p.neutral1_50,
      "--gkd-my-surface": p.neutral1_10,
      "--gkd-my-surface-2": p.neutral1_100,
      "--gkd-my-surface-3": mixHex(p.neutral1_100, p.neutral1_800, 0.08),
      "--gkd-my-nav-bg": mixHex(p.neutral1_50, p.neutral1_10, 0.35),
      "--gkd-my-nav-indicator": p.accent1_100,
      "--gkd-my-nav-indicator-fg": p.accent1_900,
      "--gkd-my-border": hexToRgba(p.accent1_700, 0.14),
      "--gkd-my-border-strong": hexToRgba(p.accent1_700, 0.28),
      "--gkd-my-primary": p.accent1_600,
      "--gkd-my-on-primary": "#ffffff",
      "--gkd-my-primary-soft": p.accent1_100,
      "--gkd-my-on-primary-soft": p.accent1_900,
      "--gkd-my-code-bg": p.neutral1_100,
      "--gkd-my-code-fg": p.accent1_900,
      "--gkd-my-input-bg": p.neutral1_100,
      "--gkd-my-brand-bg": p.accent1_100,
      "--gkd-my-brand-fg": p.accent1_900,
    };
  }

  return {
    "--gkd-my-bg": p.neutral1_900,
    "--gkd-my-surface": mixHex(p.neutral1_900, p.neutral1_800, 0.55),
    "--gkd-my-surface-2": p.neutral1_800,
    "--gkd-my-surface-3": mixHex(p.neutral1_800, p.neutral1_100, 0.12),
    "--gkd-my-nav-bg": mixHex(p.neutral1_900, p.neutral1_800, 0.35),
    "--gkd-my-nav-indicator": p.accent1_700,
    "--gkd-my-nav-indicator-fg": p.accent1_100,
    "--gkd-my-border": hexToRgba(p.accent1_200, 0.14),
    "--gkd-my-border-strong": hexToRgba(p.accent1_200, 0.28),
    "--gkd-my-primary": p.accent1_200,
    "--gkd-my-on-primary": p.accent1_800,
    "--gkd-my-primary-soft": p.accent1_700,
    "--gkd-my-on-primary-soft": p.accent1_100,
    "--gkd-my-code-bg": p.neutral1_900,
    "--gkd-my-code-fg": p.accent1_200,
    "--gkd-my-input-bg": p.neutral1_800,
    "--gkd-my-brand-bg": p.accent1_700,
    "--gkd-my-brand-fg": p.accent1_100,
  };
}
