/** Split from FullSelectorEditor.tsx — behavior preserved; public API is re-exported by ./FullSelectorEditor. */
import { COMPARISON_OPERATORS, defaultGkdConditionExpr, type GkdComparisonOperator, type GkdConditionExpr, type GkdLogicalOperator } from "../lib/selectorAst";
import { ValueField } from "./fullSelectorValueField";

export function ConditionExprEditor({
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
