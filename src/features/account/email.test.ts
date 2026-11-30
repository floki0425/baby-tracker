import { cleanCode, isCode, isEmail, resendWait } from '@/features/account/email';

test('emails are checked loosely for typos', () => {
  expect(isEmail(' maya@example.com ')).toBe(true);
  expect(isEmail('maya@example')).toBe(false);
  expect(isEmail('maya example.com')).toBe(false);
});

test('codes are 6 digits, spaces ignored', () => {
  expect(isCode('123 456')).toBe(true);
  expect(cleanCode(' 123 456 ')).toBe('123456');
  expect(isCode('12345')).toBe(false);
  expect(isCode('12345a')).toBe(false);
});

test('a new code can be requested 60 seconds after the last', () => {
  expect(resendWait(null, 1000)).toBe(0);
  expect(resendWait(0, 1_000)).toBe(59);
  expect(resendWait(0, 60_000)).toBe(0);
});
