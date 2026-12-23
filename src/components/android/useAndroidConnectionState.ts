import { useRef, useState } from "react";
import type { DeviceApiClient } from "../../lib/deviceApi";
import type { ParsedGkdSnapshot } from "../../types/gkdSnapshot";
import type { DeviceSnapshotSummary } from "../../types/gkdSnapshot";
import { loadSnapshotNames, type SnapshotNameMap } from "../../lib/snapshotNames";
import { readMirroredPref } from "../../lib/nativePrefs";
import {
  loadSnapshotWorkspaceMemory,
  type SnapshotWorkspaceMemory,
} from "../../lib/androidLite/storage";

// Device connection and snapshot data state owned by AndroidLiteApp.
export function useAndroidConnectionState(browserPreview: { fixtureUrl: string }) {
  const [deviceUrl, setDeviceUrl] = useState(
    () => browserPreview.fixtureUrl
      || readMirroredPref("gkd-rule-builder-device-url")
      || "",
  );
  const [connectEditorOpen, setConnectEditorOpen] = useState(false);
  const [connectError, setConnectError] = useState("");
  const connectInputRef = useRef<HTMLInputElement | null>(null);
  const [client, setClient] = useState<DeviceApiClient | null>(null);
  const clientRef = useRef<DeviceApiClient | null>(null);
  const connectionAttemptRef = useRef(0);
  const previewAutoConnectRef = useRef(false);
  const [localSnapshots, setLocalSnapshots] = useState<ParsedGkdSnapshot[]>([]);
  const [snapshots, setSnapshots] = useState<DeviceSnapshotSummary[]>([]);
  const [selectedSnapshotId, setSelectedSnapshotId] = useState("");
  const [selectedSnapshotIds, setSelectedSnapshotIds] = useState<Set<number>>(() => new Set());
  const [snapshot, setSnapshot] = useState<ParsedGkdSnapshot | null>(null);
  const [snapshotNames, setSnapshotNames] = useState<SnapshotNameMap>(loadSnapshotNames);
  const [snapshotMemory, setSnapshotMemory] = useState<Record<string, SnapshotWorkspaceMemory>>(loadSnapshotWorkspaceMemory);
  const [redactSnapshot, setRedactSnapshot] = useState<ParsedGkdSnapshot | null>(null);
  const [redactLoading, setRedactLoading] = useState(false);
  const redactRequestSeqRef = useRef(0);
  const [openingId, setOpeningId] = useState<number | null>(null);
  const [exportingSnapshotId, setExportingSnapshotId] = useState<number | null>(null);
  const [openingFlow, setOpeningFlow] = useState(false);
  const [flowPreparing, setFlowPreparing] = useState(false);
  const snapshotLoadSeqRef = useRef(0);

  return {
    deviceUrl, setDeviceUrl, connectEditorOpen, setConnectEditorOpen,
    connectError, setConnectError, connectInputRef, client, setClient, clientRef,
    connectionAttemptRef, previewAutoConnectRef, localSnapshots, setLocalSnapshots,
    snapshots, setSnapshots, selectedSnapshotId, setSelectedSnapshotId,
    selectedSnapshotIds, setSelectedSnapshotIds, snapshot, setSnapshot,
    snapshotNames, setSnapshotNames, snapshotMemory, setSnapshotMemory,
    redactSnapshot, setRedactSnapshot, redactLoading, setRedactLoading,
    redactRequestSeqRef, openingId, setOpeningId, exportingSnapshotId,
    setExportingSnapshotId, openingFlow, setOpeningFlow, flowPreparing,
    setFlowPreparing, snapshotLoadSeqRef,
  };
}
