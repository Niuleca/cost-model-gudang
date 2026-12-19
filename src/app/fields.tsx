// Isian angka yang dipakai di seluruh panel. Nilai selalu milimeter; pengguna boleh
// mengetik "12 m" atau "1,5m" dan akan diubah otomatis.
import { useEffect, useState, type ReactNode } from 'react';
import { formatLength, parseLength } from '../core/units';

interface LengthFieldProps {
  label: string;
  value: number;
  onCommit: (mm: number) => void;
  min?: number;
  max?: number;
  disabled?: boolean;
}

export function LengthField({ label, value, onCommit, min = 0, max = 1e9, disabled }: LengthFieldProps) {
  const [text, setText] = useState(() => formatLength(value));
  const [bad, setBad] = useState(false);

  // Nilai dari luar (undo, ganti objek) harus terlihat di isian.
  useEffect(() => {
    setText(formatLength(value));
    setBad(false);
  }, [value]);

  const commit = (): void => {
    const parsed = parseLength(text);
    if (parsed === null || parsed < min || parsed > max) {
      setBad(true);
      setText(formatLength(value));
      setTimeout(() => setBad(false), 900);
      return;
    }
    setBad(false);
    if (parsed !== value) onCommit(parsed);
    else setText(formatLength(parsed));
  };

  return (
    <div className="field">
      <label>{label}</label>
      <input
        type="text"
        inputMode="decimal"
        className={bad ? 'bad' : undefined}
        value={text}
        disabled={disabled}
        onChange={(e) => setText(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            (e.target as HTMLInputElement).blur();
          }
          if (e.key === 'Escape') {
            setText(formatLength(value));
            (e.target as HTMLInputElement).blur();
          }
          e.stopPropagation();
        }}
      />
    </div>
  );
}

interface IntFieldProps {
  label: string;
  value: number;
  onCommit: (n: number) => void;
  min: number;
  max: number;
}

export function IntField({ label, value, onCommit, min, max }: IntFieldProps) {
  const [text, setText] = useState(() => String(value));
  useEffect(() => setText(String(value)), [value]);
  const commit = (): void => {
    const n = Number.parseInt(text, 10);
    if (!Number.isFinite(n) || n < min || n > max) {
      setText(String(value));
      return;
    }
    if (n !== value) onCommit(n);
  };
  return (
    <div className="field">
      <label>{label}</label>
      <input
        type="number"
        min={min}
        max={max}
        step={1}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
          e.stopPropagation();
        }}
      />
    </div>
  );
}

interface SelectFieldProps<T extends string> {
  label: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onCommit: (v: T) => void;
}

export function SelectField<T extends string>({ label, value, options, onCommit }: SelectFieldProps<T>) {
  return (
    <div className="field">
      <label>{label}</label>
      <select value={value} onChange={(e) => onCommit(e.target.value as T)} onKeyDown={(e) => e.stopPropagation()}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}

export function TextField({
  label,
  value,
  onCommit,
}: {
  label: string;
  value: string;
  onCommit: (v: string) => void;
}) {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  return (
    <div className="field">
      <label>{label}</label>
      <input
        type="text"
        style={{ textAlign: 'left', fontFamily: 'var(--sans)' }}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={() => text.trim() && text !== value && onCommit(text.trim())}
        onKeyDown={(e) => {
          if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
          e.stopPropagation();
        }}
      />
    </div>
  );
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="section">
      <h3>{title}</h3>
      {children}
    </div>
  );
}

export function Stat({ label, value, big }: { label: string; value: string; big?: boolean }) {
  return (
    <div className="stat">
      <dt>{label}</dt>
      <dd className={big ? 'big' : undefined}>{value}</dd>
    </div>
  );
}
