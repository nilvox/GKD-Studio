/** Split from CopyRulePanel.tsx — behavior preserved; public API is re-exported by ./CopyRulePanel. */
import { useMemo, useState } from "react";
import { PositionEditor } from "./PositionEditor";
import { GlobalScopeFields } from "./GlobalScopeFields";
import { AlertTriangle } from "lucide-react";
import type { ComposeContextMode, ComposeStep, ComposeSwipeDirection, ComposeSwipeInput } from "../types/ruleComposer";
import type { GkdActionName, SelectorTextForm } from "../data/composeCapabilities";
import { GKD_ACTIONS, GKD_TEXT_FORMS, getGkdAction } from "../data/composeCapabilities";
import { analyzeTextTemplate, buildComposeMatches, deriveFormValue, pickPrimaryAttr } from "../lib/selectorForm";
import { CONTEXT_MODE_OPTIONS, SWIPE_DIRECTIONS, StepEditorProps, buildNodeSearchEntries, fieldDescription, fieldLabel, nodeLabelText, nodeSearchText } from "./copyRulePanelShared";
import { ActivityIdsField, AdvancedControlFields, MultilineListInput, NumberTextInput, SecondsField } from "./copyRulePanelInputs";
import { NodeConstraintField } from "./copyRulePanelNodeConstraint";

export function StepEditor({
  step, index, snapshot, issues, onChange, scope, onScopeValidityChange,
}: StepEditorProps) {
  const [guardQuery, setGuardQuery] = useState("");
  const [excludeQuery, setExcludeQuery] = useState("");
  const nodeSearchEntries = useMemo(
    () => buildNodeSearchEntries(snapshot),
    [snapshot],
  );
  const actionCapability = getGkdAction(step.action);
  const formCapability = GKD_TEXT_FORMS.find((item) => item.value === step.selectorForm);
  const contextOption = CONTEXT_MODE_OPTIONS.find((item) => item.value === step.contextMode);
  const swipe: ComposeSwipeInput =
    step.swipeArg ?? { direction: "up", distancePercent: 60, duration: 300 };
  const pickedNode = step.nodeId !== null ? snapshot.nodeById.get(step.nodeId) ?? null : null;
  const pickedPrimary = pickedNode ? pickPrimaryAttr(pickedNode) : null;
  const textTemplate =
    pickedPrimary && (pickedPrimary.attr === "text" || pickedPrimary.attr === "desc")
      ? analyzeTextTemplate(pickedPrimary.value)
      : null;
  const autoTextValue =
    pickedPrimary && (pickedPrimary.attr === "text" || pickedPrimary.attr === "desc")
      ? deriveFormValue(pickedPrimary.value, step.selectorForm)
      : null;
  const hasTextAttr = Boolean(
    pickedPrimary && (pickedPrimary.attr === "text" || pickedPrimary.attr === "desc"),
  );
  const selectorPreview = pickedNode
    ? buildComposeMatches({
        snapshot,
        node: pickedNode,
        form: step.selectorForm,
        contextMode: step.contextMode,
        contextNodeId: step.contextNodeId ?? null,
        textValueOverrides: {
          value: step.textValueOverride ?? null,
          prefix: step.textPrefixOverride ?? null,
          suffix: step.textSuffixOverride ?? null,
        },
      })
    : null;
  const guardNodeIds = step.guardNodeIds ?? [];
  const excludeNodeIds = step.excludeNodeIds ?? [];
  const guardPreviewMatches = guardNodeIds.flatMap((guardId) => {
    const guardNode = snapshot.nodeById.get(guardId);
    if (!guardNode) return [];
    return buildComposeMatches({
      snapshot,
      node: guardNode,
      form: "full",
      contextMode: "target",
    }).matches;
  });
  const previewMatches = [...guardPreviewMatches, ...(selectorPreview?.matches ?? [])];

  function updateSwipe(patch: Partial<ComposeSwipeInput>) {
    onChange({ swipeArg: { ...swipe, ...patch }, swipeArgOverride: null });
  }

  function changeAction(nextAction: GkdActionName) {
    if (nextAction === "swipe") {
      if (step.swipeArg || step.swipeArgOverride) {
        onChange({ action: nextAction });
      } else {
        onChange({
          action: nextAction,
          swipeArg: { direction: "up", distancePercent: 60, duration: 300 },
        });
      }
      return;
    }
    // 保留滑动草稿，切回 swipe 时可继续使用；非滑动装配时会忽略它。
    onChange({ action: nextAction });
  }

  const fastQueryValue =
    step.fastQuery === null || step.fastQuery === undefined ? "" : step.fastQuery ? "on" : "off";
  const matchRootValue = step.matchRoot === true ? "on" : "";

  return (
    <div className="copy-rule-panel-editor">
      <div className="copy-rule-panel-field-grid">
        <label className="copy-rule-panel-field">
          <span>步骤名称 name</span>
          <input
            value={step.ruleName ?? ""}
            placeholder={step.nodeLabel ?? "步骤 " + (index + 1)}
            onChange={(event) => onChange({ ruleName: event.target.value })}
          />
        </label>
        <label className="copy-rule-panel-field">
          <span>动作 action</span>
          <select
            value={step.action}
            onChange={(event) => changeAction(event.target.value as GkdActionName)}
          >
            {GKD_ACTIONS.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}（{item.value}）
              </option>
            ))}
          </select>
        </label>
      </div>
      {actionCapability ? <p className="copy-rule-panel-note">{actionCapability.description}</p> : null}

      {step.nodeId === null ? (
        <label className="copy-rule-panel-field">
          <span>根节点选择器（返回步骤，可编辑）</span>
          <input
            value={step.returnSelector ?? ""}
            placeholder="[parent=null]（自动匹配根节点）"
            onChange={(event) => onChange({ returnSelector: event.target.value })}
          />
          <small>
            根节点 = 快照节点树最顶层的节点（通常是 #0）。默认已自动用官方 [parent=null]，
            不需要手动找；高级用户可改成具体根节点选择器。
          </small>
        </label>
      ) : null}

      {step.nodeId !== null ? (
        <label className="copy-rule-panel-field copy-rule-panel-selector-edit">
          <span className="copy-rule-panel-field-title">
            当前步骤选择器（可编辑）
            <button
              type="button"
              className="copy-rule-panel-link"
              onClick={() => onChange({ selectorOverride: null, matchesOverride: null })}
            >
              恢复自动
            </button>
          </span>
          <textarea
            rows={2}
            value={step.selectorOverride ?? selectorPreview?.matches.join("\n") ?? ""}
            placeholder={'官方选择器，例如 Button[text="确定"]；多行表示多个条件'}
            onChange={(event) =>
              onChange({
                selectorOverride: event.target.value,
                matchesOverride: null,
              })
            }
          />
          <small>
            选定节点后会自动填入当前选择器，可直接改或粘贴；留空会提示错误，点「恢复自动」按上方表单重新生成。
          </small>
        </label>
      ) : null}

      {step.action === "swipe" ? (
        <div className="copy-rule-panel-field-grid">
          <label className="copy-rule-panel-field">
            <span>滑动方向</span>
            <select
              value={swipe.direction}
              onChange={(event) =>
                updateSwipe({ direction: event.target.value as ComposeSwipeDirection })
              }
            >
              {SWIPE_DIRECTIONS.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
          <label className="copy-rule-panel-field">
            <span>滑动距离 {swipe.distancePercent}%</span>
            <input
              type="range"
              min={5}
              max={100}
              step={5}
              value={swipe.distancePercent}
              onChange={(event) => updateSwipe({ distancePercent: Number(event.target.value) })}
            />
            <small>相对节点高度 / 宽度的比例</small>
          </label>
          <label className="copy-rule-panel-field">
            <span>滑动时长 duration（毫秒）</span>
            <NumberTextInput
              value={swipe.duration}
              min={1}
              max={5000}
              step={50}
              inputMode="numeric"
              onChange={(value) =>
                updateSwipe({ duration: value === null ? 300 : Math.max(1, Math.round(value)) })
              }
            />
            <small>必填，写进 step.swipeArg.duration</small>
          </label>
        </div>
      ) : null}

      <label className="copy-rule-panel-field copy-rule-panel-field-wide">
        <span>额外任一命中 anyMatches（每行一个官方选择器）</span>
        <MultilineListInput
          value={step.anyMatches ?? undefined}
          placeholder="可选；留空不写，任一选择器命中即可参与本规则"
          onChange={(next) => onChange({ anyMatches: next ?? null })}
        />
        <small>与 matches 同时存在时，matches 仍决定点击目标；语法错误会在下方校验中阻止复制。</small>
      </label>

      {actionCapability?.supportsPosition ? (
        <PositionEditor
          snapshot={snapshot}
          node={pickedNode}
          value={step.position}
          onChange={(position) => onChange({ position })}
        />
      ) : null}

      {textTemplate?.hasVariable ? (
        <div className="copy-rule-panel-text-template">
          <p className="copy-rule-panel-note">
            检测到动态数字/时间（{textTemplate.variableCount} 处）。建议用「仅开头 / 仅结尾 / 变量正则 / 前后缀组合」，避免把倒计时写死。
          </p>
          <div className="copy-rule-panel-text-template-actions">
            {textTemplate.prefix ? (
              <button type="button" onClick={() => onChange({ selectorForm: "startsWith", matchesOverride: null })}>
                用前缀「{textTemplate.prefix.slice(0, 8)}」
              </button>
            ) : null}
            {textTemplate.suffix ? (
              <button type="button" onClick={() => onChange({ selectorForm: "endsWith", matchesOverride: null })}>
                用后缀「{textTemplate.suffix.slice(0, 8)}」
              </button>
            ) : null}
            {textTemplate.prefix && textTemplate.suffix ? (
              <button type="button" onClick={() => onChange({ selectorForm: "prefixSuffix", matchesOverride: null })}>
                用前后缀组合
              </button>
            ) : null}
            {textTemplate.regex ? (
              <button type="button" onClick={() => onChange({ selectorForm: "regex", matchesOverride: null })}>
                用变量正则
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

      <div className="copy-rule-panel-field-grid">
        <label className="copy-rule-panel-field">
          <span>文本匹配</span>
          <select
            value={step.selectorForm}
            onChange={(event) =>
              onChange({
                selectorForm: event.target.value as SelectorTextForm,
                matchesOverride: null,
                textValueOverride: null,
                textPrefixOverride: null,
                textSuffixOverride: null,
              })
            }
          >
            {GKD_TEXT_FORMS.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}（{item.operator}）{item.advanced ? " · 高级" : ""}
              </option>
            ))}
          </select>
        </label>
        <label className="copy-rule-panel-field">
          <span>上下文</span>
          <select
            value={step.contextMode}
            onChange={(event) =>
              onChange({
                contextMode: event.target.value as ComposeContextMode,
                matchesOverride: null,
              })
            }
          >
            {CONTEXT_MODE_OPTIONS.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      {formCapability ? <p className="copy-rule-panel-note">{formCapability.description}</p> : null}
      {hasTextAttr ? (
        step.selectorForm === "prefixSuffix" ? (
          <div className="copy-rule-panel-field-grid">
            <label className="copy-rule-panel-field">
              <span>自定义前缀（可删减）</span>
              <input
                value={step.textPrefixOverride ?? ""}
                placeholder={`自动：${textTemplate?.prefix ?? "无稳定前缀"}`}
                onChange={(event) => onChange({ textPrefixOverride: event.target.value, matchesOverride: null })}
              />
            </label>
            <label className="copy-rule-panel-field">
              <span>自定义后缀（可删减）</span>
              <input
                value={step.textSuffixOverride ?? ""}
                placeholder={`自动：${textTemplate?.suffix ?? "无稳定后缀"}`}
                onChange={(event) => onChange({ textSuffixOverride: event.target.value, matchesOverride: null })}
              />
            </label>
          </div>
        ) : (
          <label className="copy-rule-panel-field copy-rule-panel-text-value">
            <span>{formCapability?.label ?? "文本"}值（可编辑）</span>
            <input
              value={step.textValueOverride ?? ""}
              placeholder={`自动：${autoTextValue ?? "无，请手动输入"}`}
              onChange={(event) => onChange({ textValueOverride: event.target.value, matchesOverride: null })}
            />
            <small>
              留空 = 自动推导为「{autoTextValue ?? "无"}」；可手动删减成更短、更稳定的文本或正则。
            </small>
          </label>
        )
      ) : null}
      {previewMatches.length > 0 ? (
        <div className="copy-rule-panel-selector-preview">
          <span>将生成（约束在前，点击目标在最后）</span>
          <code>{previewMatches.join(" / ") || "—"}</code>
        </div>
      ) : null}


      {contextOption ? <p className="copy-rule-panel-note">{contextOption.hint}</p> : null}

      {step.contextMode !== "target" ? (
        <label className="copy-rule-panel-field">
          <span>上下文节点 contextNodeId</span>
          <select
            value={step.contextNodeId ?? ""}
            onChange={(event) =>
              onChange({
                contextNodeId: event.target.value === "" ? null : Number(event.target.value),
                matchesOverride: null,
              })
            }
          >
            <option value="">选择上下文节点…</option>
            {snapshot.nodes.map((node) => (
              <option key={node.id} value={node.id} data-search={nodeSearchText(node)}>
                {"#" + node.id + " " + nodeLabelText(node)}
              </option>
            ))}
          </select>
          <small>非「仅目标」时才生效；无法形成合法关系时会降级成 matches 链并给出提示。</small>
        </label>
      ) : null}

      <NodeConstraintField
        title="节点约束（必须同时存在才执行）"
        snapshot={snapshot}
        entries={nodeSearchEntries}
        selectedIds={guardNodeIds}
        query={guardQuery}
        onQueryChange={setGuardQuery}
        searchLabel="搜索约束节点"
        addLabel="添加条件节点…"
        removeLabelPrefix="移除约束节点"
        hint={
          <>
            例：选「取消」作为约束，再点「确定」作为目标，就只有取消存在时才会点击确定；
            GKD 的 matches 要求所有选择器都匹配，点击最后一条的目标节点。
          </>
        }
        onAdd={(id) =>
          onChange({
            guardNodeIds: [...guardNodeIds, id],
            matchesOverride: null,
            fastQuery: null,
          })
        }
        onRemove={(id) =>
          onChange({
            guardNodeIds: guardNodeIds.filter((item) => item !== id),
            matchesOverride: null,
          })
        }
      />

      <NodeConstraintField
        title="排除节点（存在则不执行）"
        snapshot={snapshot}
        entries={nodeSearchEntries}
        selectedIds={excludeNodeIds}
        query={excludeQuery}
        onQueryChange={setExcludeQuery}
        searchLabel="搜索排除节点"
        addLabel="添加排除节点…"
        removeLabelPrefix="移除排除节点"
        leadingControl={
          <select
            value={step.excludeMode ?? "any"}
            onChange={(event) =>
              onChange({
                excludeMode: event.target.value as "any" | "all",
                matchesOverride: null,
              })
            }
          >
            <option value="any">任意一个存在就停止（excludeMatches）</option>
            <option value="all">全部存在才停止（excludeAllMatches）</option>
          </select>
        }
        hint={
          <>
            官方 excludeMatches：选中的节点任意一个存在，整条规则都不执行。
            例：选「取消」作为排除节点，就变成“取消存在时不要点确定”。
          </>
        }
        onAdd={(id) =>
          onChange({
            excludeNodeIds: [...excludeNodeIds, id],
            matchesOverride: null,
            fastQuery: null,
          })
        }
        onRemove={(id) =>
          onChange({
            excludeNodeIds: excludeNodeIds.filter((item) => item !== id),
            matchesOverride: null,
          })
        }
      />

      {issues.length > 0 ? (
        <div className="copy-rule-panel-step-issues" role="status">
          <AlertTriangle size={14} aria-hidden="true" />
          <ul>
            {issues.map((issue, issueIndex) => (
              <li key={issueIndex}>{issue}</li>
            ))}
          </ul>
        </div>
      ) : null}

      <fieldset className="copy-rule-panel-exec">
        <legend>执行参数（第 {index + 1} 步）</legend>
        <div className="copy-rule-panel-field-grid">
          <SecondsField
            fieldKey="actionDelay"
            ms={step.actionDelay ?? null}
            onChangeMs={(value) => onChange({ actionDelay: value })}
            hint="秒；0 或留空不写"
          />
          <SecondsField
            fieldKey="matchTime"
            ms={step.matchTime ?? null}
            onChangeMs={(value) => onChange({ matchTime: value })}
            hint="秒；超过后本规则休眠"
          />
          <SecondsField
            fieldKey="actionCd"
            ms={step.actionCd ?? null}
            onChangeMs={(value) => onChange({ actionCd: value })}
            hint="秒；留空使用默认 1000ms"
          />
          <label className="copy-rule-panel-field" title={fieldDescription("actionMaximum")}>
            <span>
              {fieldLabel("actionMaximum")} actionMaximum
            </span>
            <input
              type="number"
              inputMode="numeric"
              min={1}
              step={1}
              placeholder="不写"
              value={step.actionMaximum ?? ""}
              onChange={(event) => {
                const raw = event.target.value;
                if (!raw.trim()) {
                  onChange({ actionMaximum: null });
                  return;
                }
                const value = Number(raw);
                onChange({
                  actionMaximum: Number.isFinite(value) && value >= 1 ? Math.round(value) : null,
                });
              }}
            />
            <small>正整数；留空 = 不写</small>
          </label>
          <label className="copy-rule-panel-field" title={fieldDescription("resetMatch")}>
            <span>
              {fieldLabel("resetMatch")} resetMatch
            </span>
            <select
              value={step.resetMatch ?? ""}
              onChange={(event) =>
                onChange({ resetMatch: event.target.value as ComposeStep["resetMatch"] })
              }
            >
              <option value="">不设置（GKD 默认 activity）</option>
              <option value="app">app（重新进入应用时重置）</option>
              <option value="activity">activity（Activity 刷新时重置）</option>
              <option value="match">match（从“不匹配”切到“匹配”时重置）</option>
            </select>
            <small>
              官方 resetMatch 只有 app / activity / match 三种；“不设置”等于默认 activity。
              actionMaximum / matchTime 达到上限后，只有 resetMatch 条件满足才会唤醒规则。
            </small>
          </label>
          {scope === "app" ? (
            <>
              <label
                className="copy-rule-panel-field copy-rule-panel-field-wide"
                title={fieldDescription("activityIds")}
              >
                <span>
                  {fieldLabel("activityIds")} activityIds
                </span>
                <ActivityIdsField
                  value={step.activityIds}
                  onChange={(ids) => onChange({ activityIds: ids })}
                />
                <small>逗号或换行分隔；以 . 开头等价 appId + '.'；留空 = 所有界面</small>
              </label>
              <label className="copy-rule-panel-field copy-rule-panel-field-wide">
                <span>排除界面 excludeActivityIds</span>
                <ActivityIdsField
                  value={step.excludeActivityIds}
                  onChange={(ids) => onChange({ excludeActivityIds: ids })}
                />
                <small>命中任一前缀时排除本规则；优先级高于 activityIds，留空 = 不排除</small>
              </label>
            </>
          ) : null}
          <label className="copy-rule-panel-field" title={fieldDescription("fastQuery")}>
            <span>
              {fieldLabel("fastQuery")} fastQuery
            </span>
            <select
              value={fastQueryValue}
              onChange={(event) => {
                const value = event.target.value;
                onChange({ fastQuery: value === "" ? null : value === "on" });
              }}
            >
              <option value="">自动（满足格式时开启）</option>
              <option value="on">开</option>
              <option value="off">关</option>
            </select>
          </label>
          <label className="copy-rule-panel-field" title={fieldDescription("matchRoot")}>
            <span>
              {fieldLabel("matchRoot")} matchRoot
            </span>
            <select
              value={matchRootValue}
              onChange={(event) =>
                onChange({ matchRoot: event.target.value === "on" ? true : null })
              }
            >
              <option value="">自动（不写入）</option>
              <option value="on">开</option>
            </select>
          </label>
        </div>

        {scope === "global" ? (
          <div className="copy-rule-panel-global-rule-scope">
            <div className="copy-rule-panel-field-title">全局规则级作用域（留空继承全局组）</div>
            <GlobalScopeFields
              idPrefix={`step-${step.id}`}
              value={{
                matchAnyApp: step.matchAnyApp ?? undefined,
                matchLauncher: step.matchLauncher ?? undefined,
                matchSystemApp: step.matchSystemApp ?? undefined,
                apps: step.apps ?? undefined,
              }}
              onChange={(patch) => onChange(patch)}
              onValidityChange={onScopeValidityChange}
            />
          </div>
        ) : null}
        <details className="copy-rule-panel-advanced">
          <summary>高级控制字段（优先级 / 版本 / 排除快照，折叠）</summary>
          <p>这些字段直接写入当前步骤规则；留空不会生成对应 JSON 键。</p>
          <AdvancedControlFields
            value={step}
            onChange={onChange}
            idPrefix={`step-${step.id}`}
            scope={scope}
          />
        </details>
      </fieldset>
    </div>
  );
}
