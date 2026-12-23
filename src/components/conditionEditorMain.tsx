/** Split from ConditionEditor.tsx — behavior preserved; public API is re-exported by ./ConditionEditor. */
import { useEffect, useMemo, useState } from "react";
import { FullSelectorEditor } from "./FullSelectorEditor";
import { copyTextToClipboard } from "../lib/clipboard";
import { applyConditionEditorDraft, createConditionEditorModel, selectorFromSnapshotNode, type ConditionEditorDraft } from "../lib/conditionEditor";
import { formatSwipeSummary } from "../lib/swipeGuardrails";
import { ConditionEditorProps, EXECUTION_LABELS, nodeOptionLabel, suggestedContext } from "./conditionEditorViewShared";
import { ConditionFields } from "./conditionEditorFields";

export function ConditionEditor({
  snapshot,
  candidate,
  onPreview,
  onApply,
  onCancel,
}: ConditionEditorProps) {
  const model = useMemo(() => createConditionEditorModel(candidate), [candidate]);
  const [draft, setDraft] = useState<ConditionEditorDraft | null>(
    model.supported ? model.draft : null,
  );
  const [loadedCandidate, setLoadedCandidate] = useState(candidate);
  const [advanced, setAdvanced] = useState(false);
  const [copyStatus, setCopyStatus] = useState("");
  const [allowCountdownContains, setAllowCountdownContains] = useState(false);

  useEffect(() => {
    setLoadedCandidate(candidate);
    setDraft(model.supported ? model.draft : null);
    setAllowCountdownContains(false);
  }, [candidate, model]);

  useEffect(() => {
    setAllowCountdownContains(false);
  }, [draft]);

  const result = useMemo(
    () =>
      draft
        ? applyConditionEditorDraft({
            snapshot,
            candidate,
            draft,
            allowCountdownContains,
          })
        : { candidate: null, previewCandidate: undefined, validation: null },
    [allowCountdownContains, candidate, draft, snapshot],
  );

  useEffect(() => {
    onPreview?.(draft ? result.previewCandidate ?? null : loadedCandidate);
  }, [draft, loadedCandidate, onPreview, result.previewCandidate]);

  function cancelEditing() {
    onPreview?.(loadedCandidate);
    onCancel?.();
  }

  function applyEditing() {
    if (!result.candidate) return;
    onPreview?.(result.candidate);
    onApply(result.candidate);
  }

  if (!model.supported || !draft) {
    const reason = model.supported ? "条件草稿未加载。" : model.reason;
    return (
      <section className="condition-editor condition-editor-advanced" aria-label="条件编辑器">
        <header>
          <div>
            <strong>高级 JSON</strong>
            <span>只读：这条候选含条件表单不能无损表达的字段。</span>
          </div>
          <button type="button" onClick={cancelEditing}>
            取消
          </button>
        </header>
        <p role="status">{reason} 条件未做部分改写，完整原文保留如下。</p>
        <FullSelectorEditor
          snapshot={snapshot}
          candidate={candidate}
          onPreview={onPreview}
          onApply={onApply}
        />
        <pre>{JSON.stringify(candidate.rule, null, 2)}</pre>
        <button
          type="button"
          onClick={() => {
            void copyTextToClipboard(JSON.stringify(candidate.rule, null, 2)).then(
              () => setCopyStatus("已复制完整规则"),
              () => setCopyStatus("复制失败，请手动选择上方 JSON"),
            );
          }}
        >
          复制完整规则
        </button>
        <span role="status">{copyStatus}</span>
      </section>
    );
  }

  const validation = result.validation;
  const relation = draft.relation;
  const isSwipeRule =
    candidate.rule.action === "swipe" || Boolean(candidate.rule.swipeArg);
  const readOnlyRuleFields =
    candidate.rule.position !== undefined &&
    !model.readOnlyRuleFields.includes("position")
      ? [...model.readOnlyRuleFields, "position" as const]
      : model.readOnlyRuleFields;

  return (
    <section className="condition-editor" aria-label="条件编辑器">
      <header>
        <div>
          <strong>修改定位规则</strong>
          <span>
            条件默认全部满足；每个候选
            {isSwipeRule ? "触发最后一个节点" : "点击最后一个目标"}。执行设置完整展示并随规则保留。
          </span>
          {readOnlyRuleFields.length > 0 && (
            <span>执行设置只读；需要调整时可返回场景设置。</span>
          )}
        </div>
        <div className="condition-editor-header-actions">
          <button
            type="button"
            onClick={cancelEditing}
          >
            取消
          </button>
          <button type="button" onClick={() => setAdvanced((value) => !value)}>
            {advanced ? "隐藏高级 JSON" : "高级 JSON"}
          </button>
        </div>
      </header>

      {readOnlyRuleFields.length > 0 && <details className="condition-editor-execution">
        <summary>执行设置（随规则保留）</summary>
        <dl>{readOnlyRuleFields.map((field) => <div key={field}>
          <dt>{EXECUTION_LABELS[field] ?? field}</dt>
          <dd>
            {field === "swipeArg" && candidate.rule.swipeArg ? (
              <>
                <span>{formatSwipeSummary(candidate.rule.swipeArg)}</span>
                <small>轨迹请在上方截图画布或轨迹条微调</small>
              </>
            ) : (
              JSON.stringify(candidate.rule[field])
            )}
          </dd>
        </div>)}</dl>
      </details>}
      <details className="condition-editor-full-selector">
        <summary>完整选择器编辑器（@ 目标 / 逻辑 / 节点关系 / getChild / getPrev / 数量）</summary>
        <FullSelectorEditor
          snapshot={snapshot}
          candidate={candidate}
          onPreview={onPreview}
          onApply={onApply}
        />
      </details>
      <ConditionFields
        label={isSwipeRule ? "触发节点" : "点击目标"}
        value={draft.target}
        onChange={(target) => setDraft({ ...draft, target })}
      />

      <div className="condition-editor-relation">
        <label>
          <span>上下文</span>
          <select
            value={relation.kind}
            onChange={(event) => {
              const kind = event.target.value;
              if (kind === "none") {
                setDraft({ ...draft, relation: { kind: "none" } });
                return;
              }
              const context = suggestedContext(snapshot, draft.target, kind);
              if (!context) return;
              setDraft({ ...draft, relation: context });
            }}
          >
            <option value="none">无</option>
            <option value="parentChild">父子</option>
            <option value="adjacent">相邻兄弟</option>
          </select>
        </label>

        {relation.kind === "parentChild" && (
          <label>
            <span>上下文位置</span>
            <select
              value={relation.contextRole}
              onChange={(event) =>
                setDraft({
                  ...draft,
                  relation: {
                    ...relation,
                    contextRole: event.target.value === "parent" ? "parent" : "child",
                  },
                })
              }
            >
              <option value="parent">父节点</option>
              <option value="child">子节点</option>
            </select>
          </label>
        )}
        {relation.kind === "adjacent" && (
          <label>
            <span>上下文位置</span>
            <select
              value={relation.contextPosition}
              onChange={(event) =>
                setDraft({
                  ...draft,
                  relation: {
                    ...relation,
                    contextPosition: event.target.value === "before" ? "before" : "after",
                  },
                })
              }
            >
              <option value="before">目标前一个</option>
              <option value="after">目标后一个</option>
            </select>
          </label>
        )}

        {relation.kind === "none" ? (
          <p>当前只有一个目标条件组；可添加一位父/子或相邻节点缩小范围。</p>
        ) : (
          <ConditionFields
            label="上下文节点"
            value={relation.context}
            onChange={(context) => setDraft({ ...draft, relation: { ...relation, context } })}
          />
        )}
      </div>

      {relation.kind !== "none" && (
        <label className="condition-editor-node-picker">
          <span>从当前快照选择上下文节点</span>
          <select
            value=""
            onChange={(event) => {
              const node = snapshot.nodeById.get(Number(event.target.value));
              if (node) {
                setDraft({
                  ...draft,
                  relation: { ...relation, context: selectorFromSnapshotNode(node) },
                });
              }
            }}
          >
            <option value="">选择节点…</option>
            {snapshot.nodes.map((node) => (
              <option key={node.id} value={node.id}>
                {nodeOptionLabel(node)}
              </option>
            ))}
          </select>
        </label>
      )}

      <div className="condition-editor-validation" role="status">
        {result.error ? (
          <strong>{result.error}</strong>
        ) : (
          <strong>
            当前快照命中 {validation?.hitCount ?? 0} 个
            {isSwipeRule ? "触发节点" : "点击目标"}
          </strong>
        )}
        {(validation?.hitCount ?? 0) > 1 && (
          <span>
            {isSwipeRule
              ? "规则较宽，会按首个命中触发节点执行滑动，不会一次对全部节点重复触发。"
              : "规则较宽，会在这些节点中分别尝试；不会一次点击全部节点。"}
          </span>
        )}
        {result.normalizations?.map((note) => <span key={note}>{note}</span>)}
        {!allowCountdownContains &&
          result.countdownSuggestions &&
          result.countdownSuggestions.length > 0 && (
            <button
              type="button"
              onClick={() => setAllowCountdownContains(true)}
            >
              改为包含匹配
            </button>
          )}
        {result.previewCandidate &&
          !result.previewCandidate.rule.fastQuery &&
          result.previewCandidate.rule.matches.some((selector) => selector.includes("~=")) && (
            <span className="condition-editor-fastquery-hint">
              提示：纯正则（~=）无法走 fastQuery（快速查询），优先推荐「稳定 vid/id + 开头/结尾」匹配。
            </span>
          )}
        {result.preservedRuleFields && result.preservedRuleFields.length > 0 && (
          <span>已保留执行字段：{result.preservedRuleFields.join("、")}</span>
        )}
        {result.preservedActionPlanFields &&
          result.preservedActionPlanFields.length > 0 && (
            <span>
              已保留动作计划：{result.preservedActionPlanFields.join("、")}；请用高级 JSON 查看完整值。
            </span>
          )}
      </div>

      <div className="condition-editor-actions">
        <button
          type="button"
          onClick={cancelEditing}
        >
          取消编辑
        </button>
        <button
          type="button"
          disabled={!result.candidate}
          onClick={applyEditing}
        >
          应用条件
        </button>
      </div>

      {advanced && (
        <div className="condition-editor-json">
          <pre>{JSON.stringify(result.previewCandidate?.rule ?? candidate.rule, null, 2)}</pre>
          <button
            type="button"
            onClick={() => {
              void copyTextToClipboard(
                JSON.stringify(result.previewCandidate?.rule ?? candidate.rule, null, 2),
              )
                .then(
                  () => setCopyStatus("已复制当前完整规则"),
                  () => setCopyStatus("复制失败，请手动选择 JSON"),
                );
            }}
          >
            复制当前 JSON
          </button>
          <button type="button" onClick={() => setAdvanced(false)}>
            高级 JSON 只读
          </button>
          <span role="status">{copyStatus}</span>
        </div>
      )}
    </section>
  );
}
