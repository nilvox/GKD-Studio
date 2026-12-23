/** Extracted view block from CopyRulePanel; behavior preserved. */
import { ChevronLeft, X } from "lucide-react";
import { APP_PACKAGE_NAME } from "../data/appMeta";
import { SCENARIOS } from "./copyRulePanelShared";
import type { CopyRulePanelController } from "./useCopyRulePanelController";
import type { CopyRulePanelProps } from "./copyRulePanelShared";

export function CopyRulePanelHeader({ controller, panel }: { controller: CopyRulePanelController; panel: CopyRulePanelProps }) {
  const { bodyScrollRef, headerDragYRef, steps, scenario, ruleScope, effectiveGroupName, clearStepLimits, applyScenario } = controller;
  const { snapshot, baseNote, onClose } = panel;
  return (
    <>
        <header
          className="copy-rule-panel-head"
          onTouchStart={(event) => {
            headerDragYRef.current = event.touches[0]?.clientY ?? null;
          }}
          onTouchMove={(event) => {
            const start = headerDragYRef.current;
            const body = bodyScrollRef.current;
            const y = event.touches[0]?.clientY;
            if (start === null || y === undefined || !body) return;
            const delta = y - start;
            if (Math.abs(delta) > 1) body.scrollTop -= delta;
            headerDragYRef.current = y;
            event.preventDefault();
          }}
          onTouchEnd={() => {
            headerDragYRef.current = null;
          }}
        >
          <button
            type="button"
            className="copy-rule-panel-back"
            aria-label="返回"
            onClick={onClose}
          >
            <ChevronLeft size={20} aria-hidden="true" />
          </button>
          <div className="copy-rule-panel-head-main">
            <h2 id="copy-rule-panel-title">
              {ruleScope === "global" ? "组装并复制全局规则" : "组装并复制规则"}
            </h2>
            <div className="copy-rule-panel-head-meta">
              <span className="copy-rule-panel-app">
                {snapshot.appInfo?.name ?? snapshot.appId}
              </span>
              <span className="copy-rule-panel-group">
                {ruleScope === "global" ? "全局规则组" : "规则组"}：{effectiveGroupName}（组 key 0）
              </span>
            </div>
            {baseNote ? <p className="copy-rule-panel-base-note">{baseNote}</p> : null}
            {snapshot.appId === APP_PACKAGE_NAME ? (
              <p className="copy-rule-panel-self-warning">
                当前快照是本应用自身（{APP_PACKAGE_NAME}），规则只会对本应用生效；
                要测试目标 App，请在目标页面抓快照。
              </p>
            ) : null}
          </div>
          <button
            type="button"
            className="copy-rule-panel-close"
            aria-label="关闭组装面板"
            onClick={onClose}
          >
            <X size={18} aria-hidden="true" />
          </button>
        </header>

        <div className="copy-rule-panel-scenario">
          <label>
            <span>套用场景</span>
            <select
              value={scenario}
              aria-label="套用场景预设"
              onChange={(event) => applyScenario(event.target.value)}
            >
              <option value="">自定义（不套用）</option>
              {SCENARIOS.map((item) => (
                <option key={item.key} value={item.key}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
          <span className="copy-rule-panel-hint">
            只填匹配窗口 / 最多执行次数 / 重置方式，作用于全部 {steps.length} 步
          </span>
          <button
            type="button"
            className="copy-rule-panel-link"
            title="清空匹配窗口、最多执行次数和重置方式，让规则每次出现都能执行"
            onClick={clearStepLimits}
          >
            清空限制
          </button>
        </div>
    </>
  );
}
