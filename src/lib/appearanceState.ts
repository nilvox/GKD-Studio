/** Split from appearance.ts — behavior preserved; public API is re-exported by ./appearance. */
import { AppearanceListener, AppearanceState, ApplyAppearanceOptions, ColorModePreference, DynamicColorPalette, FontScale, NativeThemeChangedPayload, ResolvedAppearance, ResolvedColorMode, SystemBarAppearance, ThemePresetId } from "./appearanceTypes";
import { DEFAULT_APPEARANCE_STATE, DYNAMIC_COLOR_CSS_VARS, PRESET_BAR_COLORS, buildMaterialYouCssVars, parseDynamicColorsJson } from "./appearanceColor";
import { getThemeBridge, isColorModePreference, isFontScale, isThemePresetId, loadAppearanceState, saveAppearanceState } from "./appearanceStorage";

export let currentState: AppearanceState = { ...DEFAULT_APPEARANCE_STATE };

export let lastResolvedAppearance: ResolvedAppearance | null = null;

export let pushedDynamicColors: DynamicColorPalette | null | undefined = undefined;

export let activeCleanup: (() => void) | null = null;

export const listeners = new Set<AppearanceListener>();

/**
 * 计算实际生效的明暗模式。`cyberpunk` 始终锁定 `"dark"`。
 */
export function resolveColorMode(
  preset: ThemePresetId,
  colorMode: ColorModePreference,
  systemDark: boolean,
): ResolvedColorMode {
  if (preset === "cyberpunk") return "dark";
  if (colorMode === "light" || colorMode === "dark") return colorMode;
  return systemDark ? "dark" : "light";
}

/**
 * 计算当前预设与明暗模式对应的 Android 系统栏底色与图标明暗标志。
 */
export function resolveSystemBarAppearance(
  preset: ThemePresetId,
  resolvedMode: ResolvedColorMode,
  dynamicColors: DynamicColorPalette | null = null,
): SystemBarAppearance {
  if (preset === "cyberpunk") {
    return {
      surfaceBgHex: PRESET_BAR_COLORS.cyberpunk.dark.surfaceBgHex,
      navBarBgHex: PRESET_BAR_COLORS.cyberpunk.dark.navBarBgHex,
      lightStatusIcons: false,
      lightNavIcons: false,
    };
  }

  const lightIcons = resolvedMode === "light";
  if (preset === "material-you" && dynamicColors?.supported) {
    const vars = buildMaterialYouCssVars(resolvedMode, dynamicColors);
    if (vars) {
      return {
        surfaceBgHex: vars["--gkd-my-bg"],
        navBarBgHex: vars["--gkd-my-nav-bg"],
        lightStatusIcons: lightIcons,
        lightNavIcons: lightIcons,
      };
    }
  }

  const presetColors = PRESET_BAR_COLORS[preset][resolvedMode];
  return {
    surfaceBgHex: presetColors.surfaceBgHex,
    navBarBgHex: presetColors.navBarBgHex,
    lightStatusIcons: lightIcons,
    lightNavIcons: lightIcons,
  };
}

export function readDynamicColorsFromBridge(): DynamicColorPalette | null {
  if (pushedDynamicColors !== undefined) {
    return pushedDynamicColors;
  }
  const bridge = getThemeBridge();
  if (typeof bridge?.getDynamicColors !== "function") return null;
  try {
    // 必须以 bridge 为接收者直接调用方法
    return parseDynamicColorsJson(bridge.getDynamicColors());
  } catch {
    return null;
  }
}

export function syncDocumentRoot(
  state: AppearanceState,
  resolvedMode: ResolvedColorMode,
  dynamicVars: Record<(typeof DYNAMIC_COLOR_CSS_VARS)[number], string> | null,
  surfaceBgHex: string,
): void {
  if (typeof document === "undefined" || !document.documentElement) return;
  const root = document.documentElement;
  if (root.dataset) {
    root.dataset.preset = state.preset;
    root.dataset.mode = resolvedMode;
    root.dataset.font = state.fontScale;
  }
  if (root.style) {
    root.style.colorScheme = resolvedMode;
    root.style.background = surfaceBgHex;
    if (dynamicVars) {
      for (const prop of DYNAMIC_COLOR_CSS_VARS) {
        root.style.setProperty(prop, dynamicVars[prop]);
      }
    } else {
      for (const prop of DYNAMIC_COLOR_CSS_VARS) {
        root.style.removeProperty(prop);
      }
    }
  }
}

export function syncNativeSystemBar(systemBar: SystemBarAppearance): void {
  const bridge = getThemeBridge();
  if (typeof bridge?.setSystemBarAppearance !== "function") return;
  try {
    // 必须以 bridge 为接收者直接调用方法
    bridge.setSystemBarAppearance(
      systemBar.surfaceBgHex,
      systemBar.navBarBgHex,
      systemBar.lightStatusIcons,
      systemBar.lightNavIcons,
    );
  } catch {
    // 忽略异常原生桥
  }
}

export function notifyListeners(resolved: ResolvedAppearance): void {
  for (const listener of listeners) {
    try {
      listener(resolved);
    } catch {
      // 单个监听者报错不影响其余监听者
    }
  }
}

/**
 * 将外观配置应用到文档根属性、Material You 动态色变量、原生系统栏与持久化存储。
 */
export function applyAppearance(
  patch?: Partial<AppearanceState>,
  options: ApplyAppearanceOptions = {},
): ResolvedAppearance {
  const nextState: AppearanceState = {
    preset: isThemePresetId(patch?.preset) ? patch.preset : currentState.preset,
    colorMode: isColorModePreference(patch?.colorMode) ? patch.colorMode : currentState.colorMode,
    fontScale: isFontScale(patch?.fontScale) ? patch.fontScale : currentState.fontScale,
  };
  currentState = nextState;

  const systemDark = isSystemDarkMode();
  const resolvedMode = resolveColorMode(nextState.preset, nextState.colorMode, systemDark);
  const dynamicColors =
    nextState.preset === "material-you" ? readDynamicColorsFromBridge() : null;
  const dynamicVars =
    nextState.preset === "material-you"
      ? buildMaterialYouCssVars(resolvedMode, dynamicColors)
      : null;
  const systemBar = resolveSystemBarAppearance(nextState.preset, resolvedMode, dynamicColors);

  syncDocumentRoot(nextState, resolvedMode, dynamicVars, systemBar.surfaceBgHex);

  if (options.syncSystemBar !== false) {
    syncNativeSystemBar(systemBar);
  }

  if (options.persist !== false) {
    saveAppearanceState(nextState, systemBar);
  }

  const resolved: ResolvedAppearance = {
    state: { ...nextState },
    resolvedMode,
    dynamicColors,
    systemBar,
  };
  lastResolvedAppearance = resolved;
  notifyListeners(resolved);
  return resolved;
}

export function getAppearanceState(): AppearanceState {
  return { ...currentState };
}

export function getResolvedAppearance(): ResolvedAppearance {
  if (lastResolvedAppearance) return lastResolvedAppearance;
  return applyAppearance(currentState, { persist: false, syncSystemBar: false });
}

export function setThemePreset(preset: ThemePresetId): ResolvedAppearance {
  return applyAppearance({ preset });
}

export function setColorMode(colorMode: ColorModePreference): ResolvedAppearance {
  // 经典赛博锁定深色：忽略明暗切换，保护用户已保存的 colorMode 偏好
  if (currentState.preset === "cyberpunk") return getResolvedAppearance();
  return applyAppearance({ colorMode });
}

export function setFontScale(fontScale: FontScale): ResolvedAppearance {
  return applyAppearance({ fontScale });
}

export function subscribeAppearance(listener: AppearanceListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * 在挂载前同步初始化外观控制器，并订阅原生 `uiMode` 推送与浏览器 `matchMedia` 变更。
 * 返回清理函数用于解除订阅。
 */
export function initAppearance(): () => void {
  if (activeCleanup) {
    activeCleanup();
    activeCleanup = null;
  }

  lastBridgeSystemDark = null;
  pushedSystemDark = null;
  pushedDynamicColors = undefined;

  const loaded = loadAppearanceState();
  currentState = loaded;
  applyAppearance(loaded, { persist: true, syncSystemBar: true });

  const cleanups: Array<() => void> = [];

  if (typeof window !== "undefined") {
    const previousNativeHandler = window.__GkdNativeThemeChanged;
    const nativeHandler = (payload?: NativeThemeChangedPayload | null): void => {
      if (payload && typeof payload.isSystemDark === "boolean") {
        pushedSystemDark = payload.isSystemDark;
      }
      if (payload && "dynamicColors" in payload) {
        pushedDynamicColors =
          payload.dynamicColors === null
            ? null
            : parseDynamicColorsJson(payload.dynamicColors);
      }
      applyAppearance(currentState, { persist: true, syncSystemBar: true });
      previousNativeHandler?.(payload);
    };
    window.__GkdNativeThemeChanged = nativeHandler;
    cleanups.push(() => {
      if (window.__GkdNativeThemeChanged === nativeHandler) {
        window.__GkdNativeThemeChanged = previousNativeHandler;
      }
    });

    const hasNativeDarkBridge = typeof getThemeBridge()?.isSystemDarkMode === "function";
    if (!hasNativeDarkBridge && typeof window.matchMedia === "function") {
      try {
        const mql = window.matchMedia("(prefers-color-scheme: dark)");
        if (mql) {
          const onMediaChange = (): void => {
            pushedSystemDark = null;
            applyAppearance(currentState, { persist: true, syncSystemBar: true });
          };
          if (typeof mql.addEventListener === "function") {
            mql.addEventListener("change", onMediaChange);
            cleanups.push(() => mql.removeEventListener("change", onMediaChange));
          } else if (typeof mql.addListener === "function") {
            mql.addListener(onMediaChange);
            cleanups.push(() => mql.removeListener(onMediaChange));
          }
        }
      } catch {
        // 忽略受限环境的 matchMedia 异常
      }
    }
  }

  const cleanup = (): void => {
    for (const fn of cleanups.splice(0)) {
      fn();
    }
    if (activeCleanup === cleanup) {
      activeCleanup = null;
    }
  };
  activeCleanup = cleanup;
  return cleanup;
}

export let lastBridgeSystemDark: boolean | null = null;

export let pushedSystemDark: boolean | null = null;

/**
 * 检测系统是否处于暗色模式：优先调用原生桥 `bridge.isSystemDarkMode()`，
 * 无原生桥时回退 `window.matchMedia("(prefers-color-scheme: dark)")`。
 */
export function isSystemDarkMode(): boolean {
  const bridge = getThemeBridge();
  if (typeof bridge?.isSystemDarkMode === "function") {
    try {
      // 必须以 bridge 为接收者直接调用方法
      const bridgeDark = Boolean(bridge.isSystemDarkMode());
      if (lastBridgeSystemDark !== null && bridgeDark !== lastBridgeSystemDark) {
        lastBridgeSystemDark = bridgeDark;
        pushedSystemDark = null;
        return bridgeDark;
      }
      lastBridgeSystemDark = bridgeDark;
      if (pushedSystemDark !== null) {
        return pushedSystemDark;
      }
      return bridgeDark;
    } catch {
      // 原生调用异常时继续回退
    }
  }

  if (pushedSystemDark !== null) {
    return pushedSystemDark;
  }

  if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
    try {
      return Boolean(window.matchMedia("(prefers-color-scheme: dark)")?.matches);
    } catch {
      return false;
    }
  }
  return false;
}
