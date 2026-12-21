import { afterEach, describe, expect, it, vi } from "vitest";
import { zipSync, strToU8 } from "fflate";
import type { RawGkdSnapshot } from "../types/gkdSnapshot";
import {
  getSnapshotImportId,
  importSnapshotsFromZip,
} from "./snapshotImport";

function fixture(): RawGkdSnapshot {
  return {
    id: 17963691632,
    appId: "com.demo",
    activityId: "com.demo.Main",
    screenWidth: 1080,
    screenHeight: 2400,
    isLandscape: false,
    nodes: [
      {
        id: 0,
        pid: -1,
        idQf: null,
        textQf: null,
        attr: {
          id: null,
          vid: null,
          name: "FrameLayout",
          text: null,
          desc: null,
          clickable: false,
          focusable: false,
          checkable: false,
          checked: false,
          editable: false,
          longClickable: false,
          visibleToUser: true,
          left: 0,
          top: 0,
          right: 1080,
          bottom: 2400,
          width: 1080,
          height: 2400,
          childCount: 0,
          index: 0,
          depth: 0,
        },
      },
    ],
  };
}

function buildZip(): Uint8Array {
  const png = new Uint8Array([137, 80, 78, 71, 1, 2, 3]);
  return zipSync({
    "snapshot.json": strToU8(JSON.stringify(fixture())),
    "screenshot.png": png,
  });
}

describe("snapshot import", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("parses GKD share link ids", () => {
    expect(getSnapshotImportId("https://i.gkd.li/import/12505276")).toBe(12505276);
    expect(getSnapshotImportId("https://i.gkd.li/i/12505276")).toBe(12505276);
    expect(
      getSnapshotImportId(
        "https://github.com/user-attachments/files/12505276/file.zip",
      ),
    ).toBe(12505276);
    expect(getSnapshotImportId("https://i.gkd.li/snapshot/12505276")).toBeNull();
  });

  it("imports snapshot.json + screenshot.png", async () => {
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:import-test");
    const bytes = buildZip();
    const buffer = bytes.buffer.slice(
      bytes.byteOffset,
      bytes.byteOffset + bytes.byteLength,
    ) as ArrayBuffer;
    const snapshots = await importSnapshotsFromZip(
      new Blob([buffer]),
      "snapshot.zip",
    );
    expect(snapshots).toHaveLength(1);
    expect(snapshots[0].appId).toBe("com.demo");
    expect(snapshots[0].nodes).toHaveLength(1);
    expect(snapshots[0].screenshotUrl).toBe("blob:import-test");
    expect(snapshots[0].sourceName).toBe("snapshot.zip");
  });
});
