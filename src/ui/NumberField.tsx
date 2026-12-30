import { useState } from 'react';

/**
 * A labelled number box that can be emptied and typed into.
 *
 * What is being typed is kept here until it is left, because half a number is
 * not yet a number: an emptied box read as 0 moved the garden to the equator,
 * and the minus sign of a longitude could not be typed at all. Leaving the box
 * shows the figure actually in use, which may have been brought into range.
 */
export function NumberField({
  label,
  value,
  step,
  limit,
  onChange,
}: {
  label: string;
  value: number;
  step: number;
  /** The furthest it can go either side of zero, if it has one. */
  limit?: number;
  onChange: (value: number) => void;
}) {
  const [typed, setTyped] = useState<string | null>(null);
  return (
    <label className="field">
      <span>{label}</span>
      <input
        type="number"
        step={step}
        min={limit === undefined ? undefined : -limit}
        max={limit}
        value={typed ?? value}
        onChange={(e) => {
          setTyped(e.target.value);
          const next = e.target.valueAsNumber;
          if (Number.isFinite(next)) onChange(next);
        }}
        onBlur={() => setTyped(null)}
      />
    </label>
  );
}
