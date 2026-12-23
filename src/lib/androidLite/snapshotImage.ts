import type {
  NormalizedSnapshotNode,
  ParsedGkdSnapshot,
} from "../../types/gkdSnapshot";

export async function createSnapshotThumbnail(
  snapshot: ParsedGkdSnapshot,
): Promise<string | undefined> {
  return renderScaledSnapshotDataUrl(snapshot, 180, 320, 0.72, null);
}

export async function createAiMultimodalImage(
  snapshot: ParsedGkdSnapshot,
  highlightNode: NormalizedSnapshotNode | null,
): Promise<string | undefined> {
  return renderScaledSnapshotDataUrl(snapshot, 720, 1280, 0.84, highlightNode);
}

export async function renderScaledSnapshotDataUrl(
  snapshot: ParsedGkdSnapshot,
  maxWidth: number,
  maxHeight: number,
  quality: number,
  highlightNode: NormalizedSnapshotNode | null,
): Promise<string | undefined> {
  if (typeof document === "undefined") return undefined;
  if (!snapshot.screenshotUrl?.trim()) return undefined;

  return new Promise((resolve) => {
    const image = new Image();
    let settled = false;
    let timer: number | null = null;
    const finish = (value: string | undefined) => {
      if (settled) return;
      settled = true;
      if (timer !== null) window.clearTimeout(timer);
      image.onload = null;
      image.onerror = null;
      resolve(value);
    };
    timer = window.setTimeout(() => finish(undefined), 15_000);
    const src = snapshot.screenshotUrl;
    if (src && !src.startsWith("blob:") && !src.startsWith("data:")) {
      image.crossOrigin = "anonymous";
    }
    image.onload = () => {
      try {
        const ratio = Math.min(
          maxWidth / image.naturalWidth,
          maxHeight / image.naturalHeight,
          1,
        );
        const width = Math.max(1, Math.round(image.naturalWidth * ratio));
        const height = Math.max(1, Math.round(image.naturalHeight * ratio));
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const context = canvas.getContext("2d");
        if (!context) {
          finish(undefined);
          return;
        }
        context.drawImage(image, 0, 0, width, height);
        if (
          highlightNode &&
          snapshot.screenWidth > 0 &&
          snapshot.screenHeight > 0
        ) {
          const sx = width / snapshot.screenWidth;
          const sy = height / snapshot.screenHeight;
          const rx = highlightNode.attr.left * sx;
          const ry = highlightNode.attr.top * sy;
          const rawWidth =
            highlightNode.attr.right > highlightNode.attr.left
              ? highlightNode.attr.right - highlightNode.attr.left
              : highlightNode.attr.width;
          const rawHeight =
            highlightNode.attr.bottom > highlightNode.attr.top
              ? highlightNode.attr.bottom - highlightNode.attr.top
              : highlightNode.attr.height;
          const rw = Math.max(4, rawWidth * sx);
          const rh = Math.max(4, rawHeight * sy);
          context.strokeStyle = "#ff3b30";
          context.lineWidth = Math.max(2, Math.round(3 * ratio));
          context.strokeRect(rx, ry, rw, rh);
        }
        finish(canvas.toDataURL("image/jpeg", quality));
      } catch {
        finish(undefined);
      }
    };
    image.onerror = () => finish(undefined);
    image.src = src;
  });
}
