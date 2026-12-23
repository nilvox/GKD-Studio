import {
  FileText,
  Layers,
  ListOrdered,
  SlidersHorizontal,
  Sparkles,
  } from "lucide-react";
















































































import type { AndroidWorkspaceTab } from "./workspaceTypes";
export function AndroidWorkspaceTabs({
  activeTab,
  flowMode,
  onChange,
}: {
  activeTab: AndroidWorkspaceTab;
  flowMode: boolean;
  onChange: (tab: AndroidWorkspaceTab) => void;
}) {
  const tabs: Array<{
    id: AndroidWorkspaceTab;
    label: string;
    Icon: typeof SlidersHorizontal;
  }> = [
    { id: "scene" as const, label: "场景", Icon: SlidersHorizontal },
    { id: "candidates" as const, label: "候选", Icon: Layers },
    { id: "prompt" as const, label: "Prompt", Icon: FileText },
    ...(flowMode
      ? [{ id: "steps" as const, label: "步骤", Icon: ListOrdered }]
      : []),
    { id: "ai" as const, label: "AI", Icon: Sparkles },
  ];

  return (
    <nav className="android-workspace-tabs" aria-label="工作区标签">
      {tabs.map(({ id, label, Icon }) => (
        <button
          key={id}
          aria-pressed={activeTab === id}
          className={activeTab === id ? "android-tab-active" : ""}
          type="button"
          onClick={() => onChange(id)}
        >
          <Icon aria-hidden="true" size={16} />
          <span>{label}</span>
        </button>
      ))}
    </nav>
  );
}
