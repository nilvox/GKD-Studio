/**
 * L2 领域纯函数：复制组装面板使用的基础文本解析。
 * 组件只处理输入状态与显示，列表/URL/数字解析集中在这里。
 */
export function parseUrlText(text: string): string[] {
  return [...new Set(
    text
      .split(/[\s,，]+/g)
      .map((item) => item.trim())
      .filter(Boolean),
  )];
}

export function parseIdList(raw: string): string[] {
  return [...new Set(raw.split(/[,，;；\s]+/).map((item) => item.trim()).filter(Boolean))];
}

export function listText(values: string[] | undefined): string {
  return (values ?? []).join("\n");
}

export function parseLines(text: string): string[] | undefined {
  const values = [...new Set(
    text.split(/[\n,，]+/g).map((item) => item.trim()).filter(Boolean),
  )];
  return values.length > 0 ? values : undefined;
}

export function parseNumberList(text: string): number[] | undefined {
  const values = [
    ...new Set(
      text
        .split(/[\n,，\s]+/g)
        .map((item) => item.trim())
        .filter(Boolean)
        .map(Number)
        .filter(Number.isFinite),
    ),
  ];
  return values.length > 0 ? values : undefined;
}
