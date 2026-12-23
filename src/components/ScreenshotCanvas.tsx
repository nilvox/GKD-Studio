/**
 * 截图画布组件。
 * 显示 gkd 快照的截图，支持两种交互模式：
 * - click（桌面版）：鼠标点一下 = 选中目标
 * - dragMagnifier（安卓版）：手指拖动一个 2.6 倍放大镜，松手 = 选中目标
 * 选中后绘制节点框（picked/hit/support 三种颜色）。
 */

export { isSwipeStartInSystemEdgeZone } from "./screenshotCanvasGeometry";
export { ScreenshotCanvas } from "./screenshotCanvasMain";
export type { ScreenshotSwipeOverlay } from "./screenshotCanvasTypes";
