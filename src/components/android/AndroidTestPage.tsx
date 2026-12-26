import { useMemo } from "react";
import { ListChecks, RefreshCw } from "lucide-react";
import {
  GKD_SWIPE_TRAJECTORY_HINT,
  rulePrimarySelectorsForCheck,
} from "../../lib/aiUiShared";
import {
  formatCompactContext,
  isInlineItemImported,
} from "../../lib/androidLite/snapshot";
import type {
  InlineAiSession,
  InlineRuleTestItem,
  InlineTestStatus,
} from "../../lib/inlineRuleTesting";
import type { TestSubscriptionDraft } from "../../lib/testSubscription";
import { inlineStatusLabel } from "../../lib/inlineTestStatusLabels";

export function AndroidTestPage({
  aiSessions,
  embedded = false,
  importingItemIds,
  items,
  loading,
  syncError,
  testSubscription,
  onClearFinished,
  onClose,
  onDelete,
  onEnd,
  onEndAll,
  onImport,
  onMark,
  onRestart,
  onRetrySync,
  onFeedback,
}: {
  aiSessions: InlineAiSession[];
  embedded?: boolean;
  importingItemIds: Set<string>;
  items: InlineRuleTestItem[];
  loading: boolean;
  syncError: string | null;
  testSubscription: TestSubscriptionDraft;
  onClearFinished: () => void;
  onClose: () => void;
  onDelete: (itemId: string) => void;
  onEnd: (itemId: string) => void;
  onEndAll: () => void;
  onImport: (item: InlineRuleTestItem) => void;
  onMark: (
    itemId: string,
    status: Exclude<InlineTestStatus, "idle" | "testing">,
  ) => void;
  onRestart: (itemId: string) => void;
  onRetrySync: () => void;
  onFeedback: (item: InlineRuleTestItem) => void;
}) {
  const sessionMap = useMemo(
    () => new Map(aiSessions.map((session) => [session.id, session])),
    [aiSessions],
  );
  const activeItems = items.filter((item) => item.status === "testing");
  const finishedCount = items.length - activeItems.length;
  const importableCount = items.filter(
    (item) => item.canImport && !isInlineItemImported(testSubscription, item),
  ).length;
  const hasSwipeRule = items.some((item) =>
    item.app.groups.some((group) =>
      Boolean(group.action === "swipe" || group.swipeArg) ||
      group.rules.some(
        (rule) =>
          (rule.action ?? group.action) === "swipe" ||
          Boolean(rule.swipeArg ?? group.swipeArg),
      ),
    ),
  );

  return (
    <section
      aria-label="当前测试"
      aria-modal={embedded ? undefined : "true"}
      className={embedded ? "gkd-tests-embedded" : "android-manager-page"}
      role={embedded ? undefined : "dialog"}
    >
      <div className={embedded ? "gkd-tests-embedded-head" : "android-manager-head"}>
        <div>
          <h2>当前测试</h2>
          <span>
            正在测试 {activeItems.length} 条 / 已完成 {finishedCount} 条 / 可导入 {importableCount} 条
          </span>
        </div>
        {!embedded && (
          <button
            aria-label="关闭当前测试"
            className="android-icon-button"
            type="button"
            onClick={onClose}
          >
            ×
          </button>
        )}
      </div>
      <div className="android-manager-body android-test-manager-body">
        {hasSwipeRule && (
          <p className="gkd-swipe-hint">{GKD_SWIPE_TRAJECTORY_HINT}</p>
        )}
        {syncError && (
          <div className="android-ai-warning inline-test-sync-error" role="alert">
            <span>{syncError}</span>
            <button
              className="android-button android-button-primary"
              disabled={loading}
              type="button"
              onClick={onRetrySync}
            >
              <RefreshCw size={14} />
              重试同步 GKD
            </button>
          </div>
        )}
        {items.length > 0 && (
          <div className="android-manager-actions">
            <button
              className="android-button"
              disabled={loading || activeItems.length === 0}
              type="button"
              onClick={onEndAll}
            >
              全部结束测试 ({activeItems.length})
            </button>
            <button
              className="android-button android-button-danger"
              disabled={loading || finishedCount === 0}
              type="button"
              onClick={onClearFinished}
            >
              清理已完成/无效 ({finishedCount})
            </button>
          </div>
        )}
        {items.length > 0 ? (
          <div className="inline-test-list manager">
          {items.map((item) => {
            const context = formatCompactContext(item);
            const session = item.aiSessionId ? sessionMap.get(item.aiSessionId) : undefined;
            const roundNumber = item.generation ?? session?.generation;
            const isOutdatedRound = Boolean(
              session &&
                item.generation !== undefined &&
                session.generation > item.generation,
            );
            const imported = isInlineItemImported(testSubscription, item);
            const isImporting = importingItemIds.has(item.id);
            const selectors = item.app.groups.flatMap((group) =>
              group.rules.flatMap((rule) => rulePrimarySelectorsForCheck(rule)),
            );
            const sourceBadge =
              item.source === "ai-candidate"
                ? `${session?.source === "external" ? "外部 AI" : "内置 AI"}${
                    roundNumber && roundNumber > 0 ? ` · 第 ${roundNumber} 轮` : ""
                  }`
                : item.mode === "flow"
                  ? "多步流程"
                  : `本地候选${item.selectorIndex !== undefined ? ` #${item.selectorIndex}` : ""}`;

            return (
              <div
                key={item.id}
                className={[
                  "inline-test-item",
                  "manager",
                  isOutdatedRound ? "inline-test-item-outdated" : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
              >
                <span className="android-session-row-thumb">
                  {item.thumbnailUrl ? (
                    <img alt="" src={item.thumbnailUrl} />
                  ) : (
                    <ListChecks size={17} />
                  )}
                </span>
                <span className="inline-test-main">
                  <span className="inline-test-title-row">
                    <strong>{context.appName}</strong>
                    <span className="status-badge neutral">{sourceBadge}</span>
                    {isOutdatedRound && (
                      <span className="status-badge medium">旧轮次</span>
                    )}
                    {syncError && item.status === "testing" && (
                      <span className="status-badge high">待同步 GKD</span>
                    )}
                    {imported && (
                      <span className="status-badge success">已导入</span>
                    )}
                  </span>
                  <small>
                    {item.title} · {context.nodeLabel}
                    {item.summary ? ` · ${item.summary}` : ""}
                  </small>
                  {selectors[0] && (
                    <code className="inline-test-selector-preview">
                      {selectors[0]}
                    </code>
                  )}
                </span>
                <span className={`inline-test-status status-${item.status}`}>
                  {inlineStatusLabel(item.status)}
                </span>
                <div className="inline-test-actions">
                  {item.status === "testing" ? (
                    <>
                      <button
                        className="primary"
                        disabled={loading}
                        type="button"
                        onClick={() => onMark(item.id, "valid")}
                      >
                        有效
                      </button>
                      <button
                        disabled={loading}
                        type="button"
                        onClick={() => onMark(item.id, "invalid")}
                      >
                        无效
                      </button>
                      <button
                        disabled={loading}
                        type="button"
                        onClick={() => onEnd(item.id)}
                      >
                        结束测试
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        disabled={loading}
                        type="button"
                        onClick={() => onRestart(item.id)}
                      >
                        重新测试
                      </button>
                      {item.status !== "valid" && (
                        <button
                          disabled={loading}
                          type="button"
                          onClick={() => onMark(item.id, "valid")}
                        >
                          标为有效
                        </button>
                      )}
                      {item.status !== "invalid" && item.status !== "mistouch" && (
                        <button
                          disabled={loading}
                          type="button"
                          onClick={() => onMark(item.id, "invalid")}
                        >
                          标为无效
                        </button>
                      )}
                      <button
                        disabled={!item.canImport || imported || isImporting || loading || Boolean(syncError)}
                        title={
                          syncError
                            ? "测试状态尚未同步到 GKD，请先点击上方重试同步 GKD"
                            : undefined
                        }
                        type="button"
                        onClick={() => onImport(item)}
                      >
                        {imported ? "已导入" : isImporting ? "导入中…" : "导入"}
                      </button>
                    </>
                  )}
                  <button
                    disabled={loading}
                    type="button"
                    onClick={() => onFeedback(item)}
                  >
                    反馈
                  </button>
                  <button
                    className="danger"
                    disabled={loading}
                    type="button"
                    onClick={() => onDelete(item.id)}
                  >
                    删除
                  </button>
                </div>
              </div>
            );
          })}
          </div>
        ) : (
          <div className="android-empty gkd-tests-empty">
            <ListChecks size={22} strokeWidth={1.6} />
            <strong>暂无测试记录</strong>
            <span>在规则库或工作区将规则加入测试后，可在此标记有效/无效并导入到 GKD</span>
          </div>
        )}
      </div>
    </section>
  );
}
