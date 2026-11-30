import type { SQLiteDatabase } from 'expo-sqlite';

import { ensureHousehold } from '@/db/repositories/children';
import { deleteEntry, saveEntry } from '@/db/repositories/entries';
import type { Child, Entry, EpochMs } from '@/db/types';
import { entryBase } from '@/features/logging/entry-base';
import { gToLbOz, inToMm, lbOzToG, mmToIn, type Format, type Units } from '@/lib/units';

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

/** Sensible bounds in stored units (g, mm), to catch typos such as 345 kg; enough for 0 to 36 months. */
export const GROWTH_LIMITS = { weightG: [300, 40000], lengthMm: [200, 1300], headMm: [150, 600] } as const;
export type GrowthKey = keyof typeof GROWTH_LIMITS;
const GROWTH_NAMES: Record<GrowthKey, string> = { weightG: 'Weight', lengthMm: 'Length', headMm: 'Head circumference' };

/** The form's text fields; weightOz is used only in pounds and ounces. */
export interface GrowthInputs {
  weight: string;
  weightOz: string;
  length: string;
  head: string;
}

/** Accepts "3.45" and "3,45" (comma decimals); blank is null; anything else is NaN. */
export function parseNumber(text: string): number | null {
  const t = text.trim().replace(',', '.');
  if (!t) return null;
  return /^\d+(\.\d+)?$/.test(t) ? Number(t) : NaN;
}

/** Stored values as form text in the parent's units: 3450 g is "3.45" kg, or "7" lb "10" oz. */
export function growthInputs(d: RecordDetails['growth'] | null, units: Units): GrowthInputs {
  const len = (mm: number | null) => (mm === null ? '' : String(units.length === 'cm' ? mm / 10 : mmToIn(mm)));
  const lbOz = d?.weightG != null ? gToLbOz(d.weightG) : null;
  return {
    weight: d?.weightG == null ? '' : units.weight === 'kg' ? String(d.weightG / 1000) : String(lbOz!.lb),
    weightOz: lbOz && units.weight === 'lb' ? String(lbOz.oz) : '',
    length: len(d?.lengthMm ?? null),
    head: len(d?.headMm ?? null),
  };
}

/** The typed measurements as stored values (g, mm), or what to fix. At least one is required. */
export function growthFromInputs(inputs: GrowthInputs, fmt: Format): { values: Record<GrowthKey, number | null> } | { error: string } {
  const { units } = fmt;
  const len = (n: number) => (units.length === 'cm' ? Math.round(n * 10) : inToMm(n));
  let weightG: number | null;
  if (units.weight === 'kg') {
    const kg = parseNumber(inputs.weight);
    weightG = kg === null ? null : Math.round(kg * 1000);
  } else {
    const [lb, oz] = [parseNumber(inputs.weight), parseNumber(inputs.weightOz)];
    weightG = lb === null && oz === null ? null : Number.isNaN(oz) || (oz ?? 0) >= 16 ? NaN : lbOzToG(lb ?? 0, oz ?? 0);
  }
  const length = parseNumber(inputs.length);
  const head = parseNumber(inputs.head);
  const values: Record<GrowthKey, number | null> = {
    weightG,
    lengthMm: length === null ? null : len(length),
    headMm: head === null ? null : len(head),
  };
  for (const key of Object.keys(values) as GrowthKey[]) {
    const v = values[key];
    const [min, max] = GROWTH_LIMITS[key];
    const show = key === 'weightG' ? fmt.weight : fmt.length;
    if (v !== null && (Number.isNaN(v) || v < min || v > max)) return { error: `${GROWTH_NAMES[key]} should be between ${show(min)} and ${show(max)}.` };
  }
  if (Object.values(values).every((v) => v === null)) return { error: 'Enter at least one measurement.' };
  return { values };
}

/** "3.45 kg · 52.5 cm · head 35 cm", in the parent's units. */
export function growthLabel(d: RecordDetails['growth'], fmt: Format): string {
  return [
    d.weightG !== null ? fmt.weight(d.weightG) : null,
    d.lengthMm !== null ? fmt.length(d.lengthMm) : null,
    d.headMm !== null ? `head ${fmt.length(d.headMm)}` : null,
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
