/** 将逗号或换行分隔的 activityIds 设置文本拆分为去空白的非空数组。 */
export function parseActivityIdsSetting(raw: string | undefined): string[] {
  if (!raw) return [];
  return raw
    .split(/[,，\r\n]+/)
    .map((item) => item.trim())
    .filter(Boolean);
}
