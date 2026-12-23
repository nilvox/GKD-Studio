import { useEffect, useRef, useState } from "react";
import { FileArchive, Link2, Loader2, X } from "lucide-react";
import { ModalLayer } from "./ModalLayer";
import type { ParsedGkdSnapshot } from "../types/gkdSnapshot";
import {
  importSnapshotsFromLink,
  importSnapshotsFromZip,
} from "../lib/snapshotImport";
import "./SnapshotImportDialog.css";

export interface SnapshotImportDialogProps {
  onClose: () => void;
  onImported: (snapshots: ParsedGkdSnapshot[]) => void;
}

export function SnapshotImportDialog({
  onClose,
  onImported,
}: SnapshotImportDialogProps) {
  const [link, setLink] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const fileRef = useRef<HTMLInputElement | null>(null);
  const generationRef = useRef(0);

  useEffect(() => {
    const previousBack = window.__GkdAndroidBack;
    window.__GkdAndroidBack = () => {
      if (!busy) onClose();
    };
    return () => {
      window.__GkdAndroidBack = previousBack;
    };
  }, [busy, onClose]);

  useEffect(() => () => {
    generationRef.current += 1;
  }, []);

  async function finish(importTask: Promise<ParsedGkdSnapshot[]>) {
    const generation = ++generationRef.current;
    setBusy(true);
    setError("");
    try {
      const snapshots = await importTask;
      if (generation !== generationRef.current) return;
      if (snapshots.length === 0) throw new Error("没有导入到快照");
      onImported(snapshots);
    } catch (cause) {
      if (generation === generationRef.current) {
        setError(cause instanceof Error ? cause.message : String(cause));
      }
    } finally {
      if (generation === generationRef.current) setBusy(false);
    }
  }

  return (
    <ModalLayer>
    <div
      className="snapshot-import-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (!busy && event.target === event.currentTarget) onClose();
      }}
    >
      <section
        aria-label="导入快照"
        aria-modal="true"
        className="snapshot-import-panel"
        role="dialog"
      >
        <div className="snapshot-import-head">
          <div>
            <h2>导入快照</h2>
            <p>支持 GKD 分享链接或本地 snapshot.zip</p>
          </div>
          <button
            aria-label="关闭导入"
            className="android-icon-button"
            disabled={busy}
            type="button"
            onClick={onClose}
          >
            <X size={18} />
          </button>
        </div>

        <form
          className="snapshot-import-section"
          onSubmit={(event) => {
            event.preventDefault();
            if (!busy) void finish(importSnapshotsFromLink(link));
          }}
        >
          <label className="snapshot-import-label" htmlFor="snapshot-import-link">
            <Link2 size={15} />
            快照链接
          </label>
          <div className="snapshot-import-row">
            <input
              id="snapshot-import-link"
              className="android-input"
              placeholder="https://i.gkd.li/import/12345678 或 i.gkd.li/i/..."
              type="text"
              value={link}
              onChange={(event) => {
                setLink(event.target.value);
                if (error) setError("");
              }}
            />
            <button
              className="android-button android-button-primary"
              disabled={busy || !link.trim()}
              type="submit"
            >
              {busy ? <Loader2 className="spin" size={15} /> : <Link2 size={15} />}
              导入
            </button>
          </div>
          <p className="snapshot-import-hint">
            支持 /import/、/i/、审查页 /snapshot/（需已生成分享 ZIP）和 GitHub 附件链接。
          </p>
        </form>

        <div className="snapshot-import-divider"><span>或</span></div>

        <div className="snapshot-import-section">
          <span className="snapshot-import-label">
            <FileArchive size={15} />
            本地 ZIP
          </span>
          <button
            className="snapshot-import-file"
            disabled={busy}
            type="button"
            onClick={() => fileRef.current?.click()}
          >
            {busy ? <Loader2 className="spin" size={18} /> : <FileArchive size={18} />}
            <span>选择 snapshot.zip 文件</span>
          </button>
          <input
            ref={fileRef}
            accept=".zip,application/zip,application/x-zip-compressed"
            hidden
            type="file"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) {
                void finish(
                  importSnapshotsFromZip(file, `本地导入 · ${file.name}`),
                );
              }
            }}
          />
          <p className="snapshot-import-hint">
            支持单条 snapshot.zip，也支持外层打包多条快照的批量 ZIP。
          </p>
        </div>

        {error && <p className="snapshot-import-error" role="alert">{error}</p>}
      </section>
    </div>
    </ModalLayer>
  );
}
