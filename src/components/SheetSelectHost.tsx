/**
 * 全局自定义下拉选择浮层。
 * 拦截页面内原生 <select> 的点按与键盘打开操作，改为贴合当前预设主题的底部选择卡片，
 * 并统一锁定 html/body 滚动，避免在 Android WebView 下出现系统老式单选框或背景滚动穿透。
 */
import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { Check, X } from "lucide-react";
import { useSheetResize } from "../lib/useSheetResize";
import "./SheetSelectHost.css";

export interface SheetSelectOption {
  value: string;
  label: string;
  searchText?: string;
}

export interface SheetSelectHostHandle {
  dismiss: () => boolean;
}

export interface SheetSelectHostProps {
  onOpenChange?: (open: boolean) => void;
}

interface SheetState {
  select: HTMLSelectElement;
  options: SheetSelectOption[];
  value: string;
  title: string;
}

const MAX_TITLE_LENGTH = 28;
const BACKDROP_GUARD_MS = 260;
export const CLOSE_ANIMATION_MS = 220;

export function findSelectedOptionIndex(
  options: readonly SheetSelectOption[],
  value: string,
): number {
  if (options.length === 0) return -1;
  const matched = options.findIndex((option) => option.value === value);
  return matched >= 0 ? matched : 0;
}

export function resolveNextSheetOptionIndex(
  key: string,
  currentIndex: number,
  optionCount: number,
): number | null {
  if (optionCount <= 0) return null;
  if (key === "ArrowDown") {
    return currentIndex < 0 ? 0 : (currentIndex + 1) % optionCount;
  }
  if (key === "ArrowUp") {
    return currentIndex <= 0 ? optionCount - 1 : currentIndex - 1;
  }
  if (key === "Home") {
    return 0;
  }
  if (key === "End") {
    return optionCount - 1;
  }
  return null;
}

function normalizeTitleText(raw: string | null | undefined): string {
  return (raw ?? "").replace(/\s+/g, " ").trim();
}

function readDirectLabelText(labelEl: Element): string {
  const childNodes = (labelEl as { childNodes?: ArrayLike<Node> }).childNodes;
  if (!childNodes || childNodes.length === 0) return "";
  const parts: string[] = [];
  for (let i = 0; i < childNodes.length; i += 1) {
    const node = childNodes[i];
    if (node.nodeType === 3) {
      const text = normalizeTitleText(node.textContent);
      if (text) parts.push(text);
    }
  }
  return parts.join(" ").trim();
}

/**
 * 提取下拉选择器的可用选项（过滤 disabled）。
 */
export function readSelectOptions(select: HTMLSelectElement): SheetSelectOption[] {
  const options = Array.from(select.options ?? []);
  return options
    .filter((option) => !option.disabled)
    .map((option) => {
      const text = (option.label || option.text || "").trim();
      const rawOption = option as unknown as {
        getAttribute?: (name: string) => string | null;
        dataset?: Record<string, string | undefined>;
      };
      const searchText =
        rawOption.dataset?.search ??
        rawOption.getAttribute?.("data-search") ??
        "";
      return {
        value: option.value,
        label: text || option.value,
        searchText: searchText || undefined,
      };
    });
}

/** 按选项显示文字、value 和 data-search 属性过滤节点下拉选项。 */
export function filterSheetSelectOptions(
  options: readonly SheetSelectOption[],
  query: string,
): SheetSelectOption[] {
  const keyword = query.trim().toLowerCase();
  if (!keyword) return [...options];
  return options.filter((option) =>
    [option.label, option.value, option.searchText ?? ""]
      .join("\n")
      .toLowerCase()
      .includes(keyword),
  );
}

/**
 * 推导底部选择浮层标题：
 * data-sheet-title → aria-label → 最近 <label> 内的 span/strong 或直接文本（<=28字）
 * → previousElementSibling（<=28字）→ 兜底「选择一个选项」。
 */
export function deriveSelectSheetTitle(select: HTMLSelectElement): string {
  const explicit = normalizeTitleText(select.getAttribute?.("data-sheet-title"));
  if (explicit) return explicit;

  const aria = normalizeTitleText(select.getAttribute?.("aria-label"));
  if (aria) return aria;

  const labelEl = select.closest?.("label");
  if (labelEl) {
    const titleNode = labelEl.querySelector?.("span, strong");
    const spanText = normalizeTitleText(titleNode?.textContent);
    if (spanText && spanText.length <= MAX_TITLE_LENGTH) {
      return spanText;
    }
    const directText = readDirectLabelText(labelEl);
    if (directText && directText.length <= MAX_TITLE_LENGTH) {
      return directText;
    }
  }

  const prevText = normalizeTitleText(select.previousElementSibling?.textContent);
  if (prevText && prevText.length <= MAX_TITLE_LENGTH) {
    return prevText;
  }

  return "选择一个选项";
}

/**
 * 判断元素是否是可以由 SheetSelectHost 接管的原生 <select>。
 */
export function isInterceptableSelect(
  element: EventTarget | null,
): element is HTMLSelectElement {
  if (!element || typeof element !== "object") return false;
  const candidate = element as Partial<HTMLSelectElement> & { tagName?: string };
  if (String(candidate.tagName ?? "").toUpperCase() !== "SELECT") return false;
  if (candidate.disabled || candidate.multiple) return false;
  if (candidate.hasAttribute?.("data-native-select")) return false;
  return readSelectOptions(candidate as HTMLSelectElement).length > 0;
}

/**
 * 通过原生 HTMLSelectElement.prototype.value setter 写回选项并派发 input + change，
 * 以确保 React 受控组件稳定收到变更事件。
 */
export function applyNativeSelectValue(
  select: HTMLSelectElement,
  value: string,
): void {
  const protoDescriptor =
    typeof HTMLSelectElement !== "undefined"
      ? Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")
      : undefined;
  const instanceProto = Object.getPrototypeOf(select);
  const fallbackDescriptor = instanceProto
    ? Object.getOwnPropertyDescriptor(instanceProto, "value")
    : undefined;
  const setter = protoDescriptor?.set ?? fallbackDescriptor?.set;

  if (setter) {
    setter.call(select, value);
  } else {
    select.value = value;
  }

  const EventCtor = select.ownerDocument?.defaultView?.Event ?? Event;
  select.dispatchEvent(new EventCtor("input", { bubbles: true }));
  select.dispatchEvent(new EventCtor("change", { bubbles: true }));
}

function findInterceptableSelect(target: EventTarget | null): HTMLSelectElement | null {
  if (!target || typeof target !== "object") return null;
  const node = target as {
    closest?: (selector: string) => Element | null;
    parentElement?: Element | null;
  };
  let select: Element | null = null;
  if (typeof node.closest === "function") {
    select = node.closest("select");
  } else if (node.parentElement && typeof node.parentElement.closest === "function") {
    select = node.parentElement.closest("select");
  }
  return isInterceptableSelect(select) ? select : null;
}

/**
 * 在捕获阶段挂载具名拦截器（mousedown / click / keydown），返回对称卸载函数，避免重复绑定或泄漏。
 */
export function attachSelectInterceptors(
  doc: Pick<Document, "addEventListener" | "removeEventListener">,
  onOpen: (select: HTMLSelectElement) => void,
): () => void {
  const handleMouseDown = (event: MouseEvent) => {
    if (event.button !== 0) return;
    const select = findInterceptableSelect(event.target);
    if (!select) return;
    // 阻断桌面与 WebView 在 mousedown/tap 阶段弹出原生下拉菜单，同时不影响页面触摸滑动。
    event.preventDefault();
  };

  const handleClick = (event: MouseEvent) => {
    const select = findInterceptableSelect(event.target);
    if (!select) return;
    event.preventDefault();
    event.stopPropagation();
    onOpen(select);
  };

  const handleKeyDown = (event: KeyboardEvent) => {
    const select = findInterceptableSelect(event.target);
    if (!select) return;
    if (
      event.key !== "Enter" &&
      event.key !== " " &&
      event.key !== "ArrowDown" &&
      event.key !== "ArrowUp"
    ) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    onOpen(select);
  };

  doc.addEventListener("mousedown", handleMouseDown as EventListener, true);
  doc.addEventListener("click", handleClick as EventListener, true);
  doc.addEventListener("keydown", handleKeyDown as EventListener, true);

  return () => {
    doc.removeEventListener("mousedown", handleMouseDown as EventListener, true);
    doc.removeEventListener("click", handleClick as EventListener, true);
    doc.removeEventListener("keydown", handleKeyDown as EventListener, true);
  };
}

export const SheetSelectHost = forwardRef<SheetSelectHostHandle, SheetSelectHostProps>(
  function SheetSelectHost({ onOpenChange }, ref) {
    const [sheet, setSheet] = useState<SheetState | null>(null);
    const [entered, setEntered] = useState(false);
    const [activeIndex, setActiveIndex] = useState(-1);
    const [query, setQuery] = useState("");
    const { panelRef, panelStyle, handleProps } = useSheetResize(Boolean(sheet));

    const sheetRef = useRef<SheetState | null>(null);
    const activeIndexRef = useRef(-1);
    activeIndexRef.current = activeIndex;
    const closingRef = useRef(false);
    const closeTimerRef = useRef<number | null>(null);
    const openRafRef = useRef<number | null>(null);
    const openedAtRef = useRef(0);
    const listboxRef = useRef<HTMLDivElement | null>(null);
    const optionButtonRefs = useRef<Array<HTMLButtonElement | null>>([]);
    const visibleOptions = sheet ? filterSheetSelectOptions(sheet.options, query) : [];
    const visibleOptionsRef = useRef<SheetSelectOption[]>(visibleOptions);
    visibleOptionsRef.current = visibleOptions;
    const onOpenChangeRef = useRef(onOpenChange);
    onOpenChangeRef.current = onOpenChange;

    const clearPendingTimers = useCallback(() => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
      if (openRafRef.current !== null) {
        window.cancelAnimationFrame(openRafRef.current);
        openRafRef.current = null;
      }
    }, []);

    const dismiss = useCallback((): boolean => {
      if (!sheetRef.current) return closingRef.current;
      clearPendingTimers();
      sheetRef.current = null;
      closingRef.current = true;
      setEntered(false);
      closeTimerRef.current = window.setTimeout(() => {
        closeTimerRef.current = null;
        closingRef.current = false;
        setSheet(null);
      }, CLOSE_ANIMATION_MS);
      return true;
    }, [clearPendingTimers]);

    const openFor = useCallback(
      (select: HTMLSelectElement) => {
        const options = readSelectOptions(select);
        if (options.length === 0) return;

        const active = document.activeElement;
        if (active && active !== select && typeof (active as HTMLElement).blur === "function") {
          (active as HTMLElement).blur();
        }

        clearPendingTimers();
        closingRef.current = false;
        openedAtRef.current = Date.now();
        const nextSheet: SheetState = {
          select,
          options,
          value: select.value,
          title: deriveSelectSheetTitle(select),
        };
        sheetRef.current = nextSheet;
        optionButtonRefs.current = [];
        setActiveIndex(findSelectedOptionIndex(options, select.value));
        setQuery("");
        setEntered(true);
        setSheet(nextSheet);

        openRafRef.current = window.requestAnimationFrame(() => {
          openRafRef.current = window.requestAnimationFrame(() => {
            openRafRef.current = null;
            setEntered(true);
          });
        });
      },
      [clearPendingTimers],
    );

    useImperativeHandle(
      ref,
      () => ({
        dismiss,
      }),
      [dismiss],
    );

    useEffect(() => attachSelectInterceptors(document, openFor), [openFor]);

    const isOpen = sheet !== null;

    useEffect(() => {
      onOpenChangeRef.current?.(isOpen);
    }, [isOpen]);

    useEffect(() => {
      if (!isOpen) return;

      const html = document.documentElement;
      const body = document.body;
      const prev = {
        htmlOverflow: html.style.overflow,
        htmlOverscroll: html.style.overscrollBehavior,
        bodyOverflow: body.style.overflow,
        bodyOverscroll: body.style.overscrollBehavior,
      };
      // 同时锁定 html 与 body，避免 html { overflow-x: clip } 时 body 锁定不传递给视口而穿透滚动底层页面。
      html.style.overflow = "hidden";
      html.style.overscrollBehavior = "none";
      body.style.overflow = "hidden";
      body.style.overscrollBehavior = "none";

      const handleKeyDown = (event: KeyboardEvent) => {
        if (event.key === "Escape") {
          event.preventDefault();
          dismiss();
          return;
        }
        const currentSheet = sheetRef.current;
        const options = visibleOptionsRef.current;
        if (!currentSheet || options.length === 0) return;

        const nextIndex = resolveNextSheetOptionIndex(
          event.key,
          activeIndexRef.current,
          options.length,
        );
        if (nextIndex !== null) {
          event.preventDefault();
          event.stopPropagation();
          setActiveIndex(nextIndex);
          const nextButton = optionButtonRefs.current[nextIndex];
          nextButton?.focus?.();
          nextButton?.scrollIntoView?.({ block: "nearest" });
          return;
        }

        if (
          (event.key === "Enter" || event.key === " ") &&
          event.target === listboxRef.current
        ) {
          const activeOption = options[activeIndexRef.current];
          if (!activeOption) return;
          event.preventDefault();
          event.stopPropagation();
          applyNativeSelectValue(currentSheet.select, activeOption.value);
          dismiss();
        }
      };
      window.addEventListener("keydown", handleKeyDown);

      return () => {
        window.removeEventListener("keydown", handleKeyDown);
        html.style.overflow = prev.htmlOverflow;
        html.style.overscrollBehavior = prev.htmlOverscroll;
        body.style.overflow = prev.bodyOverflow;
        body.style.overscrollBehavior = prev.bodyOverscroll;
      };
    }, [isOpen, dismiss]);

    useEffect(() => {
      if (!sheet) return;
      setActiveIndex(visibleOptions.length > 0 ? 0 : -1);
    }, [query]);

    useEffect(() => {
      if (!isOpen || !sheet) return;
      const initialIndex = findSelectedOptionIndex(sheet.options, sheet.value);
      const initialButton = optionButtonRefs.current[initialIndex];
      initialButton?.scrollIntoView?.({ block: "nearest" });
      initialButton?.focus?.({ preventScroll: true });
    }, [isOpen, sheet]);

    useEffect(
      () => () => {
        clearPendingTimers();
        if (sheetRef.current) {
          sheetRef.current = null;
          onOpenChangeRef.current?.(false);
        }
        closingRef.current = false;
      },
      [clearPendingTimers],
    );

    if (!sheet) return null;

    const choose = (option: SheetSelectOption) => {
      const current = sheetRef.current ?? sheet;
      if (!current) return;
      applyNativeSelectValue(current.select, option.value);
      dismiss();
    };

    return createPortal(
      <div
        className={`sheet-select-backdrop${entered ? " is-open" : ""}`}
        role="presentation"
        onClick={() => {
          if (Date.now() - openedAtRef.current < BACKDROP_GUARD_MS) return;
          dismiss();
        }}
      >
        <section
          ref={panelRef}
          style={panelStyle}
          aria-labelledby="sheet-select-title"
          aria-modal="true"
          className={`sheet-select-sheet${entered ? " is-open" : ""}`}
          role="dialog"
          onClick={(event) => event.stopPropagation()}
        >
          <div
            className="sheet-select-handle sheet-resize-handle"
            aria-hidden="true"
            {...handleProps}
          />
          <div className="sheet-select-head">
            <h2 id="sheet-select-title">{sheet.title}</h2>
            <button
              aria-label="关闭选项列表"
              className="android-icon-button sheet-select-close"
              type="button"
              onClick={dismiss}
            >
              <X size={18} />
            </button>
          </div>
          <label className="sheet-select-search">
            <span className="sheet-select-search-icon" aria-hidden="true">⌕</span>
            <input
              aria-label="搜索选项"
              autoComplete="off"
              placeholder="搜索 ID / vid / text / 类名"
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key !== "Enter") return;
                const option = visibleOptions[activeIndex >= 0 ? activeIndex : 0];
                if (!option) return;
                event.preventDefault();
                choose(option);
              }}
            />
          </label>
          <div
            ref={listboxRef}
            aria-activedescendant={
              activeIndex >= 0 && activeIndex < visibleOptions.length
                ? `sheet-select-option-${activeIndex}`
                : undefined
            }
            aria-labelledby="sheet-select-title"
            className="sheet-select-list"
            role="listbox"
            tabIndex={-1}
          >
            {visibleOptions.map((option, optionIndex) => {
              const selected = option.value === sheet.value;
              const optionId = `sheet-select-option-${optionIndex}`;
              return (
                <button
                  key={`${option.value || "__empty__"}-${optionIndex}`}
                  id={optionId}
                  ref={(node) => {
                    optionButtonRefs.current[optionIndex] = node;
                  }}
                  aria-selected={selected}
                  className={`sheet-select-option${selected ? " is-selected" : ""}`}
                  role="option"
                  type="button"
                  onFocus={() => setActiveIndex(optionIndex)}
                  onClick={() => choose(option)}
                >
                  <span className="sheet-select-indicator" aria-hidden="true">
                    {selected ? <Check size={14} /> : null}
                  </span>
                  <span className="sheet-select-label">{option.label}</span>
                  {selected ? <span className="sheet-select-current">当前</span> : null}
                </button>
              );
            })}
            {visibleOptions.length === 0 ? (
              <div className="sheet-select-empty">
                没有匹配的选项，试试 ID、vid 或文字
              </div>
            ) : null}
          </div>
        </section>
      </div>,
      document.body,
    );
  },
);
