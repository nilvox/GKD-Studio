/**
 * Chromium 74 兼容的 Blob/File 读取。
 * Blob.prototype.arrayBuffer 到 Chrome 76 才提供，旧 WebView 必须回退 FileReader。
 */
export function readBlobAsArrayBuffer(blob: Blob): Promise<ArrayBuffer> {
  const modern = (blob as Blob & { arrayBuffer?: () => Promise<ArrayBuffer> }).arrayBuffer;
  if (typeof modern === "function") {
    try {
      return modern.call(blob);
    } catch {
      // 某些 WebView 暴露了不可用实现，继续回退 FileReader。
    }
  }
  return new Promise<ArrayBuffer>((resolve, reject) => {
    if (typeof FileReader === "undefined") {
      reject(new Error("当前 WebView 不支持读取本地文件"));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (reader.result instanceof ArrayBuffer) resolve(reader.result);
      else reject(new Error("读取文件失败"));
    };
    reader.onerror = () => reject(reader.error ?? new Error("读取文件失败"));
    reader.readAsArrayBuffer(blob);
  });
}
