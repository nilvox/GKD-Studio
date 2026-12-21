/**
 * 文本中间变量切分（v0.2.7 移植版）：
 * 只提取稳定前缀/后缀，生成 text^= / text$= 组合，避免把中间动态数字写死。
 */
const VARIABLE_PATTERN =
  /\d+(?:[.,:：]\d+)*\s*(?:TB|GB|MB|KB|B|T|G|M|K|%|％|s|S|sec|ms|秒|毫秒|分钟|分|小时|天|次|人|元|块|万|亿|km|cm|mm|m|℃|°C|折)?/g;

export interface TextAnchorInfo {
  prefix: string | null;
  suffix: string | null;
  hasVariable: boolean;
  variableCount: number;
}

export function analyzeTextAnchors(raw: string): TextAnchorInfo {
  const text = raw.trim();
  if (!text) return { prefix: null, suffix: null, hasVariable: false, variableCount: 0 };
  const matches = Array.from(text.matchAll(new RegExp(VARIABLE_PATTERN.source, "g"))).filter(
    (match) => match.index !== undefined && match[0].length > 0,
  );
  if (matches.length === 0) {
    return { prefix: null, suffix: null, hasVariable: false, variableCount: 0 };
  }
  const first = matches[0];
  const last = matches[matches.length - 1];
  const prefix = text.slice(0, first.index ?? 0).trim();
  const suffix = text.slice((last.index ?? 0) + last[0].length).trim();
  return {
    prefix: prefix.length >= 2 ? prefix : null,
    suffix: suffix.length >= 2 ? suffix : null,
    hasVariable: true,
    variableCount: matches.length,
  };
}
