"use client";

import { useState } from "react";
import { formatNumber, toNonNegativeNumber, toNumber } from "../../lib/format.ts";

/**
 * A number field that shows thousands separators ("1,765,000"). It is a text
 * input, because a browser number input cannot display commas. While the user
 * is typing, their own text is kept as-is (so the caret never jumps); commas
 * are ignored when it is read back, and it is re-formatted on blur. Arrow up /
 * down still step the value, as they did on the old number input.
 */
export function NumberInput({
  value,
  onChange,
  ariaLabel,
  prefix,
  suffix,
  step = 1,
  allowNegative = false,
}: {
  value: number;
  onChange: (value: number) => void;
  ariaLabel: string;
  prefix?: string;
  suffix?: string;
  step?: number;
  allowNegative?: boolean;
}) {
  // null = not editing: show the formatted value. A string = the user's draft.
  const [draft, setDraft] = useState<string | null>(null);
  const clamp = (next: number) => (allowNegative ? next : Math.max(0, next));

  return (
    <span className="num-field">
      {prefix ? <i className="num-affix">{prefix}</i> : null}
      <input
        aria-label={ariaLabel}
        type="text"
        inputMode={allowNegative ? "text" : "decimal"}
        autoComplete="off"
        value={draft ?? formatNumber(value)}
        onFocus={(event) => {
          setDraft(formatNumber(value));
          event.target.select();
        }}
        onBlur={() => setDraft(null)}
        onChange={(event) => {
          const raw = event.target.value;
          setDraft(raw);
          onChange(
            allowNegative ? toNumber(raw, value) : toNonNegativeNumber(raw, value),
          );
        }}
        onKeyDown={(event) => {
          if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
          event.preventDefault();
          const next = clamp(value + (event.key === "ArrowUp" ? step : -step));
          setDraft(formatNumber(next));
          onChange(next);
        }}
      />
      {suffix ? <i className="num-affix">{suffix}</i> : null}
    </span>
  );
}

export function TextInput({
  value,
  onChange,
  ariaLabel,
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  ariaLabel: string;
  className?: string;
}) {
  return (
    <input
      aria-label={ariaLabel}
      className={className}
      type="text"
      value={value}
      onChange={(event) => onChange(event.target.value)}
    />
  );
}
