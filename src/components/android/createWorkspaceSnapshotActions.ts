import { RULE_SETTINGS_PRESETS } from "../../data/ruleSettings";
import { resolveCustomScenarioSettings } from "../../lib/customScenario";
import { shouldShowSnapshotOpeningState } from "../../lib/androidLiteFlow";
import { debugLog } from "../../lib/debugLog";
import { createDeviceApiClient, extractDeviceOrigins } from "../../lib/deviceApi";
import { pickExistingNode, pickNodeAtPoint } from "../../lib/nodePicker";
import { normalizeSnapshot } from "../../lib/snapshotNormalize";
import { screenshotMimeType } from "../../lib/screenshotFormat";
import { buildSnapshotExport, saveExportedFile } from "../../lib/snapshotExport";
import { persistSnapshotNames } from "../../lib/snapshotNames";
import { writeMirroredPref } from "../../lib/nativePrefs";
import type { DeviceSnapshotSummary, ParsedGkdSnapshot } from "../../types/gkdSnapshot";
import { reconcileActivity } from "../../lib/androidLite/candidateText";
import type { WorkspaceScope } from "./actionScopeTypes";
import type { AndroidLiteActions, WorkspaceActions } from "./actionContracts";

// Workspace snapshot actions, split from createWorkspaceActions.ts. Cross-group calls go through the composed action registry.
export function createWorkspaceSnapshotActions(
  scope: WorkspaceScope,
  actions: AndroidLiteActions,
): Pick<WorkspaceActions, "connect" | "refreshSnapshots" | "exportSnapshotFromHome" | "loadDeviceSnapshot" | "deleteLocalSnapshot" | "handleImportedSnapshots" | "openSnapshot" | "clearAiCandidateState" | "startRenameSnapshot" | "commitRenameSnapshot" | "cancelRenameSnapshot" | "toggleSnapshotSelection"> {
  const { BROWSER_PREVIEW, beginLoading, changeMainView, client, clientRef, connectInputRef, connectionAttemptRef, customScenarios, deviceUrl, endLoading, exportingSnapshotId, inlineSyncError, inlineTestingRef, libraryTestRef, pickResult, renameDraft, scenarioId, selectedCandidateId, selectedSnapshotId, setActiveAiSessionId, setActiveTab, setAiCandidates, setAiGeneratedMode, setAiSwipeDraftOverride, setClient, setConnectEditorOpen, setConnectError, setDeviceUrl, setExportingSnapshotId, setExternalAiCandidates, setExternalAiMode, setExternalAiSessionId, setLocalDeleteTarget, setLocalSnapshots, setMessage, setOpeningId, setPickResult, setRenameDraft, setRenamingSnapshotId, setRuleSettings, setSelectedAiCandidateId, setSelectedCandidateId, setSelectedSnapshotId, setSelectedSnapshotIds, setSnapshot, setSnapshotImportOpen, setSnapshotMemory, setSnapshotNames, setSnapshots, setWorkspaceMode, snapshot, snapshotLoadSeqRef, snapshotMemory, snapshotNames } = scope;

async function connect(): Promise<void> {
    const trimmedUrl = deviceUrl.trim();
    if (!trimmedUrl) {
      setConnectError("请填写 GKD HTTP 服务地址，例如 127.0.0.1:8888");
      window.requestAnimationFrame(() => connectInputRef.current?.focus());
      return;
    }
    const origins = extractDeviceOrigins(trimmedUrl);
    if (origins.length === 0) {
      setConnectError("地址格式无效，请输入如 127.0.0.1:8888 或完整 http:// 地址");
      window.requestAnimationFrame(() => connectInputRef.current?.focus());
      return;
    }
    const origin = origins[0];
    setConnectError("");

    const attempt = ++connectionAttemptRef.current;
    beginLoading();
    setMessage(null);
    clientRef.current = null;
    setClient(null);
    try {
      const nextClient = await createDeviceApiClient(origin);
      const nextSnapshots = await nextClient.getSnapshots();
      if (attempt !== connectionAttemptRef.current) return;
      clientRef.current = nextClient;
      setClient(nextClient);
      setSnapshots(nextSnapshots);
      setSelectedSnapshotId(nextSnapshots[0]?.id ? String(nextSnapshots[0].id) : "");
      setSelectedSnapshotIds(new Set());
      setDeviceUrl(nextClient.origin);
      setConnectEditorOpen(false);
      setConnectError("");
      if (!BROWSER_PREVIEW.fixtureUrl) {
        try {
          writeMirroredPref("gkd-rule-builder-device-url", nextClient.origin);
        } catch {
          // 记住设备地址失败不阻断已建立的连接。
        }
      }
      const connectedVersion = nextClient.serverInfo.gkdAppInfo?.versionName;
      actions.showMainTransient(connectedVersion ? `已连接 GKD ${connectedVersion}` : "已连接 GKD");
      debugLog("network", "connect:ok", nextClient.origin, {
        serverInfo: nextClient.serverInfo,
        snapshotCount: nextSnapshots.length,
      });
      if (
        libraryTestRef.current ||
        inlineTestingRef.current.items.some((item) => item.status === "testing") ||
        inlineSyncError !== null
      ) {
        void actions.syncInlineTestsToGkd(inlineTestingRef.current);
      }
    } catch (cause) {
      if (attempt !== connectionAttemptRef.current) return;
      const msg = cause instanceof Error ? cause.message : "连接设备失败";
      debugLog("error", "connect:fail", msg);
      setMessage(msg);
    } finally {
      endLoading();
    }
  }

async function refreshSnapshots(): Promise<void> {
    if (!client) {
      await connect();
      return;
    }

    beginLoading();
    setMessage(null);
    try {
      const nextSnapshots = await client.getSnapshots();
      setSnapshots(nextSnapshots);
      setSelectedSnapshotId((current) => {
        if (nextSnapshots.some((item) => String(item.id) === current)) return current;
        return nextSnapshots[0]?.id ? String(nextSnapshots[0].id) : "";
      });
      setSelectedSnapshotIds((current) => {
        const availableIds = new Set(nextSnapshots.map((item) => item.id));
        return new Set([...current].filter((id) => availableIds.has(id)));
      });
      actions.showMainTransient(`刷新成功：${nextSnapshots.length} 条快照`);
      debugLog("snapshot", "refresh:ok", `${nextSnapshots.length} snapshots`, {
        snapshotCount: nextSnapshots.length,
        selectedSnapshotId: selectedSnapshotId,
      });
    } catch (cause) {
      const msg = cause instanceof Error ? cause.message : "刷新快照失败";
      debugLog("error", "refresh:fail", msg);
      setMessage(msg);
    } finally {
      endLoading();
    }
  }

async function exportSnapshotFromHome(item: DeviceSnapshotSummary): Promise<void> {
    if (!client || exportingSnapshotId !== null) return;

    setExportingSnapshotId(item.id);
    setMessage(null);
    try {
      const [raw, screenshot] = await Promise.all([
        client.getSnapshot(item.id),
        client.getScreenshot(item.id),
      ]);
      const parsed = normalizeSnapshot(raw, "", `设备快照 ${item.id}`);
      const screenshotType = screenshotMimeType(new Uint8Array(screenshot));
      const files = buildSnapshotExport(
        parsed,
        new Date(),
        snapshotNames[String(item.id)],
        screenshotType,
      );
      await saveExportedFile(
        files.screenshotName,
        new Blob([screenshot], { type: screenshotType }),
      );
      await saveExportedFile(
        files.markdownName,
        new Blob([files.markdownContent], { type: "text/markdown" }),
      );
      actions.showMainTransient(`已导出：${files.markdownName} + 截图`);
      debugLog("snapshot", "export:ok", `id=${item.id}`, {
        id: item.id,
        appId: parsed.appId,
        nodeCount: parsed.nodes.length,
      });
    } catch (cause) {
      const msg = cause instanceof Error ? cause.message : "导出快照失败";
      debugLog("error", "export:fail", msg, { id: item.id });
      setMessage(msg);
    } finally {
      setExportingSnapshotId(null);
    }
  }

async function loadDeviceSnapshot(
    id: number | string = selectedSnapshotId,
    targetClient = client,
  ): Promise<void> {
    if (!targetClient || !id) return;

    const requestSeq = ++snapshotLoadSeqRef.current;
    const numericId = Number(id);
    if (shouldShowSnapshotOpeningState("flow-canvas")) {
      setOpeningId(numericId);
    }
    setMessage(null);
    try {
      const nextSnapshot = await targetClient.loadSnapshot(numericId);
      if (requestSeq !== snapshotLoadSeqRef.current) {
        URL.revokeObjectURL(nextSnapshot.screenshotUrl);
        return;
      }
      openSnapshot(nextSnapshot);
      setSelectedSnapshotId(String(numericId));
      setMessage(null);
      debugLog("snapshot", "load:ok", `id=${numericId} appId=${nextSnapshot.appId}`, {
        id: numericId,
        appId: nextSnapshot.appId,
        activityId: nextSnapshot.activityId,
        nodeCount: nextSnapshot.nodes.length,
      });
    } catch (cause) {
      if (requestSeq !== snapshotLoadSeqRef.current) return;
      const msg = cause instanceof Error ? cause.message : "加载快照失败";
      debugLog("error", "load:fail", msg, { id });
      setMessage(msg);
    } finally {
      if (requestSeq === snapshotLoadSeqRef.current) setOpeningId(null);
    }
  }

function deleteLocalSnapshot(target: ParsedGkdSnapshot): void {
    const urlsToRevoke = new Set<string>();
    if (target.screenshotUrl) urlsToRevoke.add(target.screenshotUrl);
    if (snapshot?.id === target.id && snapshot.screenshotUrl) {
      urlsToRevoke.add(snapshot.screenshotUrl);
    }
    setLocalSnapshots((current) => current.filter((item) => item.id !== target.id));
    setSnapshotMemory((current) => {
      const next = { ...current };
      delete next[String(target.id)];
      return next;
    });
    if (snapshot?.id === target.id) {
      setSnapshot(null);
      setPickResult(null);
      setSelectedCandidateId(null);
      changeMainView("home");
    }
    urlsToRevoke.forEach((url) => URL.revokeObjectURL(url));
    setLocalDeleteTarget(null);
    actions.showMainTransient("已删除本地快照");
  }

function handleImportedSnapshots(snapshots: ParsedGkdSnapshot[]): void {
    const importedIds = new Set(snapshots.map((next) => next.id));
    const urlsToRevoke = new Set<string>();
    scope.localSnapshots.forEach((item) => {
      if (importedIds.has(item.id) && item.screenshotUrl) {
        urlsToRevoke.add(item.screenshotUrl);
      }
    });
    setLocalSnapshots((current) => {
      return [
        ...snapshots,
        ...current.filter((item) => !importedIds.has(item.id)),
      ];
    });
    urlsToRevoke.forEach((url) => URL.revokeObjectURL(url));
    setSnapshotImportOpen(false);
    openSnapshot(snapshots[0]);
    actions.showMainTransient(`已导入 ${snapshots.length} 条快照`);
  }

function openSnapshot(nextSnapshot: ParsedGkdSnapshot): void {
    const previousSnapshot = snapshot;
    if (previousSnapshot) {
      setSnapshotMemory((current) => ({
        ...current,
        [String(previousSnapshot.id)]: {
          point: pickResult?.point ?? null,
          nodeId: pickResult?.pickedNode.id,
          selectedCandidateId,
        },
      }));
    }
    const remembered = snapshotMemory[String(nextSnapshot.id)] ?? null;
    const rememberedNode = remembered?.nodeId === undefined ? undefined
      : nextSnapshot.nodeById.get(remembered.nodeId);
    const rememberedPick = rememberedNode ? pickExistingNode(nextSnapshot, rememberedNode)
      : remembered?.point ? pickNodeAtPoint(nextSnapshot, remembered.point) : null;
    if (
      previousSnapshot &&
      !previousSnapshot.sourceName.startsWith("本地导入") &&
      !previousSnapshot.sourceName.startsWith("分享快照")
    ) {
      URL.revokeObjectURL(previousSnapshot.screenshotUrl);
    }
    setSnapshot(nextSnapshot);
    setPickResult(rememberedPick);
    setSelectedCandidateId(remembered?.selectedCandidateId ?? null);
    // 切到新快照时清掉上一张快照残留的 AI 候选 / 选区，避免旧 AI 提示还停在新画布上。
    clearAiCandidateState();
    actions.clearAllTransientMessages();
    setWorkspaceMode("single");
    changeMainView("workspace");
    setActiveTab("scene");
    setRuleSettings((current) => {
      const nextPreset = RULE_SETTINGS_PRESETS.find((item) => item.id === scenarioId);
      if (nextPreset) {
        const built = nextPreset.build(nextSnapshot);
        return current.swipeDraft
          ? { ...built, swipeDraft: current.swipeDraft }
          : built;
      }
      const customScenario = customScenarios.find((item) => item.id === scenarioId);
      if (customScenario) {
        const built = resolveCustomScenarioSettings(customScenario, nextSnapshot);
        return built.action !== "swipe" && !built.swipeDraft && current.swipeDraft
          ? { ...built, swipeDraft: current.swipeDraft }
          : built;
      }
      return reconcileActivity(current, previousSnapshot, nextSnapshot);
    });
  }

function clearAiCandidateState(): void {
    setSelectedAiCandidateId(null);
    setAiCandidates([]);
    setAiGeneratedMode(null);
    setActiveAiSessionId(null);
    setExternalAiCandidates([]);
    setExternalAiMode(null);
    setExternalAiSessionId(null);
    setAiSwipeDraftOverride(null);
  }

function startRenameSnapshot(item: DeviceSnapshotSummary): void {
    setRenamingSnapshotId(item.id);
    setRenameDraft(snapshotNames[String(item.id)] ?? "");
  }

function commitRenameSnapshot(id: number): void {
    const nextName = renameDraft.trim();
    const next = { ...snapshotNames };
    if (nextName) {
      next[String(id)] = nextName;
    } else {
      delete next[String(id)];
    }
    setSnapshotNames(next);
    persistSnapshotNames(next);
    setRenamingSnapshotId(null);
    setRenameDraft("");
    actions.showMainTransient(nextName ? `已命名为「${nextName}」` : "已恢复默认名称");
  }

function cancelRenameSnapshot(): void {
    setRenamingSnapshotId(null);
    setRenameDraft("");
  }

function toggleSnapshotSelection(id: number): void {
    setSelectedSnapshotIds((current) => {
      const next = new Set(current);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }

  return { connect, refreshSnapshots, exportSnapshotFromHome, loadDeviceSnapshot, deleteLocalSnapshot, handleImportedSnapshots, openSnapshot, clearAiCandidateState, startRenameSnapshot, commitRenameSnapshot, cancelRenameSnapshot, toggleSnapshotSelection };
}
