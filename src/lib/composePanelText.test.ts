import { describe, expect, it } from "vitest";
import { parseGlobalAppsText, normalizeGlobalApps } from "./gkdGlobalScope";
import { parseIdList, parseLines, parseNumberList, parseUrlText } from "./composePanelText";

describe("compose panel pure parsing helpers", () => {
  it("deduplicates URL, activity and number lists", () => {
    expect(parseUrlText("https://a.test/1 https://a.test/1\nhttps://b.test/2")).toEqual([
      "https://a.test/1",
      "https://b.test/2",
    ]);
    expect(parseIdList("com.a.Main, com.b.Main;com.a.Main")).toEqual([
      "com.a.Main",
      "com.b.Main",
    ]);
    expect(parseLines("a\nb，a")).toEqual(["a", "b"]);
    expect(parseNumberList("10, 20，10 bad")).toEqual([10, 20]);
  });

  it("parses global apps JSON5 and reports precise errors", () => {
    expect(parseGlobalAppsText("")).toEqual({ apps: undefined });
    expect(parseGlobalAppsText('[{id: "com.demo", enable: false, activityIds: ["A"]}]')).toEqual({
      apps: [{ id: "com.demo", enable: false, activityIds: ["A"] }],
    });
    expect(parseGlobalAppsText("{bad")).toEqual({ error: expect.stringContaining("JSON5") });
    expect(parseGlobalAppsText('[{"id": "x", "enable": "yes"}]')).toEqual({
      error: expect.stringContaining("enable"),
    });
    expect(normalizeGlobalApps([{ id: "  com.demo  " }, { id: "" }])).toEqual([
      { id: "com.demo" },
    ]);
  });
});
