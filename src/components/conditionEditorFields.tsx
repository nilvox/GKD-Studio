/** Split from ConditionEditor.tsx — behavior preserved; public API is re-exported by ./ConditionEditor. */
import { useEffect, useRef, useState } from "react";
import { analyzeTextTemplate } from "../lib/textVariableSelector";
import { createConditionRowId, type ConditionEditorCondition, type ConditionEditorSelector } from "../lib/conditionEditor";
import { ATTR_LABELS, OP_LABELS, conditionMatchesVariableForm, remapVariableSourcesAfterRemove } from "./conditionEditorViewShared";

export function ConditionFields({
  label,
  value,
  onChange,
}: {
  label: string;
  value: ConditionEditorSelector;
  onChange: (value: ConditionEditorSelector) => void;
}) {
  const [variableSources, setVariableSources] = useState<Record<number, string>>({});
  const lastEmittedValueRef = useRef<ConditionEditorSelector>(value);

  useEffect(() => {
    if (lastEmittedValueRef.current !== value) {
      lastEmittedValueRef.current = value;
      setVariableSources({});
    }
  }, [value]);

  const emitValue = (nextValue: ConditionEditorSelector) => {
    lastEmittedValueRef.current = nextValue;
    onChange(nextValue);
  };

  const update = (index: number, patch: Partial<ConditionEditorCondition>) => {
    const nextConditions = value.conditions.map((condition, current) =>
      current === index ? { ...condition, ...patch } : condition,
    );
    setVariableSources((current) => {
      const next = { ...current };
      const previousCondition = value.conditions[index];
      const nextCondition = nextConditions[index];
      if (!previousCondition || !nextCondition) return current;

      if (patch.attr && patch.attr !== "text" && patch.attr !== "desc") {
        delete next[index];
      } else if (patch.value !== undefined) {
        if (analyzeTextTemplate(patch.value).hasVariable) {
          next[index] = patch.value;
        } else {
          delete next[index];
        }
      } else if (
        patch.op === "matches" &&
        !next[index] &&
        analyzeTextTemplate(previousCondition.value).hasVariable
      ) {
        next[index] = previousCondition.value;
      } else if (patch.op !== undefined && patch.op !== "matches") {
        if (!analyzeTextTemplate(nextCondition.value).hasVariable) {
          delete next[index];
        }
      }
      return next;
    });
    emitValue({
      ...value,
      conditions: nextConditions,
    });
  };

  const applyVariableForm = (
    index: number,
    form: "prefixSuffix" | "startsWith" | "endsWith" | "regex",
    source: string,
    template: ReturnType<typeof analyzeTextTemplate>,
  ) => {
    const condition = value.conditions[index];
    if (!condition) return;
    const baseId = condition.id ?? createConditionRowId();
    const replacements: ConditionEditorCondition[] = [];
    if (form === "prefixSuffix" && template.prefix && template.suffix) {
      replacements.push(
        { id: baseId, attr: condition.attr, op: "startsWith", value: template.prefix },
        {
          id: createConditionRowId(),
          attr: condition.attr,
          op: "endsWith",
          value: template.suffix,
        },
      );
    } else if (form === "startsWith" && template.prefix) {
      replacements.push({
        id: baseId,
        attr: condition.attr,
        op: "startsWith",
        value: template.prefix,
      });
    } else if (form === "endsWith" && template.suffix) {
      replacements.push({
        id: baseId,
        attr: condition.attr,
        op: "endsWith",
        value: template.suffix,
      });
    } else if (form === "regex" && template.regex) {
      replacements.push({
        id: baseId,
        attr: condition.attr,
        op: "matches",
        value: template.regex,
      });
    }
    if (replacements.length === 0) return;

    const previous = value.conditions[index - 1];
    const next = value.conditions[index + 1];
    const isPrefixSuffixPair =
      (condition.op === "startsWith" &&
        next?.op === "endsWith" &&
        next.attr === condition.attr &&
        variableSources[index + 1] === source) ||
      (condition.op === "endsWith" &&
        previous?.op === "startsWith" &&
        previous.attr === condition.attr &&
        variableSources[index - 1] === source);
    const start = condition.op === "endsWith" && isPrefixSuffixPair ? index - 1 : index;
    const count = isPrefixSuffixPair ? 2 : 1;

    const nextConditions = [...value.conditions];
    nextConditions.splice(start, count, ...replacements);
    setVariableSources((current) => {
      const nextSources: Record<number, string> = {};
      for (const [key, value] of Object.entries(current)) {
        const currentIndex = Number(key);
        if (currentIndex < start) {
          nextSources[currentIndex] = value;
        } else if (currentIndex >= start + count) {
          nextSources[currentIndex - count + replacements.length] = value;
        }
      }
      for (let offset = 0; offset < replacements.length; offset += 1) {
        nextSources[start + offset] = source;
      }
      return nextSources;
    });
    emitValue({ ...value, conditions: nextConditions });
  };

  return (
    <fieldset className="condition-editor-fields">
      <legend>{label}</legend>
      <label>
        <span>类型</span>
        <input
          value={value.typeName}
          placeholder="任意类型"
          onChange={(event) => emitValue({ ...value, typeName: event.target.value })}
        />
      </label>
      {value.conditions.map((condition, index) => {
        const rememberedSource = variableSources[index];
        const variableSource =
          rememberedSource ??
          (condition.op !== "matches" ? condition.value : "");
        const candidateTemplate =
          (condition.attr === "text" || condition.attr === "desc") && variableSource
            ? analyzeTextTemplate(variableSource)
            : null;
        const variableTemplate =
          candidateTemplate?.hasVariable &&
          (!rememberedSource || conditionMatchesVariableForm(condition, candidateTemplate))
            ? candidateTemplate
            : null;
        return (
          <div
            className="condition-editor-condition-wrap"
            key={condition.id ?? `cond-fallback-${index}`}
          >
            <div className="condition-editor-condition">
              <select
                aria-label={`${label}条件 ${index + 1} 属性`}
                value={condition.attr}
                onChange={(event) =>
                  update(index, {
                    attr: event.target.value as ConditionEditorCondition["attr"],
                  })
                }
              >
                {Object.entries(ATTR_LABELS).map(([attr, text]) => (
                  <option key={attr} value={attr}>{text}</option>
                ))}
              </select>
              <select
                aria-label={`${label}条件 ${index + 1} 关系`}
                value={condition.op}
                onChange={(event) =>
                  update(index, {
                    op: event.target.value as ConditionEditorCondition["op"],
                  })
                }
              >
                {Object.entries(OP_LABELS).map(([op, text]) => (
                  <option key={op} value={op}>{text}</option>
                ))}
              </select>
              <input
                aria-label={`${label}条件 ${index + 1} 值`}
                value={condition.value}
                onChange={(event) => update(index, { value: event.target.value })}
              />
              <button
                type="button"
                aria-label={`删除${label}条件 ${index + 1}`}
                onClick={() => {
                  setVariableSources((current) =>
                    remapVariableSourcesAfterRemove(current, index),
                  );
                  emitValue({
                    ...value,
                    conditions: value.conditions.filter((_, current) => current !== index),
                  });
                }}
              >
                删除
              </button>
            </div>
            {variableTemplate?.hasVariable && (
              <div className="condition-editor-variable-bar">
                <span>检测到动态变量：</span>
                {variableTemplate.prefix && variableTemplate.suffix && (
                  <button
                    type="button"
                    onClick={() =>
                      applyVariableForm(index, "prefixSuffix", variableSource, variableTemplate)
                    }
                  >
                    前后缀组合
                  </button>
                )}
                {variableTemplate.prefix && (
                  <button
                    type="button"
                    onClick={() =>
                      applyVariableForm(index, "startsWith", variableSource, variableTemplate)
                    }
                  >
                    仅开头
                  </button>
                )}
                {variableTemplate.suffix && (
                  <button
                    type="button"
                    onClick={() =>
                      applyVariableForm(index, "endsWith", variableSource, variableTemplate)
                    }
                  >
                    仅结尾
                  </button>
                )}
                {variableTemplate.regex && (
                  <button
                    type="button"
                    onClick={() =>
                      applyVariableForm(index, "regex", variableSource, variableTemplate)
                    }
                  >
                    变量正则
                  </button>
                )}
              </div>
            )}
          </div>
        );
      })}
      <div className="condition-editor-field-actions">
        <button
          type="button"
          onClick={() =>
            emitValue({
              ...value,
              conditions: [
                ...value.conditions,
                { id: createConditionRowId(), attr: "text", op: "eq", value: "" },
              ],
            })
          }
        >
          添加条件
        </button>
        <label className="condition-editor-toggle">
          <input
            type="checkbox"
            checked={value.clickable}
            onChange={(event) => emitValue({ ...value, clickable: event.target.checked })}
          />
          可点击
        </label>
        <label className="condition-editor-toggle">
          <input
            type="checkbox"
            checked={value.visibleToUser}
            onChange={(event) =>
              emitValue({ ...value, visibleToUser: event.target.checked })
            }
          />
          用户可见
        </label>
      </div>
    </fieldset>
  );
}
