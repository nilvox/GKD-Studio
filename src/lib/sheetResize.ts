/** 底部抽屉拖动时的尺寸计算纯函数。 */
export function computeResizedSheetHeight({
  startHeight,
  startY,
  currentY,
  viewportHeight,
  minHeight,
}: {
  startHeight: number;
  startY: number;
  currentY: number;
  viewportHeight: number;
  minHeight: number;
}): number {
  const maxHeight = Math.max(minHeight, viewportHeight);
  const next = startHeight + (startY - currentY);
  return Math.round(Math.min(maxHeight, Math.max(minHeight, next)));
}

/** 键盘调整抽屉高度：↑ 放大，↓ 缩小，Home 最小，End 最大。 */
export function computeKeyboardResizedSheetHeight({
  currentHeight,
  key,
  viewportHeight,
  minHeight,
}: {
  currentHeight: number;
  key: string;
  viewportHeight: number;
  minHeight: number;
}): number {
  const maxHeight = Math.max(minHeight, viewportHeight);
  let next = currentHeight;
  if (key === "ArrowUp") next = currentHeight + 24;
  else if (key === "ArrowDown") next = currentHeight - 24;
  else if (key === "Home") next = minHeight;
  else if (key === "End") next = maxHeight;
  return Math.round(Math.min(maxHeight, Math.max(minHeight, next)));
}
