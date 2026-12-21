import { describe, expect, it } from "vitest";
import { filterSheetSelectOptions, readSelectOptions } from "./SheetSelectHost";

describe("select sheet search", () => {
  it("matches label, value and node data-search text", () => {
    const options = [
      { value: "1", label: "#1 搜索", searchText: "btn_search com.demo:id/search" },
      { value: "2", label: "#2 跳过", searchText: "skip com.demo:id/skip" },
    ];
    expect(filterSheetSelectOptions(options, "vid").length).toBe(0);
    expect(filterSheetSelectOptions(options, "btn_search").map((item) => item.value)).toEqual(["1"]);
    expect(filterSheetSelectOptions(options, "search").map((item) => item.value)).toEqual(["1"]);
    expect(filterSheetSelectOptions(options, "2").map((item) => item.value)).toEqual(["2"]);
  });

  it("reads data-search from an option for richer node search", () => {
    const option = {
      value: "42",
      label: "#42 确定",
      text: "#42 确定",
      disabled: false,
      getAttribute: (name: string) =>
        name === "data-search" ? "确定 com.demo:id/ok ok" : null,
    };
    const select = { options: [option] } as unknown as HTMLSelectElement;
    expect(readSelectOptions(select)).toEqual([
      {
        value: "42",
        label: "#42 确定",
        searchText: "确定 com.demo:id/ok ok",
      },
    ]);
  });
});
