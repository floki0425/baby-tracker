import {
  clockLabel,
  currentSide,
  elapsedMs,
  isPaused,
  isSuspiciouslyShort,
  pastFeedSegments,
  pause,
  resume,
  sideMs,
  startSegments,
  stop,
  switchSide,
} from '@/features/logging/breastfeed-timer';

const min = (n: number) => n * 60_000;

test('each side keeps its own minutes across several switches and a pause (QL-4)', () => {
  let s = startSegments('left', 0);
  s = switchSide(s, min(5)); // left 5
  s = pause(s, min(8)); // right 3
  expect(isPaused(s)).toBe(true);
  expect(currentSide(s)).toBe('right');
  s = resume(s, min(20)); // 12 minutes paused, not counted
  s = switchSide(s, min(22)); // right 2 more
  s = stop(s, min(26)); // left 4 more
  expect(sideMs(s, min(99))).toEqual({ left: min(9), right: min(5) });
  expect(elapsedMs(s, min(99))).toBe(min(14));
});

test('a running timer keeps counting from its timestamps, so hours away still read true (AC-3)', () => {
  const s = startSegments('right', 0);
  expect(elapsedMs(s, min(8 * 60))).toBe(min(480));
});

test('resume does nothing to a running timer', () => {
  const s = startSegments('left', 0);
  expect(resume(s, min(1))).toBe(s);
});

test('a phone clock set back never gives negative time', () => {
  expect(elapsedMs(startSegments('left', min(10)), min(5))).toBe(0);
});

test('a past feed lays left then right back to back from the start', () => {
  expect(pastFeedSegments(0, 10, 5)).toEqual([
    { side: 'left', startedAt: 0, endedAt: min(10) },
    { side: 'right', startedAt: min(10), endedAt: min(15) },
  ]);
  expect(pastFeedSegments(0, 0, 7)).toEqual([{ side: 'right', startedAt: 0, endedAt: min(7) }]);
});

test('feeds under 10 seconds are flagged as possible mistakes', () => {
  expect(isSuspiciouslyShort(startSegments('left', 0), 6_000)).toBe(true);
  expect(isSuspiciouslyShort(startSegments('left', 0), 10_000)).toBe(false);
});

test('the big clock reads minutes and seconds, adding hours past one hour', () => {
  expect(clockLabel(65_000)).toBe('1:05');
  expect(clockLabel(3_729_000)).toBe('1:02:09');
});
