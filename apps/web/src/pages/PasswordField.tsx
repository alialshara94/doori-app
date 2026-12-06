import { useState } from 'react';

/** Password input with a show/hide toggle (fewer typos on a phone). */
export function PasswordField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const [shown, setShown] = useState(false);
  return (
    <label>
      كلمة السر
      <span className="pw">
        <input
          type={shown ? 'text' : 'password'}
          autoComplete="current-password"
          required
          value={value}
          onChange={(e) => onChange(e.target.value)}
          dir="ltr"
        />
        <button type="button" className="btn btn--link pw__toggle" onClick={() => setShown((v) => !v)} aria-pressed={shown}>
          {shown ? 'إخفاء' : 'إظهار'}
        </button>
      </span>
    </label>
  );
}
