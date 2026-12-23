/** Split from userFeedbackDiagnostics.ts — behavior preserved; public API is re-exported by ./userFeedbackDiagnostics. */
import type { FeedbackLayoutAuditItem } from "./userFeedbackTypes";
import { MAX_LAYOUT_ANCESTOR_DEPTH, MAX_LAYOUT_AUDIT_ITEMS, MAX_LAYOUT_COMPUTED_STYLE_CALLS, MAX_LAYOUT_SCAN_ELEMENTS } from "./feedbackDiagnosticsShared";

/**
 * 扫描当前页面的零宽/省略号截断元素，仅记录标签名、类名与像素尺寸，绝不读取或返回任何文本内容。
 */
export function collectDomLayoutAudit(
  doc?: Document | null,
): FeedbackLayoutAuditItem[] {
  if (!doc || typeof doc.querySelectorAll !== "function") return [];
  const win = doc.defaultView;
  if (!win || typeof win.getComputedStyle !== "function") return [];

  let computedStyleCalls = 0;
  const readStyle = (el: Element) => {
    if (computedStyleCalls >= MAX_LAYOUT_COMPUTED_STYLE_CALLS) return null;
    computedStyleCalls += 1;
    return win.getComputedStyle(el);
  };

  const isRendered = (el: Element): boolean => {
    let cur: Element | null = el;
    let depth = 0;
    while (cur) {
      if (depth >= MAX_LAYOUT_ANCESTOR_DEPTH) return false;
      const style = readStyle(cur);
      if (!style) return false;
      if (style.display === "none" || style.visibility === "hidden") return false;
      cur = cur.parentElement;
      depth += 1;
    }
    return true;
  };

  const items: FeedbackLayoutAuditItem[] = [];
  const all = doc.querySelectorAll("*");
  const scanLimit = Math.min(all.length, MAX_LAYOUT_SCAN_ELEMENTS);
  for (let i = 0; i < scanLimit && items.length < MAX_LAYOUT_AUDIT_ITEMS; i += 1) {
    if (computedStyleCalls >= MAX_LAYOUT_COMPUTED_STYLE_CALLS) break;
    const el = all[i];
    if (!el || el.closest?.(".user-feedback-backdrop")) continue;
    const tag = el.tagName ? el.tagName.toLowerCase() : "";
    if (
      !tag ||
      tag === "html" ||
      tag === "head" ||
      tag === "body" ||
      tag === "script" ||
      tag === "style" ||
      tag === "meta" ||
      tag === "link" ||
      tag === "title" ||
      tag === "svg" ||
      tag === "path"
    ) {
      continue;
    }
    // 仅检测是否包含可见文本节点，绝不保存或上报任何文本内容。
    let hasOwnText = false;
    const children = el.childNodes;
    for (let c = 0; c < children.length; c += 1) {
      const child = children[c];
      if (
        child.nodeType === 3 &&
        child.nodeValue &&
        child.nodeValue.trim().length > 0
      ) {
        hasOwnText = true;
        break;
      }
    }
    if (!hasOwnText) continue;
    if (!isRendered(el)) continue;

    const style = readStyle(el);
    if (!style) break;
    const rect = el.getBoundingClientRect();
    const zeroSize = rect.width <= 0.5 || rect.height <= 0.5;
    const ellipsisTruncated =
      style.textOverflow === "ellipsis" &&
      (style.overflowX === "hidden" || style.overflowX === "clip") &&
      el.scrollWidth > el.clientWidth + 1;
    if (!zeroSize && !ellipsisTruncated) continue;

    const rawClass =
      typeof el.className === "string"
        ? el.className.trim().replace(/\s+/g, " ")
        : "";
    items.push({
      tag: tag.slice(0, 40),
      className: rawClass.slice(0, 120),
      width: Math.max(0, Math.round(rect.width)),
      height: Math.max(0, Math.round(rect.height)),
      scrollWidth: Math.max(0, Math.round(el.scrollWidth)),
      clientWidth: Math.max(0, Math.round(el.clientWidth)),
    });
  }
  return items;
}
