import { useEffect, useState } from 'react';
import { api, type Branch, type Me } from '../api';

const KEY = 'doori:branch';

function remembered(): string {
  try {
    return localStorage.getItem(KEY) ?? '';
  } catch {
    return '';
  }
}

/** The branches this user works with, and the one the counter is showing. */
export function useBranches(me: Me): { branches: Branch[]; branch: Branch | undefined; pick: (id: string) => void } {
  const [branches, setBranches] = useState<Branch[]>([]);
  const [picked, setPicked] = useState(remembered);

  useEffect(() => {
    api
      .branches()
      .then((list) => setBranches(Array.isArray(list) ? list : []))
      .catch(() => undefined);
  }, []);

  // A cashier's list has only their branch, so a remembered choice from a manager is ignored.
  const branch = branches.find((b) => b.id === (me.branch?.id ?? picked)) ?? branches[0];
  const pick = (id: string) => {
    setPicked(id);
    try {
      localStorage.setItem(KEY, id);
    } catch {
      // storage blocked: the choice lasts until reload
    }
  };
  return { branches, branch, pick };
}

/** Shown only when there is something to choose between. */
export function BranchPicker({
  branches,
  value,
  onChange,
  all = false,
}: {
  branches: Branch[];
  value: string | undefined;
  onChange: (id: string) => void;
  /** offer "all branches" */
  all?: boolean;
}) {
  if (branches.length < 2) return null;
  return (
    <label className="branch-picker">
      الفرع
      <select value={value ?? ''} onChange={(e) => onChange(e.target.value)}>
        {all && <option value="">كل الفروع</option>}
        {branches.map((b) => (
          <option key={b.id} value={b.id}>
            {b.name}
          </option>
        ))}
      </select>
    </label>
  );
}
