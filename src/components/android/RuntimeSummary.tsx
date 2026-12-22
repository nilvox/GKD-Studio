import type { RuleSettings } from "../../types/ruleDraft";
import { resolveSwipeDraftToArg, formatSwipeSummary } from "../../lib/swipeGuardrails";

export function RuntimeSummary({ settings }: { settings: RuleSettings }) {
  const swipeResolved =
    settings.action === "swipe"
      ? resolveSwipeDraftToArg(settings.swipeDraft)
      : null;
  return (
    <div className="android-runtime-grid">
      {settings.action === "swipe" && (
        <span>
          {swipeResolved?.ok
            ? `滑动（${formatSwipeSummary(swipeResolved.swipeArg)}）`
            : "滑动（轨迹待修正）"}
        </span>
      )}
      {settings.action === "swipe" &&
        settings.actionDelay !== null &&
        settings.actionDelay !== undefined && (
          <span>delay: {settings.actionDelay}</span>
        )}
      <span>group: {settings.groupName || "-"}</span>
      <span>activity: {settings.activityIds || "留空"}</span>
      <span>matchTime: {settings.matchTime ?? "留空"}</span>
      <span>max: {settings.actionMaximum ?? "留空"}</span>
      <span>cd: {settings.actionCd ?? "留空"}</span>
      <span>reset: {settings.resetMatch || "留空"}</span>
    </div>
  );
}
