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
