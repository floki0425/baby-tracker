import { pastSleepError, sleepLabel } from '@/features/logging/sleep';
import { isForgotten, timerElapsed, type Timer } from '@/features/logging/timers';

const at = (h: number, m = 0, d = 29) => new Date(2026, 10, d, h, m).getTime(); // local time

test('sleeps starting 19:00 to 06:59 are night, the rest are naps', () => {
  expect(sleepLabel(at(19))).toBe('night');
  expect(sleepLabel(at(2))).toBe('night');
  expect(sleepLabel(at(6, 59))).toBe('night');
  expect(sleepLabel(at(7))).toBe('nap');
  expect(sleepLabel(at(18, 59))).toBe('nap');
});

test('a past sleep must end after it starts, not in the future, within 24 hours', () => {
  const now = at(12);
  expect(pastSleepError(at(9), at(10), now)).toBeNull();
  expect(pastSleepError(at(21, 0, 28), at(6), now)).toBeNull(); // across midnight
  expect(pastSleepError(at(10), at(9), now)).toMatch(/after the start/);
  expect(pastSleepError(at(11), at(13), now)).toMatch(/future/);
  expect(pastSleepError(at(9, 0, 27), at(10), now)).toMatch(/24 hours/);
});

const sleep = (startedAt: number) => ({ type: 'sleep', startedAt, endedAt: null, details: { label: 'nap' } }) as Timer;
const feed = (startedAt: number, segments: unknown[]) =>
  ({ type: 'breastfeed', startedAt, endedAt: null, details: { segments } }) as Timer;

test('sleep counts from its start; a feed leaves out pauses', () => {
  expect(timerElapsed(sleep(at(9)), at(9, 42))).toBe(42 * 60_000);
  const paused = feed(at(9), [{ side: 'left', startedAt: at(9), endedAt: at(9, 10) }]);
  expect(timerElapsed(paused, at(11))).toBe(10 * 60_000);
});

test('"Still going?" follows decision Q5: feeds after 60 minutes, sleep after 14 hours, paused or not', () => {
  expect(isForgotten(sleep(at(0)), at(14))).toBe(false);
  expect(isForgotten(sleep(at(0)), at(14, 1))).toBe(true);
  const paused = feed(at(9), [{ side: 'left', startedAt: at(9), endedAt: at(9, 10) }]);
  expect(isForgotten(paused, at(10))).toBe(false);
  expect(isForgotten(paused, at(10, 1))).toBe(true);
});
