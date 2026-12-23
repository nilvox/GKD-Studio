/** Split from selectorStrategies.ts — behavior preserved; public API is re-exported by ./selectorStrategies. */
import { GENERIC_ACTION_TEXT } from "../data/riskWords";
import { isDynamicCountdownText, isSkipLikeText } from "./countdownText";
import type { NormalizedSnapshotNode } from "../types/gkdSnapshot";
import type { SimpleSelector } from "../types/ruleDraft";
import { exactSelector } from "./selectorSerialize";

export function skipTextSelector(typeName?: string, rawText?: string): SimpleSelector {
  const trimmed = (rawText ?? "").trim();
  const textCondition: SimpleSelector["conditions"][number] =
    trimmed.endsWith("跳过") && !trimmed.startsWith("跳过")
      ? { attr: "text", op: "endsWith", value: "跳过" }
      : /^skip\b/i.test(trimmed)
        ? { attr: "text", op: "startsWith", value: trimmed.slice(0, 4) }
        : /\bskip$/i.test(trimmed)
          ? { attr: "text", op: "endsWith", value: trimmed.slice(-4) }
          : { attr: "text", op: "startsWith", value: "跳过" };

  return {
    typeName,
    conditions: [
      textCondition,
      { attr: "text.length", op: "lt", value: 10 },
      // 尺寸保护：教程 §5.3.2 + 研究报告建议，排除超大 CTA、列表项、搜索框。
      // 跳过按钮通常是小尺寸角落控件，宽 >500 或高 >300 的基本不是真跳过。
      { attr: "width", op: "lte", value: 500 },
      { attr: "height", op: "lte", value: 300 },
      { attr: "visibleToUser", op: "eq", value: true },
    ],
  };
}

export function selectorForTextNode(node: NormalizedSnapshotNode): SimpleSelector {
  if (node.attr.text && isDynamicCountdownText(node.attr.text)) {
    return skipTextSelector(shortTypeName(node), node.attr.text);
  }

  if (node.attr.text && !isMachineAssetText(node.attr.text)) {
    const dynPrefix = extractDynamicNumericPrefix(node.attr.text);
    if (dynPrefix) {
      return {
        typeName: shortTypeName(node),
        conditions: [{ attr: "text", op: "startsWith", value: dynPrefix }],
      };
    }
    return exactSelector("text", node.attr.text, shortTypeName(node));
  }

  if (node.attr.desc && !isMachineAssetText(node.attr.desc)) {
    return exactSelector("desc", node.attr.desc, shortTypeName(node));
  }

  if (node.attr.vid) {
    return exactSelector("vid", node.attr.vid, shortTypeName(node));
  }

  return exactSelector("id", node.attr.id ?? String(node.id), shortTypeName(node));
}

export function groupNameForContext(
  node: NormalizedSnapshotNode,
  fallback: string,
): string {
  const text = nodeText(node) ?? "";
  if (text.includes("权限")) return "权限提示";
  if (text.includes("通知")) return "通知提示";
  if (text.includes("更新") || text.includes("升级")) return "更新提示";
  if (text.includes("评价") || text.includes("评分") || text.includes("好评")) {
    return "评价提示";
  }
  if (text.includes("广告")) return "局部广告";
  if (text.includes("青少年")) return "青少年模式";
  return fallback;
}

export function shortTypeName(node: NormalizedSnapshotNode): string | undefined {
  const short = node.attr.name.slice(node.attr.name.lastIndexOf(".") + 1);
  if (!short || short === "View" || short === "FrameLayout" || short === "LinearLayout") {
    return undefined;
  }
  return short;
}

export function nodeText(node: NormalizedSnapshotNode): string | null {
  return semanticNodeText(node);
}

export function semanticNodeText(node: NormalizedSnapshotNode): string | null {
  if (node.attr.text && !isMachineAssetText(node.attr.text)) {
    return node.attr.text;
  }
  if (node.attr.desc && !isMachineAssetText(node.attr.desc)) {
    return node.attr.desc;
  }
  return null;
}

/** 排除图片格式后缀、CDN 文件名或资源哈希等非用户可读伪文本（如 "webp"、"O1CN01...jpg_"）。 */
export function isMachineAssetText(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return true;
  if (/^(?:webp|png|jpe?g|gif|svg|avif|bmp|mp4|json)$/i.test(trimmed)) {
    return true;
  }
  if (/^https?:\/\//i.test(trimmed)) return true;
  if (/^O1CN01[0-9A-Za-z_!-]{8,}/.test(trimmed)) return true;
  if (/\.(?:png|jpe?g|webp|gif|svg)(?:_\d+x\d+[^\s]*)?_?$/i.test(trimmed)) {
    return true;
  }
  return false;
}

export const KNOWN_SHORT_SEMANTIC_IDS = new Set([
  "ad", "ok", "no", "tv", "iv", "bt", "bg", "up", "go", "id",
  "btn", "txt", "img", "icn", "lbl", "msg", "nav", "tab", "bar",
  "dlg", "hdr", "ftr", "cnt", "lyt", "box", "row", "col", "src",
  "url", "tag", "num", "max", "min", "top", "btm", "lft", "rgt",
  "sdk", "app", "web", "vip", "pay", "buy", "cls", "del", "add",
  "sub", "opt", "cfg", "tip", "adv", "end", "new", "hot", "pop",
]);

/** 判断 id/vid 是否属于混淆构建产物或通用无意义占位符（换版本极易变化或全屏大量撞名）。 */
export function isObfuscatedResourceId(raw: string | null | undefined): boolean {
  if (!raw) return false;
  const short = (raw.includes(":id/") ? raw.split(":id/").pop() ?? raw : raw).trim();
  if (!short) return false;
  const lower = short.toLowerCase();
  if (
    lower === "obfuscated" ||
    lower === "0_resource_name_obfuscated" ||
    lower === "arg" ||
    lower === "pdd" ||
    lower.startsWith("unused_res_")
  ) {
    return true;
  }
  // 2~3 位字母数字混合短混淆码（如 2x1、c6n）
  if (/^[a-z0-9]{2,3}$/.test(lower) && /\d/.test(lower) && !/^v\d+$/.test(lower)) {
    return true;
  }
  // 3 字母纯辅音且不在常见 UI 缩写词表中（如 AndResGuard 生成的 dzp、rvc、hzx）
  if (
    /^[bcdfghjklmnpqrstvwxz]{3}$/.test(lower) &&
    !KNOWN_SHORT_SEMANTIC_IDS.has(lower)
  ) {
    return true;
  }
  return false;
}

export const HIGH_COLLISION_GENERIC_RESOURCES = new Set([
  "title", "tvtitle", "tv_title", "alerttitle", "dialog_title",
  "desc", "tvdesc", "tv_desc", "content", "tvcontent", "tv_content",
  "name", "tvname", "tv_name", "text", "tvtext", "tv_text",
  "button1", "button2", "text1", "text2",
]);

export function isHighCollisionGenericResource(raw: string | null | undefined): boolean {
  if (!raw) return false;
  const short = (raw.includes(":id/") ? raw.split(":id/").pop() ?? raw : raw)
    .trim()
    .toLowerCase();
  return HIGH_COLLISION_GENERIC_RESOURCES.has(short);
}

export function hasDynamicNumericPart(text: string): boolean {
  return /\d/.test(text);
}

/** 提取带可变数值/文件大小/天数后缀文案中的固定前缀（如 "查看原图（1.7M）" → "查看原图"）。 */
export function extractDynamicNumericPrefix(text: string): string | null {
  const trimmed = text.trim();
  const parenMatch = /^([\u4e00-\u9fa5A-Za-z]{2,10})[（(]\s*\d+(?:\.\d+)?\s*[A-Za-z%MBKGT天秒次个件条张]*\s*[）)]$/.exec(
    trimmed,
  );
  if (parenMatch?.[1]) return parenMatch[1];
  const suffixMatch = /^([\u4e00-\u9fa5]{3,10}?)\s*\d+(?:\.\d+)?\s*(?:天|秒|次|个|件|条|%|MB|KB|GB|M|K)$/i.exec(
    trimmed,
  );
  if (suffixMatch?.[1]) return suffixMatch[1];
  return null;
}

export function resourceText(node: NormalizedSnapshotNode): string {
  return node.attr.text ?? node.attr.desc ?? "";
}

export function isGenericText(text: string): boolean {
  return GENERIC_ACTION_TEXT.includes(text) || isDynamicCountdownText(text) || text.length <= 2;
}

export function semanticTextPrefix(
  text: string,
): { op: "startsWith" | "endsWith"; value: string } | null {
  const trimmed = text.trim();
  if (isSkipLikeText(trimmed)) {
    if (trimmed.endsWith("跳过") && !trimmed.startsWith("跳过")) {
      return { op: "endsWith", value: "跳过" };
    }
    if (/\bskip$/i.test(trimmed) && !/^skip\b/i.test(trimmed)) {
      return { op: "endsWith", value: trimmed.slice(-4) };
    }
    if (/^skip\b/i.test(trimmed)) {
      return { op: "startsWith", value: trimmed.slice(0, 4) };
    }
    return { op: "startsWith", value: "跳过" };
  }
  if (trimmed.startsWith("关闭")) return { op: "startsWith", value: "关闭" };
  if (trimmed.startsWith("取消")) return { op: "startsWith", value: "取消" };
  if (/^close\b/i.test(trimmed)) return { op: "startsWith", value: "Close" };
  return null;
}
