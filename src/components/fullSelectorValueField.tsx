/** Split from FullSelectorEditor.tsx — behavior preserved; public API is re-exported by ./FullSelectorEditor. */
import { parseGkdValueExpressionOrRaw, serializeGkdValueExpr, type GkdValueExpr } from "../lib/selectorAst";
import { VALUE_SHORTCUTS } from "./fullSelectorEditorShared";

export function ValueField({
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
