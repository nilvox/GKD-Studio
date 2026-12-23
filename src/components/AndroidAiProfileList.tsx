import type { AiModelProfile } from "../lib/aiModel";

export interface AndroidAiProfileListProps {
  profiles: AiModelProfile[];
  draftId: string;
  draftIsNewProfile: boolean;
  onSelectProfile: (profile: AiModelProfile) => void;
  onCreateNewProfile: () => void;
}

export function AndroidAiProfileList({
  profiles,
  draftId,
  draftIsNewProfile,
  onSelectProfile,
  onCreateNewProfile,
}: AndroidAiProfileListProps) {
  return (
    <div className="android-ai-profile-list">
      {profiles.map((profile) => (
        <button
          key={profile.id}
          className={[
            "android-ai-profile-chip",
            profile.id === draftId ? "android-ai-profile-active" : "",
          ]
            .filter(Boolean)
            .join(" ")}
          type="button"
          onClick={() => onSelectProfile(profile)}
        >
          <strong>{profile.name}</strong>
          <span>{profile.config.model}</span>
        </button>
      ))}
      <button
        className={[
          "android-ai-profile-chip",
          draftIsNewProfile ? "android-ai-profile-active" : "",
        ]
          .filter(Boolean)
          .join(" ")}
        type="button"
        onClick={onCreateNewProfile}
      >
        <strong>新配置</strong>
        <span>添加</span>
      </button>
    </div>
  );
}
