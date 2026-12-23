import {
  Bot,
  Plus,
  Trash2,
  } from "lucide-react";


































import {
  type InlineAiSession,
  type InlineRuleTestingState,
  } from "../../lib/inlineRuleTesting";




import {
  formatCompactContext,
  } from "../../lib/androidLite/snapshot";
























import { ModalLayer } from "../ModalLayer";















export function AndroidAiSessionManagerPage({
  sessions,
  activeSessionId,
  inlineTesting,
  onClose,
  onNewSession,
  onSelectSession,
  onDeleteSession,
}: {
  sessions: InlineAiSession[];
  activeSessionId: string | null;
  inlineTesting: InlineRuleTestingState;
  onClose: () => void;
  onNewSession: () => void;
  onSelectSession: (sessionId: string) => void;
  onDeleteSession: (sessionId: string) => void;
}) {
  return (
    <ModalLayer>
    <section
      aria-label="AI session 管理"
      aria-modal="true"
      className="android-manager-page"
      role="dialog"
    >
      <div className="android-manager-head">
        <div>
          <h2>AI Sessions</h2>
          <span>每个 Session 独立冻结快照选点与多轮反馈，互不干扰</span>
        </div>
        <button
          aria-label="关闭 AI session 管理"
          className="android-icon-button"
          type="button"
          onClick={onClose}
        >
          ×
        </button>
      </div>
      <div className="android-session-page-body">
        <button
          className="android-session-create"
          type="button"
          onClick={onNewSession}
        >
          <Plus size={18} />
          <span>
            <strong>新 session</strong>
            <small>使用当前快照和控件开启全新第 1 轮生成</small>
          </span>
        </button>
        {sessions.length > 0 ? (
          <div className="android-session-list-page">
            {sessions.map((item) => {
              const context = formatCompactContext(item);
              const sessionItems = inlineTesting.items.filter(
                (testItem) => testItem.aiSessionId === item.id,
              );
              const testingCount = sessionItems.filter(
                (testItem) => testItem.status === "testing",
              ).length;
              const validCount = sessionItems.filter(
                (testItem) => testItem.status === "valid",
              ).length;
              const roundLabel =
                item.generation > 0 ? `第 ${item.generation} 轮` : "待生成";
              const sourceLabel = item.source === "external" ? "外部 AI" : "内置 AI";
              const timeLabel = new Date(item.updatedAt).toLocaleTimeString(
                "zh-CN",
                { hour: "2-digit", minute: "2-digit", hour12: false },
              );
              return (
                <div
                  key={item.id}
                  className={[
                    "android-session-row-page",
                    item.id === activeSessionId ? "android-session-row-active" : "",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                >
                  <button
                    className="android-session-row-open"
                    type="button"
                    onClick={() => onSelectSession(item.id)}
                  >
                    <span className="android-session-row-thumb">
                      {item.thumbnailUrl ? (
                        <img alt="" src={item.thumbnailUrl} />
                      ) : (
                        <Bot size={17} />
                      )}
                    </span>
                    <span className="android-session-row-main">
                      <strong>
                        {context.appName} · {sourceLabel} · {roundLabel}
                        {item.id === activeSessionId ? "（当前）" : ""}
                      </strong>
                      <small>
                        {context.nodeLabel} · {item.title || item.contextSummary}
                      </small>
                      <em>
                        {item.candidates.length} 个候选
                        {item.feedbackHistory.length > 0
                          ? ` · 已反馈 ${item.feedbackHistory.length} 次`
                          : ""}
                        {testingCount > 0 ? ` · 测试中 ${testingCount}` : ""}
                        {validCount > 0 ? ` · 有效 ${validCount}` : ""}
                        {` · ${timeLabel}`}
                      </em>
                    </span>
                  </button>
                  <button
                    aria-label={`删除 ${context.appName} ${context.nodeLabel}`}
                    className="android-session-delete"
                    type="button"
                    onClick={() => onDeleteSession(item.id)}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="android-empty">暂无会话</div>
        )}
      </div>
    </section>
    </ModalLayer>
  );
}
