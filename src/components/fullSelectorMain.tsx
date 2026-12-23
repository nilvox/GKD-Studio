/** Split from FullSelectorEditor.tsx — behavior preserved; public API is re-exported by ./FullSelectorEditor. */
import { useEffect, useMemo, useState } from "react";
import { parseGkdSelectorAst, serializeGkdSelectorAst, type GkdSelectorExpr } from "../lib/selectorAst";
import { applySelectorExpressionDraft } from "../lib/conditionEditor";
import { FullSelectorEditorProps } from "./fullSelectorEditorShared";
import { SelectorExprEditor } from "./fullSelectorChainEditor";

export function FullSelectorEditor({
  snapshot,
  candidate,
  onPreview,
  onApply,
}: FullSelectorEditorProps) {
  const initial = candidate.rule.matches.length > 0 ? candidate.rule.matches : [""];
  const [sources, setSources] = useState<string[]>(initial);
  const [active, setActive] = useState(0);
  const [sourceMode, setSourceMode] = useState(false);
  const candidateId = candidate.id;

  useEffect(() => {
    const next = candidate.rule.matches.length > 0 ? candidate.rule.matches : [""];
    setSources(next);
    setActive(0);
    setSourceMode(false);
  }, [candidateId]);

  const activeSource = sources[active] ?? "";
  const parsed = useMemo(() => parseGkdSelectorAst(activeSource), [activeSource]);
  const result = useMemo(
    () => applySelectorExpressionDraft({ snapshot, candidate, sources }),
    [snapshot, candidate, sources],
  );

  useEffect(() => {
    onPreview?.(result.previewCandidate ?? null);
  }, [onPreview, result.previewCandidate]);

  function setActiveSource(source: string) {
    setSources((current) =>
      current.map((item, index) => (index === active ? source : item)),
    );
  }

  function updateAst(ast: GkdSelectorExpr) {
    setActiveSource(serializeGkdSelectorAst(ast));
  }

  function removeActiveSelector() {
    if (sources.length <= 1) return;
    const next = sources.filter((_, index) => index !== active);
    setSources(next);
    setActive(Math.max(0, Math.min(active, next.length - 1)));
  }

  function apply() {
    if (!result.candidate) return;
    onPreview?.(result.candidate);
    onApply(result.candidate);
  }

  return (
    <div className="full-selector-editor">
      <div className="full-selector-head">
        <div>
          <strong>完整选择器</strong>
          <span>支持 @ 目标、&& / || / !、关系、数量表达式、getChild / getPrev。</span>
        </div>
        <div className="full-selector-mode-tabs" role="tablist" aria-label="选择器编辑模式">
          <button
            type="button"
            role="tab"
            aria-selected={!sourceMode}
            className={!sourceMode ? "active" : ""}
            onClick={() => setSourceMode(false)}
          >
            可视化
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={sourceMode}
            className={sourceMode ? "active" : ""}
            onClick={() => setSourceMode(true)}
          >
            源码
          </button>
        </div>
      </div>

      {sources.length > 1 ? (
        <div className="full-selector-source-tabs" role="tablist" aria-label="matches 条目">
          {sources.map((_, index) => (
            <button
              key={index}
              type="button"
              role="tab"
              aria-selected={index === active}
              className={index === active ? "active" : ""}
              onClick={() => setActive(index)}
            >
              matches[{index + 1}]
            </button>
          ))}
          <button type="button" onClick={removeActiveSelector} disabled={sources.length <= 1}>
            删除此条
          </button>
        </div>
      ) : null}

      {sourceMode ? (
        <label className="full-selector-source-input">
          <span>选择器源码（官方语法，一行一条）</span>
          <textarea
            rows={4}
            value={activeSource}
            onChange={(event) => setActiveSource(event.target.value)}
          />
        </label>
      ) : parsed.ok ? (
        <SelectorExprEditor
          value={parsed.ast}
          onChange={updateAst}
        />
      ) : (
        <p className="full-selector-error" role="alert">
          源码暂时无法解析为可视化结构：{parsed.error}。可切到「源码」修正，或继续编辑源码。
        </p>
      )}

      <div className="full-selector-preview" role="status">
        {result.error ? (
          <strong className="full-selector-error">{result.error}</strong>
        ) : (
          <strong>
            当前快照命中 {result.validation?.hitCount ?? 0} 个
            {candidate.rule.action === "swipe" ? "触发节点" : "点击目标"}
          </strong>
        )}
        <code>{activeSource}</code>
      </div>

      <div className="full-selector-actions">
        <button type="button" onClick={() => setSources(initial)}>
          还原当前规则
        </button>
        <button type="button" onClick={() => {
          const next = [...sources, "*[text=\"\"]"];
          setSources(next);
          setActive(next.length - 1);
        }}>
          添加匹配条件
        </button>
        <button
          type="button"
          disabled={!result.candidate}
          onClick={apply}
        >
          应用完整选择器
        </button>
      </div>
    </div>
  );
}
