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

  it("ignores extra manifest.json and preview.png entries", async () => {
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:import-exact");
    const png = new Uint8Array([137, 80, 78, 71, 9, 9, 9]);
    const bytes = zipSync({
      "manifest.json": strToU8(JSON.stringify({ title: "not a snapshot" })),
      "preview.png": png,
      "snapshot.json": strToU8(JSON.stringify(fixture())),
      "screenshot.png": png,
    });
    const buffer = bytes.buffer.slice(
      bytes.byteOffset,
      bytes.byteOffset + bytes.byteLength,
    ) as ArrayBuffer;
    const snapshots = await importSnapshotsFromZip(new Blob([buffer]), "mixed.zip");
    expect(snapshots).toHaveLength(1);
    expect(snapshots[0].appId).toBe("com.demo");
  });

  it("revokes created blob URLs when a later nested zip is invalid", async () => {
    const png = new Uint8Array([137, 80, 78, 71, 1]);
    const validZip = zipSync({
      "snapshot.json": strToU8(JSON.stringify(fixture())),
      "screenshot.png": png,
    });
    const invalidZip = zipSync({
      "snapshot.json": strToU8(JSON.stringify({ ...fixture(), nodes: "invalid" })),
      "screenshot.png": png,
    });
    const bytes = zipSync({
      "one.zip": validZip,
      "two.zip": invalidZip,
    });
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:partial-import");
    const revoke = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    const buffer = bytes.buffer.slice(
      bytes.byteOffset,
      bytes.byteOffset + bytes.byteLength,
    ) as ArrayBuffer;
    await expect(
      importSnapshotsFromZip(new Blob([buffer]), "batch.zip"),
    ).rejects.toThrow(/nodes/);
    expect(revoke).toHaveBeenCalledWith("blob:partial-import");
  });
});
