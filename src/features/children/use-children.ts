import { listChildren } from '@/db/repositories/children';
import { useLiveQuery } from '@/db/use-live-query';

/** The household's children, kept up to date; `undefined` while the first read runs. */
export function useChildren() {
  return useLiveQuery('children', listChildren);
}

/** The child that Today and log sheets act on. */
export function useSelectedChild() {
  // shortcut: always the first child; the child switcher (backlog item 18) stores the real choice.
  return useChildren()?.[0];
}
