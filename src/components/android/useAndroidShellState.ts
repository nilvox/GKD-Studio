import { useRef, useState } from "react";
import { getResolvedAppearance, type ResolvedAppearance } from "../../lib/appearance";
import type { Announcement } from "../../lib/announcement";
import type { ParsedGkdSnapshot } from "../../types/gkdSnapshot";
import type { SheetSelectHostHandle } from "../SheetSelectHost";
import type { AndroidMainView, AndroidWorkspaceTab } from "./workspaceTypes";

// Shell and overlay UI state owned by AndroidLiteApp.
export function useAndroidShellState() {
  const [view, setView] = useState<AndroidMainView>("home");
  const viewRef = useRef<AndroidMainView>("home");
  viewRef.current = view;
  const mainScrollRef = useRef<HTMLElement | null>(null);
  const mainViewScrollRef = useRef<Record<Exclude<AndroidMainView, "workspace">, number>>({
    home: 0,
    library: 0,
    tests: 0,
    settings: 0,
  });
  const [appearance, setAppearance] = useState<ResolvedAppearance>(() => getResolvedAppearance());
  const [appearanceSheetOpen, setAppearanceSheetOpen] = useState(false);
  const [sheetSelectOpen, setSheetSelectOpen] = useState(false);
  const sheetSelectRef = useRef<SheetSelectHostHandle | null>(null);
  const [candidateDrawerOpen, setCandidateDrawerOpen] = useState(false);
  const [nodeTreeOpen, setNodeTreeOpen] = useState(false);
  const [snapshotImportOpen, setSnapshotImportOpen] = useState(false);
  const [localDeleteTarget, setLocalDeleteTarget] = useState<ParsedGkdSnapshot | null>(null);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [deletingSnapshots, setDeletingSnapshots] = useState(false);
  const [renamingSnapshotId, setRenamingSnapshotId] = useState<number | null>(null);
  const [renameDraft, setRenameDraft] = useState("");
  const [capabilitiesOpen, setCapabilitiesOpen] = useState(false);
  const [copied, setCopied] = useState<
    "scene" | "rule" | "draft" | "flowDraft" | "flowPrompt" | null
  >(null);
  const [activeTab, setActiveTab] = useState<AndroidWorkspaceTab>("scene");
  const [message, setMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const loadingCountRef = useRef(0);

  function beginLoading(): void {
    loadingCountRef.current += 1;
    setLoading(true);
  }

  function endLoading(): void {
    loadingCountRef.current = Math.max(0, loadingCountRef.current - 1);
    if (loadingCountRef.current === 0) {
      setLoading(false);
    }
  }

  const [updatePanelOpen, setUpdatePanelOpen] = useState(false);
  const [announcement, setAnnouncement] = useState<Announcement | null>(null);
  const [announcementModalOpen, setAnnouncementModalOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [hasUnreadAnnouncementDot, setHasUnreadAnnouncementDot] = useState(false);
  const [userFeedback, setUserFeedback] = useState<{
    snapshot: ParsedGkdSnapshot | null;
    snapshotId: number | null;
    snapshotLoading: boolean;
    snapshotError: string;
    ruleText: string;
    errors: string;
    page: string;
  } | null>(null);
  const feedbackSnapshotRequestRef = useRef(0);
  const feedbackSnapshotUrlRef = useRef<string | null>(null);
  const [logPageOpen, setLogPageOpen] = useState(false);
  const [testPageOpen, setTestPageOpen] = useState(false);

  return {
    view, setView, viewRef, mainScrollRef, mainViewScrollRef,
    appearance, setAppearance, appearanceSheetOpen, setAppearanceSheetOpen,
    sheetSelectOpen, setSheetSelectOpen, sheetSelectRef,
    candidateDrawerOpen, setCandidateDrawerOpen, nodeTreeOpen, setNodeTreeOpen,
    snapshotImportOpen, setSnapshotImportOpen, localDeleteTarget, setLocalDeleteTarget,
    deleteConfirmOpen, setDeleteConfirmOpen, deletingSnapshots, setDeletingSnapshots,
    renamingSnapshotId, setRenamingSnapshotId, renameDraft, setRenameDraft,
    capabilitiesOpen, setCapabilitiesOpen, copied, setCopied, activeTab, setActiveTab,
    message, setMessage, loading, setLoading, beginLoading, endLoading,
    updatePanelOpen, setUpdatePanelOpen, announcement, setAnnouncement,
    announcementModalOpen, setAnnouncementModalOpen, guideOpen, setGuideOpen,
    hasUnreadAnnouncementDot, setHasUnreadAnnouncementDot,
    userFeedback, setUserFeedback, feedbackSnapshotRequestRef, feedbackSnapshotUrlRef,
    logPageOpen, setLogPageOpen, testPageOpen, setTestPageOpen,
  };
}
