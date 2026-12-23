/** Split from FullSelectorEditor.tsx — behavior preserved; public API is re-exported by ./FullSelectorEditor. */
import { defaultGkdAttributeSelector, defaultGkdConditionExpr, defaultGkdSelectorChain, type GkdAttributeSelector, type GkdRelationOperator, type GkdSelectorChain, type GkdSelectorExpr } from "../lib/selectorAst";
import { ConditionExprEditor } from "./fullSelectorConditionEditor";
import { RANGE_PRESETS, RELATION_OPTIONS } from "./fullSelectorEditorShared";

export function AttributeSelectorEditor({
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

export function SelectorChainEditor({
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

export function SelectorExprEditor({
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
