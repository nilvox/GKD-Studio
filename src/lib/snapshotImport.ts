/**
 * 快照导入：支持 GKD 的 snapshot.zip 和分享链接。
 *
 * ZIP 结构（官方 inspect 导出）：
 *   snapshot.json + screenshot.png / screenshot.webp / screenshot.jpg
 * 也支持外层 zip 里再套多个 <id>.zip 的批量导出。
 *
 * 分享链接：
 *   https://i.gkd.li/import/<id>
 *   https://i.gkd.li/i/<id>
 *   https://f.gkd.li/<id>
 *   https://github.com/.../files/<id>/file.zip
 * 实际文件：https://github.com/user-attachments/files/<id>/file.zip
 */
import { unzipSync } from "fflate";
import type { ParsedGkdSnapshot, RawGkdSnapshot } from "../types/gkdSnapshot";
import { normalizeSnapshot } from "./snapshotNormalize";
import { readBlobAsArrayBuffer } from "./blobBytes";

const MAX_ZIP_BYTES = 80 * 1024 * 1024;
const MAX_ENTRIES = 1500;
const MAX_SINGLE_ENTRY_BYTES = 32 * 1024 * 1024;
const MAX_UNZIPPED_BYTES = 160 * 1024 * 1024;
const MAX_JSON_BYTES = 16 * 1024 * 1024;
const IMPORT_TIMEOUT_MS = 25_000;

const LINK_PATTERNS = [
  /^https?:\/\/i\.gkd\.li\/import\/(\d+)\/?$/,
  /^https?:\/\/i\.gkd\.li\/i\/(\d+)\/?$/,
  /^https?:\/\/f\.gkd\.li\/(\d+)\/?$/,
  /^https?:\/\/github\.com\/[^/]+\/[^/]+\/files\/(\d+)\/file\.zip$/,
  /^https?:\/\/github\.com\/user-attachments\/files\/(\d+)\/file\.zip$/,
];

export function getSnapshotImportId(url: string): number | null {
  for (const pattern of LINK_PATTERNS) {
    const match = url.trim().match(pattern);
    if (match) return Number(match[1]);
  }
  return null;
}

function importFileUrl(importId: number): string {
  return `https://github.com/user-attachments/files/${importId}/file.zip`;
}

function proxyUrls(importId: number): string[] {
  const raw = importFileUrl(importId);
  return [
    `https://gh-proxy.com/${raw}`,
    raw,
    `https://ghproxy.net/${raw}`,
    `https://ghfast.top/${raw}`,
  ];
}

async function fetchBytes(url: string): Promise<Uint8Array> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), IMPORT_TIMEOUT_MS);
  try {
    const response = await fetch(url, { signal: controller.signal, redirect: "follow" });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const buffer = await response.arrayBuffer();
    if (buffer.byteLength > MAX_ZIP_BYTES) throw new Error("ZIP 文件太大");
    return new Uint8Array(buffer);
  } finally {
    window.clearTimeout(timer);
  }
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer as ArrayBuffer;
}

function isZip(bytes: Uint8Array): boolean {
  return bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b;
}

function screenshotMime(name: string): string {
  if (name.endsWith(".webp")) return "image/webp";
  if (name.endsWith(".jpg") || name.endsWith(".jpeg")) return "image/jpeg";
  return "image/png";
}

function findEntry(entries: Record<string, Uint8Array>, suffixes: string[]): string | null {
  return Object.keys(entries).find((name) =>
    suffixes.some((suffix) => name.toLowerCase().endsWith(suffix)),
  ) ?? null;
}

function extractFromZip(
  bytes: Uint8Array,
  sourceName: string,
  depth = 0,
  budget = { entries: 0, bytes: 0 },
): ParsedGkdSnapshot[] {
  if (depth > 2) return [];
  const entries = unzipSync(bytes, {
    filter: (file) => {
      budget.entries += 1;
      if (budget.entries > MAX_ENTRIES) throw new Error("ZIP 条目过多");
      if (file.originalSize > MAX_SINGLE_ENTRY_BYTES) {
        throw new Error("ZIP 单个文件解压后过大");
      }
      budget.bytes += file.originalSize;
      if (budget.bytes > MAX_UNZIPPED_BYTES) throw new Error("ZIP 解压后总体积过大");
      return true;
    },
  });
  const names = Object.keys(entries);

  const jsonName = findEntry(entries, [".json"]);
  const imageName = findEntry(entries, [".png", ".webp", ".jpg", ".jpeg"]);
  if (jsonName && imageName) {
    if (entries[jsonName].byteLength > MAX_JSON_BYTES) throw new Error("snapshot.json 过大");
    const raw = JSON.parse(new TextDecoder().decode(entries[jsonName])) as RawGkdSnapshot;
    if (!raw || !Array.isArray(raw.nodes)) throw new Error("snapshot.json 缺少 nodes");
    const imageBytes = entries[imageName];
    const blob = new Blob([toArrayBuffer(imageBytes)], {
      type: screenshotMime(imageName),
    });
    const screenshotUrl = URL.createObjectURL(blob);
    return [
      normalizeSnapshot(
        raw,
        screenshotUrl,
        sourceName || String(jsonName),
      ),
    ];
  }

  const nested = names.filter((name) => name.toLowerCase().endsWith(".zip"));
  const result: ParsedGkdSnapshot[] = [];
  for (const name of nested) {
    result.push(...extractFromZip(entries[name], sourceName || name, depth + 1, budget));
  }
  return result;
}

export async function importSnapshotsFromZip(
  blob: Blob,
  sourceName: string,
): Promise<ParsedGkdSnapshot[]> {
  if (blob.size > MAX_ZIP_BYTES) throw new Error("ZIP 文件太大");
  const bytes = new Uint8Array(await readBlobAsArrayBuffer(blob));
  if (!isZip(bytes)) throw new Error("不是有效的 ZIP 文件");
  const snapshots = extractFromZip(bytes, sourceName);
  if (snapshots.length === 0) {
    throw new Error("ZIP 里没有 snapshot.json + 截图");
  }
  return snapshots;
}

async function resolveImportIdFromSnapshotLink(
  snapshotId: number,
): Promise<number | null> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), IMPORT_TIMEOUT_MS);
  try {
    const response = await fetch(
      `https://api.gkd.li/snapshot-detect/getImportId?id=${snapshotId}`,
      { signal: controller.signal },
    );
    if (!response.ok) return null;
    const value: unknown = await response.json();
    return typeof value === "number" && Number.isSafeInteger(value) ? value : null;
  } finally {
    window.clearTimeout(timer);
  }
}

export async function importSnapshotsFromLink(
  input: string,
): Promise<ParsedGkdSnapshot[]> {
  let url = input.trim();
  if (!url) throw new Error("请填写快照链接");
  if (/^(i\.gkd\.li|f\.gkd\.li|github\.com)\//i.test(url)) {
    url = "https://" + url;
  }
  const snapshotMatch = url.match(/\/snapshot\/(\d+)/);
  let importId = getSnapshotImportId(url);
  if (importId === null && snapshotMatch) {
    importId = await resolveImportIdFromSnapshotLink(Number(snapshotMatch[1]));
    if (importId === null) {
      throw new Error("这个审查页快照还没有生成 ZIP 分享链接，请用 /import/ 或 /i/ 链接");
    }
  }
  if (importId !== null) {
    let lastError: unknown = null;
    for (const attempt of proxyUrls(importId)) {
      try {
        return await importSnapshotsFromZip(
          new Blob([toArrayBuffer(await fetchBytes(attempt))]),
          `分享快照 ${importId}`,
        );
      } catch (error) {
        lastError = error;
      }
    }
    throw new Error(
      "下载快照失败：" +
        (lastError instanceof Error ? lastError.message : String(lastError)),
    );
  }
  if (!/^https?:\/\//i.test(url)) throw new Error("链接必须以 http(s) 开头");
  try {
    return await importSnapshotsFromZip(
      new Blob([toArrayBuffer(await fetchBytes(url))]),
      url,
    );
  } catch (error) {
    throw new Error(
      "下载快照失败：" + (error instanceof Error ? error.message : String(error)),
    );
  }
}
