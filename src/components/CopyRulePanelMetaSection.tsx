/** Extracted view block from CopyRulePanel; behavior preserved. */
import { COMPOSE_EXAMPLE_URLS_KEY, COMPOSE_SNAPSHOT_URLS_KEY, writeComposeText } from "./copyRulePanelShared";
import { AdvancedControlFields } from "./copyRulePanelInputs";
import type { CopyRulePanelController } from "./useCopyRulePanelController";

export function CopyRulePanelMetaSection({ controller }: { controller: CopyRulePanelController }) {
  const { groupNameDraft, setGroupNameDraft, setGroupNameEdited, groupDesc, setGroupDesc, setGroupDescEdited, groupAdvanced, setGroupAdvanced, ruleScope, snapshotUrlsText, setSnapshotUrlsText, exampleUrlsText, setExampleUrlsText, autoGroupName, autoGroupDesc } = controller;
  return (
    <>
        <section className="copy-rule-panel-section copy-rule-panel-meta" aria-label="规则组信息">
          <div className="copy-rule-panel-section-head">
            <h3>规则组信息</h3>
            <span className="copy-rule-panel-hint">写入 desc / snapshotUrls</span>
          </div>
          <label className="copy-rule-panel-field">
            <span className="copy-rule-panel-field-title">
              规则组名称 name
              <button
                type="button"
                className="copy-rule-panel-link"
                onClick={() => {
                  setGroupNameEdited(false);
                  setGroupNameDraft(autoGroupName);
                }}
              >
                自动生成
              </button>
            </span>
            <input
              value={groupNameDraft}
              placeholder={autoGroupName}
              onChange={(event) => {
                // 用户一旦开始编辑（包括把内容删空），就不再自动回填。
                setGroupNameEdited(true);
                setGroupNameDraft(event.target.value);
              }}
            />
            <small>默认用分类名；可改成更具体的名称。</small>
          </label>
          <label className="copy-rule-panel-field">
            <span className="copy-rule-panel-field-title">
              规则组描述 desc
              <button
                type="button"
                className="copy-rule-panel-link"
                onClick={() => {
                  setGroupDescEdited(false);
                  setGroupDesc(autoGroupDesc);
                }}
              >
                自动生成
              </button>
            </span>
            <input
              value={groupDesc}
              placeholder={autoGroupDesc}
              onChange={(event) => {
                // 删到空也不能再被自动值覆盖，否则会出现“永远删不掉最后一个字”。
                setGroupDescEdited(true);
                setGroupDesc(event.target.value);
              }}
            />
            <small>默认自动生成；不喜欢可以直接改，改过之后不再自动覆盖。</small>
          </label>
          <label className="copy-rule-panel-field">
            <span>快照链接 snapshotUrls</span>
            <textarea
              rows={2}
              value={snapshotUrlsText}
              placeholder={"https://i.gkd.li/i/12345678\n每行一个链接"}
              onChange={(event) => {
                setSnapshotUrlsText(event.target.value);
                writeComposeText(COMPOSE_SNAPSHOT_URLS_KEY, event.target.value);
              }}
            />
            <small>填入后每条规则都会带 snapshotUrls，GKD 里可显示对应快照图片。</small>
          </label>
          <label className="copy-rule-panel-field">
            <span>运行示例 exampleUrls（可选）</span>
            <textarea
              rows={2}
              value={exampleUrlsText}
              placeholder={"https://.../demo.gif\n支持 jpg/png/webp/gif"}
              onChange={(event) => {
                setExampleUrlsText(event.target.value);
                writeComposeText(COMPOSE_EXAMPLE_URLS_KEY, event.target.value);
              }}
            />
          </label>
          <details className="copy-rule-panel-advanced">
            <summary>规则组级高级控制（优先级 / 版本 / 作用域，折叠）</summary>
            <p>这些字段写入规则组本身；留空不会生成对应 JSON 键。</p>
            <AdvancedControlFields
              value={groupAdvanced}
              onChange={(patch) =>
                setGroupAdvanced((current) => ({ ...current, ...patch }))
              }
              idPrefix="group"
              showGroupOnly
              scope={ruleScope}
            />
          </details>
        </section>
    </>
  );
}
