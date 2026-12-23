/** Split from SwipeTrajectoryBar.tsx — behavior preserved; public API is re-exported by ./SwipeTrajectoryBar. */
import { type RefObject } from "react";
import type { GkdCoordValue } from "../types/ruleDraft";

export function SwipeExpressionField({
  label,
  value,
  error,
  inputRef,
  onChange,
}: {
  label: string;
  value: GkdCoordValue | undefined;
  error?: string;
  inputRef?: RefObject<HTMLInputElement | null>;
  onChange: (value: string) => void;
}) {
  return (
    <label className="swipe-field">
      <span>
        {label}
        <span aria-hidden="true" className="swipe-field-required">
          *
        </span>
      </span>
      <input
        ref={inputRef}
        aria-invalid={Boolean(error)}
        aria-required="true"
        className={`swipe-field-input${error ? " is-invalid" : ""}`}
        required
        spellCheck={false}
        type="text"
        value={value === undefined ? "" : String(value)}
        onChange={(event) => onChange(event.target.value)}
      />
      {error && (
        <small className="swipe-field-error" role="alert">
          {error}
        </small>
      )}
    </label>
  );
}
