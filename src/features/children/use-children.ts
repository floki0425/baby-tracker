import { listChildren } from '@/db/repositories/children';
import { useLiveQuery } from '@/db/use-live-query';

/** The household's children, kept up to date; `undefined` while the first read runs. */
export function useChildren() {
  return useLiveQuery('children', listChildren);
}
