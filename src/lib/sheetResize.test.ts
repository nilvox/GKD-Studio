import { describe, expect, it } from "vitest";
import {
  computeKeyboardResizedSheetHeight,
  computeResizedSheetHeight,
} from "./sheetResize";

describe("sheet resize", () => {
  it("moves with the drag distance and keeps the result at the release position", () => {
    expect(
      computeResizedSheetHeight({
        startHeight: 700,
        startY: 800,
        currentY: 650,
        viewportHeight: 900,
        minHeight: 160,
      }),
    ).toBe(850);
  });

  it("clamps at the minimum and viewport height", () => {
    const base = {
      startHeight: 500,
      startY: 500,
      viewportHeight: 900,
      minHeight: 160,
    };
    expect(
      computeResizedSheetHeight({ ...base, currentY: 900 }),
    ).toBe(160);
    expect(
      computeResizedSheetHeight({ ...base, currentY: 0 }),
    ).toBe(900);
  });

  it("adjusts sheet height with keyboard keys and clamps", () => {
    const base = { currentHeight: 500, viewportHeight: 900, minHeight: 160 };
    expect(computeKeyboardResizedSheetHeight({ ...base, key: "ArrowUp" })).toBe(524);
    expect(computeKeyboardResizedSheetHeight({ ...base, key: "ArrowDown" })).toBe(476);
    expect(computeKeyboardResizedSheetHeight({ ...base, key: "Home" })).toBe(160);
    expect(computeKeyboardResizedSheetHeight({ ...base, key: "End" })).toBe(900);
    expect(computeKeyboardResizedSheetHeight({ ...base, key: "Escape" })).toBe(500);
  });
});
