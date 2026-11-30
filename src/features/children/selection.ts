import type { Child } from '@/db/types';

/** The chosen child, or the first one when none was chosen or the chosen one is gone. */
export const pickSelected = (children: Child[], id: string | null) => children.find((c) => c.id === id) ?? children[0];

/** Who a log is for: one child, or both (UX plan, Twins and siblings). Starts on the selected child. */
export function logTargets(children: Child[], selected: Child | undefined, pick: string | null): Child[] {
  if (pick === 'both' && children.length > 1) return children;
  const one = pickSelected(children, pick ?? selected?.id ?? null);
  return one ? [one] : [];
}

/** "Ava", or "Ava and Ben": for sheet titles and the undo message. */
export const childNames = (children: Child[]) => children.map((c) => c.name).join(' and ');
