import type { Tracker } from '@/components/ui/tracker-badge';
import type { Entry, EntryType } from '@/db/types';
import { growthLabel } from '@/features/records/records';
import type { Format } from '@/lib/units';

/** One colour per tracker type (UX plan, Timeline entry row). */
export const TRACKER: Record<EntryType, Tracker> = {
  breastfeed: 'feed',
  bottle: 'feed',
  diaper: 'diaper',
  sleep: 'sleep',
  pump: 'pump',
  growth: 'growth',
  vaccination: 'health',
  milestone: 'milestone',
};

const TITLES: Record<EntryType, string> = {
  breastfeed: 'Breastfeed',
  bottle: 'Bottle',
  diaper: 'Diaper',
  sleep: 'Sleep',
  pump: 'Pump',
  growth: 'Growth',
  vaccination: 'Vaccination',
  milestone: 'Milestone',
};

export const entryTitle = (entry: Entry) => TITLES[entry.type];

/** "1h 05m", "14m", "45s": a timed entry's length. */
export function durationLabel(ms: number): string {
  const mins = Math.floor(ms / 60_000);
  if (mins < 1) return `${Math.max(0, Math.round(ms / 1000))}s`;
  if (mins < 60) return `${mins}m`;
  return `${Math.floor(mins / 60)}h ${String(mins % 60).padStart(2, '0')}m`;
}

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** The one fact parents scan for: wet or dirty, side, amount, duration. */
export function entryDetail(entry: Entry, fmt: Format): string {
  switch (entry.type) {
    case 'diaper':
      return capital(entry.details.kind);
    case 'breastfeed':
      return entry.details.segments
        .reduce<{ side: string; ms: number }[]>((acc, s) => {
          const ms = (s.endedAt ?? s.startedAt) - s.startedAt;
          const found = acc.find((a) => a.side === s.side);
          if (found) found.ms += ms;
          else acc.push({ side: s.side, ms });
          return acc;
        }, [])
        .map((s) => `${s.side === 'left' ? 'L' : 'R'} ${durationLabel(s.ms)}`)
        .join(' · ');
    case 'bottle':
      return fmt.volume(entry.details.amountMl);
    case 'pump':
      return entry.endedAt === null ? 'Pumping now' : fmt.volume(entry.details.totalMl);
    case 'sleep':
      return entry.endedAt ? durationLabel(entry.endedAt - entry.startedAt) : 'Asleep';
    case 'growth':
      return growthLabel(entry.details, fmt);
    case 'vaccination':
      return entry.details.dose ? `${entry.details.name} · dose ${entry.details.dose}` : entry.details.name;
    case 'milestone':
      return entry.details.title;
  }
}
