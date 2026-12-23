import { useEffect, useMemo, useState } from "react";
import type { ParsedGkdSnapshot } from "../types/gkdSnapshot";
import type { SelectorCandidate } from "../types/ruleDraft";
import {
  COMPARISON_OPERATORS,
  defaultGkdAttributeSelector,
  defaultGkdConditionExpr,
  defaultGkdSelectorChain,
  parseGkdSelectorAst,
  parseGkdValueExpressionOrRaw,
  serializeGkdSelectorAst,
  serializeGkdValueExpr,
  type GkdAttributeSelector,
  type GkdComparisonOperator,
  type GkdConditionExpr,
  type GkdLogicalOperator,
  type GkdRelationOperator,
  type GkdSelectorChain,
  type GkdSelectorExpr,
  type GkdValueExpr,
} from "../lib/selectorAst";
import { applySelectorExpressionDraft } from "../lib/conditionEditor";
import "./FullSelectorEditor.css";

export interface FullSelectorEditorProps {
  snapshot: ParsedGkdSnapshot;
  candidate: SelectorCandidate;
  onPreview?: (candidate: SelectorCandidate | null) => void;
  onApply: (candidate: SelectorCandidate) => void;
}

const VALUE_SHORTCUTS = [
  "text", "desc", "id", "vid", "clickable", "visibleToUser",
  "width", "height", "left", "top", "right", "bottom", "parent",
  "getChild(0)", "getChild(1)", "getPrev(1)", "getPrev(2)",
  "getPrev(1).text", "getChild(0).text",
];

const RELATION_OPTIONS: Array<{ value: GkdRelationOperator; label: string }> = [
  { value: "+", label: "+ 前置兄弟" },
  { value: "-", label: "- 后置兄弟" },
  { value: ">", label: "> 祖先" },
  { value: "<", label: "< 直接子节点" },
  { value: "<<", label: "<< 子孙" },
  { value: "->", label: "-> 之前已查询节点" },
];

const RANGE_PRESETS = [
  { value: "", label: "相邻 / 无偏移" },
  { value: "1", label: "距离 1" },
  { value: "2", label: "距离 2" },
  { value: "n", label: "任意 n" },
  { value: "2n-1", label: "奇数 2n-1" },
  { value: "(1,3,5)", label: "元组 (1,3,5)" },
];

function ValueField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: GkdValueExpr;
  onChange: (value: GkdValueExpr) => void;
}) {
  const text = serializeGkdValueExpr(value);
  return (
    <div className="full-selector-value-field">
      <span>{label}</span>
      <input
        type="text"
        value={text}
        placeholder="text / getChild(0).text / getPrev(1).id"
        aria-label={label + "值表达式"}
        onChange={(event) => onChange(parseGkdValueExpressionOrRaw(event.target.value))}
      />
      <select
        value=""
        aria-label={label + "常用表达式"}
        onChange={(event) => {
          if (event.target.value) {
            onChange(parseGkdValueExpressionOrRaw(event.target.value));
          }
        }}
      >
        <option value="">常用表达式…</option>
        {VALUE_SHORTCUTS.map((item) => (
          <option key={item} value={item}>{item}</option>
        ))}
      </select>
    </div>
  );
}

function ConditionExprEditor({
  value,
  onChange,
  depth = 0,
}: {
  value: GkdConditionExpr;
  onChange: (value: GkdConditionExpr) => void;
  depth?: number;
}) {
  const kind = value.kind === "comparison"
    ? "comparison"
    : value.kind === "not"
      ? "not"
      : "logical";
  return (
    <div className="full-selector-condition-node" data-depth={depth}>
      <div className="full-selector-row">
        <label className="full-selector-compact">
          <span>条件结构</span>
          <select
            value={kind}
            aria-label="条件结构"
            onChange={(event) => {
              const next = event.target.value;
              if (next === "comparison") {
                onChange(defaultGkdConditionExpr());
              } else if (next === "not") {
                onChange({ kind: "not", item: value });
              } else if (next === "logical") {
                onChange({
                  kind: "logical",
                  op: value.kind === "logical" ? value.op : "&&",
                  items: value.kind === "logical"
                    ? value.items
                    : [value, defaultGkdConditionExpr()],
                });
              }
            }}
          >
            <option value="comparison">比较</option>
            <option value="logical">逻辑组合 && / ||</option>
            <option value="not">取反 !</option>
          </select>
        </label>
        {value.kind === "logical" ? (
          <label className="full-selector-compact">
            <span>逻辑运算</span>
            <select
              value={value.op}
              onChange={(event) =>
                onChange({ ...value, op: event.target.value as GkdLogicalOperator })
              }
            >
              <option value="&&">&& 全部满足</option>
              <option value="||">|| 任一满足</option>
            </select>
          </label>
        ) : null}
        {value.kind === "not" ? <span className="full-selector-badge">! 取反</span> : null}
      </div>

      {value.kind === "comparison" ? (
        <div className="full-selector-comparison">
          <ValueField
            label="左值"
            value={value.left}
            onChange={(left) => onChange({ ...value, left })}
          />
          <label className="full-selector-compact">
            <span>比较操作符</span>
            <select
              value={value.op}
              onChange={(event) =>
                onChange({ ...value, op: event.target.value as GkdComparisonOperator })
              }
            >
              {COMPARISON_OPERATORS.map((op) => (
                <option key={op} value={op}>{op}</option>
              ))}
            </select>
          </label>
          <ValueField
            label="右值"
            value={value.right}
            onChange={(right) => onChange({ ...value, right })}
          />
        </div>
      ) : null}

      {value.kind === "logical" ? (
        <div className="full-selector-children">
          {value.items.map((item, index) => (
            <div className="full-selector-child" key={index}>
              <ConditionExprEditor
                value={item}
                depth={depth + 1}
                onChange={(next) =>
                  onChange({
                    ...value,
                    items: value.items.map((current, itemIndex) =>
                      itemIndex === index ? next : current,
                    ),
                  })
                }
              />
              <button
                type="button"
                className="full-selector-remove"
                aria-label={`删除条件分支 ${index + 1}`}
                disabled={value.items.length <= 1}
                onClick={() =>
                  onChange({
                    ...value,
                    items: value.items.filter((_, itemIndex) => itemIndex !== index),
                  })
                }
              >
                删除分支
              </button>
            </div>
          ))}
          <button
            type="button"
            onClick={() => onChange({
              ...value,
              items: [...value.items, defaultGkdConditionExpr()],
            })}
          >
            添加条件
          </button>
        </div>
      ) : null}

      {value.kind === "not" ? (
        <div className="full-selector-children">
          <ConditionExprEditor
            value={value.item}
            depth={depth + 1}
            onChange={(item) => onChange({ ...value, item })}
          />
        </div>
      ) : null}
    </div>
  );
}

function AttributeSelectorEditor({
  value,
  onChange,
  label,
}: {
  value: GkdAttributeSelector;
  onChange: (value: GkdAttributeSelector) => void;
  label: string;
}) {
  return (
    <div className="full-selector-attribute">
      <div className="full-selector-row">
        <label className="full-selector-check">
          <input
            type="checkbox"
            checked={value.target}
            onChange={(event) => onChange({ ...value, target: event.target.checked })}
          />
          <span>@ 目标节点</span>
        </label>
        <label className="full-selector-type">
          <span>{label}类型</span>
          <input
            type="text"
            value={value.typeName}
            placeholder="任意类型 * 或 TextView / android.widget.TextView"
            onChange={(event) => onChange({ ...value, typeName: event.target.value })}
          />
        </label>
      </div>
      {value.brackets.map((condition, index) => (
        <div className="full-selector-bracket" key={index}>
          <div className="full-selector-row">
            <strong>[ 条件组 {index + 1} ]</strong>
            <button
              type="button"
              className="full-selector-remove"
              aria-label={`删除条件组 ${index + 1}`}
              onClick={() =>
                onChange({
                  ...value,
                  brackets: value.brackets.filter((_, itemIndex) => itemIndex !== index),
                })
              }
            >
              删除条件组
            </button>
          </div>
          <ConditionExprEditor
            value={condition}
            onChange={(next) =>
              onChange({
                ...value,
                brackets: value.brackets.map((current, itemIndex) =>
                  itemIndex === index ? next : current,
                ),
              })
            }
          />
        </div>
      ))}
      <button
        type="button"
        onClick={() => onChange({ ...value, brackets: [...value.brackets, defaultGkdConditionExpr()] })}
      >
        添加条件组 [ ]
      </button>
    </div>
  );
}

function SelectorChainEditor({
  value,
  onChange,
}: {
  value: GkdSelectorChain;
  onChange: (value: GkdSelectorChain) => void;
}) {
  return (
    <div className="full-selector-chain">
      <AttributeSelectorEditor
        label="起始"
        value={value.head}
        onChange={(head) => onChange({ ...value, head })}
      />
      {value.relations.map((relation, index) => (
        <div className="full-selector-relation" key={index}>
          <div className="full-selector-row">
            <label className="full-selector-compact">
              <span>关系操作符</span>
              <select
                value={relation.op}
                onChange={(event) =>
                  onChange({
                    ...value,
                    relations: value.relations.map((item, itemIndex) =>
                      itemIndex === index
                        ? { ...item, op: event.target.value as GkdRelationOperator }
                        : item,
                    ),
                  })
                }
              >
                {RELATION_OPTIONS.map((item) => (
                  <option key={item.value} value={item.value}>{item.label}</option>
                ))}
              </select>
            </label>
            <label className="full-selector-compact">
              <span>数量关系</span>
              <input
                type="text"
                value={relation.range}
                placeholder="留空 / 2 / n / 2n+1 / (1,3,5)"
                onChange={(event) =>
                  onChange({
                    ...value,
                    relations: value.relations.map((item, itemIndex) =>
                      itemIndex === index ? { ...item, range: event.target.value } : item,
                    ),
                  })
                }
              />
            </label>
            <button
              type="button"
              className="full-selector-remove"
              aria-label={`删除关系 ${index + 1}`}
              onClick={() =>
                onChange({
                  ...value,
                  relations: value.relations.filter((_, itemIndex) => itemIndex !== index),
                })
              }
            >
              删除关系
            </button>
          </div>
          <div className="full-selector-presets">
            {RANGE_PRESETS.map((preset) => (
              <button
                key={preset.value || "none"}
                type="button"
                onClick={() =>
                  onChange({
                    ...value,
                    relations: value.relations.map((item, itemIndex) =>
                      itemIndex === index ? { ...item, range: preset.value } : item,
                    ),
                  })
                }
              >
                {preset.label}
              </button>
            ))}
          </div>
          <AttributeSelectorEditor
            label={`关系 ${index + 1} 的属性`}
            value={relation.selector}
            onChange={(selector) =>
              onChange({
                ...value,
                relations: value.relations.map((item, itemIndex) =>
                  itemIndex === index ? { ...item, selector } : item,
                ),
              })
            }
          />
        </div>
      ))}
      <button
        type="button"
        onClick={() =>
          onChange({
            ...value,
            relations: [
              ...value.relations,
              { op: "+", range: "", selector: defaultGkdAttributeSelector() },
            ],
          })
        }
      >
        添加节点关系
      </button>
    </div>
  );
}

function SelectorExprEditor({
  value,
  onChange,
  depth = 0,
}: {
  value: GkdSelectorExpr;
  onChange: (value: GkdSelectorExpr) => void;
  depth?: number;
}) {
  const kindSelectValue = value.kind === "chain"
    ? "chain"
    : value.kind === "not"
      ? "not"
      : value.op;
  return (
    <div className="full-selector-expr-node" data-depth={depth}>
      <div className="full-selector-row">
        <label className="full-selector-compact">
          <span>选择器结构</span>
          <select
            value={kindSelectValue}
            aria-label="选择器结构"
            onChange={(event) => {
              const next = event.target.value;
              if (next === "chain") {
                onChange(defaultGkdSelectorChain());
              } else if (next === "not") {
                onChange({ kind: "not", item: value });
              } else if (next === "&&" || next === "||") {
                onChange({
                  kind: "logical",
                  op: next,
                  items: value.kind === "logical" ? value.items : [value, defaultGkdSelectorChain()],
                });
              }
            }}
          >
            <option value="chain">节点关系链</option>
            <option value="&&">逻辑且 &&</option>
            <option value="||">逻辑或 ||</option>
            <option value="not">取反 !</option>
          </select>
        </label>
        {value.kind === "logical" ? (
          <span className="full-selector-badge">
            {value.op === "&&" ? "&& 所有分支满足" : "|| 任一分支满足"}
          </span>
        ) : null}
        {value.kind === "not" ? <span className="full-selector-badge">! 取反</span> : null}
      </div>

      {value.kind === "chain" ? (
        <SelectorChainEditor value={value} onChange={onChange} />
      ) : null}
      {value.kind === "not" ? (
        <div className="full-selector-children">
          <SelectorExprEditor value={value.item} depth={depth + 1} onChange={(item) => onChange({ ...value, item })} />
        </div>
      ) : null}
      {value.kind === "logical" ? (
        <div className="full-selector-children">
          {value.items.map((item, index) => (
            <div className="full-selector-child" key={index}>
              <SelectorExprEditor
                value={item}
                depth={depth + 1}
                onChange={(next) =>
                  onChange({
                    ...value,
                    items: value.items.map((current, itemIndex) =>
                      itemIndex === index ? next : current,
                    ),
                  })
                }
              />
              <button
                type="button"
                className="full-selector-remove"
                disabled={value.items.length <= 1}
                onClick={() =>
                  onChange({
                    ...value,
                    items: value.items.filter((_, itemIndex) => itemIndex !== index),
                  })
                }
              >
                删除分支
              </button>
            </div>
          ))}
          <button
            type="button"
            onClick={() => onChange({
              ...value,
              items: [...value.items, defaultGkdSelectorChain()],
            })}
          >
            添加选择器分支
          </button>
        </div>
      ) : null}
    </div>
  );
}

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
