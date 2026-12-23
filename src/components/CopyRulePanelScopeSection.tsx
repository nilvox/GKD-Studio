/** Extracted view block from CopyRulePanel; behavior preserved. */
import { GlobalScopeFields } from "./GlobalScopeFields";
import type { CopyRulePanelController } from "./useCopyRulePanelController";

export function CopyRulePanelScopeSection({ controller }: { controller: CopyRulePanelController }) {
  const { ruleScope, setRuleScope, globalScope, setGlobalScope, globalDisableIfAppGroupMatch, setGlobalDisableIfAppGroupMatch, setScopeValidity, setOutputDepth } = controller;
  return (
    <>
        <section className="copy-rule-panel-section copy-rule-panel-scope" aria-label="规则类型">
          <div className="copy-rule-panel-section-head">
            <h3>规则类型</h3>
            <span className="copy-rule-panel-hint">
              {ruleScope === "global"
                ? "全局规则组：输出不带应用包名"
                : "应用规则：输出当前快照应用包名"}
            </span>
          </div>
          <div className="copy-rule-panel-tabs" role="tablist" aria-label="选择规则类型">
            <button
              type="button"
              role="tab"
              aria-selected={ruleScope === "app"}
              className={"copy-rule-panel-tab" + (ruleScope === "app" ? " active" : "")}
              onClick={() => {
                setRuleScope("app");
                setOutputDepth("app");
              }}
            >
              应用规则
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={ruleScope === "global"}
              className={"copy-rule-panel-tab" + (ruleScope === "global" ? " active" : "")}
              onClick={() => {
                setRuleScope("global");
                setOutputDepth("app");
              }}
            >
              全局规则
            </button>
          </div>
          {ruleScope === "global" ? (
            <>
              <p className="copy-rule-panel-hint">
                全局规则不含 activityIds / 版本过滤；选择器仍用当前快照静态验靶。
              </p>
              <div className="copy-rule-panel-field-title">全局组默认作用域</div>
              <GlobalScopeFields
                value={globalScope}
                onChange={(patch) =>
                  setGlobalScope((current) => ({ ...current, ...patch }))
                }
                idPrefix="global-group"
                onValidityChange={(valid) =>
                  setScopeValidity((current) =>
                    current.__group === valid ? current : { ...current, __group: valid },
                  )
                }
              />
              <label className="copy-rule-panel-field">
                <span><code>disableIfAppGroupMatch</code>（可选）</span>
                <input
                  type="text"
                  value={globalDisableIfAppGroupMatch}
                  placeholder="例如：应用内规则"
                  onChange={(event) => setGlobalDisableIfAppGroupMatch(event.target.value)}
                />
                <small>应用里存在以此开头且未忽略全局匹配的规则组时，本全局组不匹配该应用。</small>
              </label>
            </>
          ) : null}
        </section>
    </>
  );
}
