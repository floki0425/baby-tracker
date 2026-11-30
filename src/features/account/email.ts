/** Enough to catch typos before asking Supabase to send a code; Supabase does the real check. */
export const isEmail = (text: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text.trim());

/** The 6-digit code from the sign-in email, ignoring spaces a parent may paste with it. */
export const cleanCode = (text: string) => text.replace(/\s/g, '');
export const isCode = (text: string) => /^\d{6}$/.test(cleanCode(text));

/** Supabase allows one code request per 60 seconds; seconds left before another can be sent. */
export const resendWait = (sentAt: number | null, now: number) => (sentAt === null ? 0 : Math.max(0, Math.ceil((sentAt + 60_000 - now) / 1000)));
