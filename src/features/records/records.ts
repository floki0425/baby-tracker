import type { SQLiteDatabase } from 'expo-sqlite';

import { ensureHousehold } from '@/db/repositories/children';
import { deleteEntry, saveEntry } from '@/db/repositories/entries';
import type { Child, Entry, EpochMs } from '@/db/types';
import { entryBase } from '@/features/logging/entry-base';

export type RecordType = 'growth' | 'vaccination' | 'milestone';
export type RecordEntry = Extract<Entry, { type: RecordType }>;
export type RecordDetails = { [K in RecordType]: Extract<Entry, { type: K }>['details'] };

export const RECORD_TYPES: RecordType[] = ['growth', 'vaccination', 'milestone'];
export const isRecordType = (type: string): type is RecordType => (RECORD_TYPES as string[]).includes(type);
export const isRecord = (entry: Entry): entry is RecordEntry => isRecordType(entry.type);

export const RECORD_TITLES: Record<RecordType, { history: string; log: string }> = {
  growth: { history: 'Growth', log: 'Growth' },
  vaccination: { history: 'Vaccinations', log: 'Vaccination' },
  milestone: { history: 'Milestones', log: 'Milestone' },
};

/**
 * Saves a growth, vaccination or milestone log: a moment at `at`, new or an edit of `existing`.
 * A new log returns how to undo it; an edit returns null (edits have no undo, like the entry sheet).
 */
export async function saveRecord<T extends RecordType>(
  db: SQLiteDatabase,
  args: { child: Child; type: T; details: RecordDetails[T]; at: EpochMs; note: string; existing?: RecordEntry | null },
): Promise<(() => Promise<void>) | null> {
  const { memberId } = await ensureHousehold(db);
  const { existing } = args;
  if (existing) {
    const edited = { ...existing, startedAt: args.at, endedAt: args.at, details: args.details, note: args.note.trim() || null };
    await saveEntry(db, edited as Entry, memberId);
    return null;
  }
  const entry = {
    ...entryBase({ child: args.child, memberId, startedAt: args.at, endedAt: args.at, note: args.note }),
    type: args.type,
    details: args.details,
  } as Entry;
  await saveEntry(db, entry, memberId);
  return () => deleteEntry(db, entry.id, memberId);
}

// --- Growth ---------------------------------------------------------------------------------

// shortcut: entered in kg and cm only; values are stored metric, so item 12 (units) only changes the form.
export const GROWTH_FIELDS = [
  { key: 'weightG', label: 'Weight', unit: 'kg', scale: 1000, min: 0.3, max: 40 },
  { key: 'lengthMm', label: 'Length', unit: 'cm', scale: 10, min: 20, max: 130 },
  { key: 'headMm', label: 'Head circumference', unit: 'cm', scale: 10, min: 15, max: 60 },
] as const;
export type GrowthKey = (typeof GROWTH_FIELDS)[number]['key'];
export type GrowthInputs = Record<GrowthKey, string>;

/** Accepts "3.45" and "3,45" (comma decimals); blank is null; anything else is NaN. */
export function parseNumber(text: string): number | null {
  const t = text.trim().replace(',', '.');
  if (!t) return null;
  return /^\d+(\.\d+)?$/.test(t) ? Number(t) : NaN;
}

/** The typed measurements as stored values, or what to fix. At least one is required. */
export function growthFromInputs(inputs: GrowthInputs): { values: Record<GrowthKey, number | null> } | { error: string } {
  const values: Record<GrowthKey, number | null> = { weightG: null, lengthMm: null, headMm: null };
  for (const f of GROWTH_FIELDS) {
    const n = parseNumber(inputs[f.key]);
    if (n === null) continue;
    if (Number.isNaN(n) || n < f.min || n > f.max) return { error: `${f.label} should be between ${f.min} and ${f.max} ${f.unit}.` };
    values[f.key] = Math.round(n * f.scale);
  }
  if (Object.values(values).every((v) => v === null)) return { error: 'Enter at least one measurement.' };
  return { values };
}

/** A stored value back as form text: 3450 g is "3.45". */
export const growthInput = (stored: number | null, scale: number) => (stored === null ? '' : String(stored / scale));

/** "3.45 kg · 52 cm · head 35 cm" */
export function growthLabel(d: RecordDetails['growth']): string {
  return [
    d.weightG !== null ? `${(d.weightG / 1000).toFixed(2)} kg` : null,
    d.lengthMm !== null ? `${d.lengthMm / 10} cm` : null,
    d.headMm !== null ? `head ${d.headMm / 10} cm` : null,
  ]
    .filter(Boolean)
    .join(' · ');
}

// --- Vaccination ----------------------------------------------------------------------------

/** Earlier names, newest first, that contain what is typed; the app ships no vaccine list (D10). */
export function vaccineSuggestions(previous: string[], typed: string, limit = 5): string[] {
  const t = typed.trim().toLowerCase();
  const seen = new Set<string>();
  const out: string[] = [];
  for (const name of previous) {
    const k = name.toLowerCase();
    if (seen.has(k) || k === t || (t && !k.includes(t))) continue;
    seen.add(k);
    out.push(name);
    if (out.length === limit) break;
  }
  return out;
}

/** Dose is optional; blank is null, otherwise a whole number from 1 to 10. */
export function parseDose(text: string): number | null | 'invalid' {
  const n = parseNumber(text);
  if (n === null) return null;
  return Number.isInteger(n) && n >= 1 && n <= 10 ? n : 'invalid';
}
