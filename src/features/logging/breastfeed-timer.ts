import type { EpochMs, Side } from '@/db/types';

// The breastfeeding timer is its segments: one per stretch on one side. Paused means every
// segment is closed while the entry itself has no end yet. Elapsed time comes from timestamps
// alone, so a timer survives the app closing, a restart and hours away (PRD AC-3).

export type Segment = { side: Side; startedAt: EpochMs; endedAt: EpochMs | null };

const open = (segments: Segment[]) => segments.find((s) => s.endedAt === null);
const closeAll = (segments: Segment[], now: EpochMs) => segments.map((s) => (s.endedAt === null ? { ...s, endedAt: now } : s));

export const startSegments = (side: Side, now: EpochMs): Segment[] => [{ side, startedAt: now, endedAt: null }];

export const isPaused = (segments: Segment[]) => !open(segments);

/** The side being fed now, or the last one used while paused. */
export const currentSide = (segments: Segment[]): Side => (open(segments) ?? segments[segments.length - 1]).side;

export const otherSide = (side: Side): Side => (side === 'left' ? 'right' : 'left');

/** Closes this side's stretch and opens the other's, so each side's minutes stay separate. */
export const switchSide = (segments: Segment[], now: EpochMs): Segment[] => [
  ...closeAll(segments, now),
  { side: otherSide(currentSide(segments)), startedAt: now, endedAt: null },
];

export const pause = (segments: Segment[], now: EpochMs): Segment[] => closeAll(segments, now);

export const resume = (segments: Segment[], now: EpochMs): Segment[] =>
  isPaused(segments) ? [...segments, { side: currentSide(segments), startedAt: now, endedAt: null }] : segments;

/** Stopping closes the open stretch; the caller sets the entry's end to the same moment. */
export const stop = (segments: Segment[], now: EpochMs): Segment[] => closeAll(segments, now);

/** Feeding time per side, not counting pauses. A clock set back never makes it negative. */
export function sideMs(segments: Segment[], now: EpochMs): Record<Side, number> {
  const ms = { left: 0, right: 0 };
  for (const s of segments) ms[s.side] += Math.max(0, (s.endedAt ?? now) - s.startedAt);
  return ms;
}

export function elapsedMs(segments: Segment[], now: EpochMs): number {
  const { left, right } = sideMs(segments, now);
  return left + right;
}

/** A past feed typed in by hand: left first, then right, back to back from the start time. */
export function pastFeedSegments(startedAt: EpochMs, leftMin: number, rightMin: number): Segment[] {
  const segments: Segment[] = [];
  let at = startedAt;
  for (const [side, min] of [['left', leftMin], ['right', rightMin]] as const) {
    if (min > 0) segments.push({ side, startedAt: at, endedAt: (at += min * 60_000) });
  }
  return segments;
}

/** Under 10 seconds asks first, to catch a mistaken tap (UX plan, timer edge cases). */
export const isSuspiciouslyShort = (segments: Segment[], now: EpochMs) => elapsedMs(segments, now) < 10_000;

/** "12:05" or "1:02:09": the big clock on the active timer screen. */
export function clockLabel(ms: number): string {
  const total = Math.floor(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}
