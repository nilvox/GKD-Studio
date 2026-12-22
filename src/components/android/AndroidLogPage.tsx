import { ClipboardCopy } from "lucide-react";
import { formatRedactedAiLogText } from "../../lib/androidLite/logs";
import { ModalLayer } from "../ModalLayer";

export function AndroidLogPage({
  debugReportText,
  aiRequestLogs,
  aiLogSecrets,
  onClose,
  onCopyDebugReport,
  onClearDebugReport,
  onCopyAiLogs,
  onClearAiLogs,
}: {
  debugReportText: string;
  aiRequestLogs: string[];
  aiLogSecrets?: readonly string[];
  onClose: () => void;
  onCopyDebugReport: () => void;
  onClearDebugReport: () => void;
  onCopyAiLogs: () => void;
  onClearAiLogs: () => void;
}) {
  const debugLineCount = debugReportText ? debugReportText.split("\n").length : 0;
  const aiLineCount = aiRequestLogs.length;
  const aiLogText = formatRedactedAiLogText(aiRequestLogs, aiLogSecrets);

  return (
    <ModalLayer>
    <section className="android-manager-page" aria-label="日志">
      <div className="android-manager-head">
        <div>
          <h2>日志</h2>
          <span>所有日志和报告</span>
        </div>
        <button className="android-icon-button" type="button" onClick={onClose}>
          ×
        </button>
      </div>

      <div className="android-manager-body">
        <div className="android-log-section">
          <div className="android-section-title">
            <h2>全局调试报告</h2>
            <span>{debugLineCount > 0 ? `${debugLineCount} 行` : "无数据"}</span>
          </div>
          <p className="android-log-desc">
            记录所有分类的调试日志：网络 / 快照 / 选点 / 候选 / AI / GKD 同步 / 错误。最长保留 500 条，主要给排查问题用。
          </p>
          <div className="android-manager-actions">
            <button
              className="android-button android-button-primary"
              disabled={!debugReportText}
              type="button"
              onClick={onCopyDebugReport}
            >
              <ClipboardCopy size={14} />
              复制报告
            </button>
            <button
              className="android-button android-button-danger"
              type="button"
              onClick={onClearDebugReport}
            >
              清除日志
            </button>
          </div>
          {debugReportText ? (
            <pre className="debug-report-view">
              <code>{debugReportText}</code>
            </pre>
          ) : (
            <p className="android-muted">
              还没有调试日志记录。连接设备、选择快照或生成规则后会产生记录。
            </p>
          )}
        </div>

        <div className="android-log-section">
          <div className="android-section-title">
            <h2>AI 请求日志</h2>
            <span>{aiLineCount > 0 ? `${aiLineCount} 条` : "无数据"}</span>
          </div>
          <p className="android-log-desc">
            只记录 AI 请求 / 响应详情：消息条数、token 估算、多模态回退、超时、错误码。最多 80 条，给排查 AI 调用用。
          </p>
          <div className="android-manager-actions">
            <button
              className="android-button android-button-primary"
              disabled={aiLineCount === 0}
              type="button"
              onClick={onCopyAiLogs}
            >
              <ClipboardCopy size={14} />
              复制
            </button>
            <button
              className="android-button android-button-danger"
              type="button"
              onClick={onClearAiLogs}
            >
              清空
            </button>
          </div>
          {aiLineCount > 0 ? (
            <pre className="debug-report-view">
              <code>{aiLogText}</code>
            </pre>
          ) : (
            <p className="android-muted">
              还没有 AI 请求日志。在工作区配好 AI 模型后，生成 AI 规则会产生记录。
            </p>
          )}
        </div>
      </div>
    </section>
    </ModalLayer>
  );
}
