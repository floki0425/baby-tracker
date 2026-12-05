import { timeOfDay } from '@/lib/time';

// Values are stored metric as whole numbers (ml, g, mm; decision D2) and converted only for display.

export type VolumeUnit = 'ml' | 'oz';
export type WeightUnit = 'kg' | 'lb';
export type LengthUnit = 'cm' | 'in';

export interface Units {
  volume: VolumeUnit;
  weight: WeightUnit;
  length: LengthUnit;
  hour12: boolean;
}

const ML_PER_OZ = 29.5735;
const G_PER_LB = 453.592;
const MM_PER_IN = 25.4;

export const mlToOz = (ml: number) => ml / ML_PER_OZ;
export const ozToMl = (oz: number) => Math.round(oz * ML_PER_OZ);

/** "90" or "3.0": the number alone, for tight spaces such as a chart label. */
export const volumeNumber = (ml: number, unit: VolumeUnit) => (unit === 'oz' ? mlToOz(ml).toFixed(1) : String(ml));
/** "90 mL" or "3.0 oz" (SI writes the litre with a capital L, as iOS does). */
export const volumeLabel = (ml: number, unit: VolumeUnit) => `${volumeNumber(ml, unit)} ${unit === 'ml' ? 'mL' : unit}`;

/** "3.45 kg" or "7 lb 10 oz" (whole ounces, the way baby scales and doctors read it). */
export function weightLabel(g: number, unit: WeightUnit): string {
  if (unit === 'kg') return `${(g / 1000).toFixed(2)} kg`;
  const totalOz = Math.round((g / G_PER_LB) * 16);
  return `${Math.floor(totalOz / 16)} lb ${totalOz % 16} oz`;
}

/** "52.5 cm" or "20.7 in" */
export const lengthLabel = (mm: number, unit: LengthUnit) =>
  unit === 'cm' ? `${Math.round(mm) / 10} cm` : `${(mm / MM_PER_IN).toFixed(1)} in`;

/** Pounds plus ounces typed in a form, as grams. */
export const lbOzToG = (lb: number, oz: number) => Math.round((lb + oz / 16) * G_PER_LB);
/** Grams as whole pounds and ounces for a form. */
export function gToLbOz(g: number): { lb: number; oz: number } {
  const totalOz = Math.round((g / G_PER_LB) * 16);
  return { lb: Math.floor(totalOz / 16), oz: totalOz % 16 };
}
export const inToMm = (inches: number) => Math.round(inches * MM_PER_IN);
export const mmToIn = (mm: number) => Math.round((mm / MM_PER_IN) * 10) / 10;
export const gToLb = (g: number) => g / G_PER_LB;

/** Display helpers bound to the parent's choices; `useFormat()` gives the current one. */
export interface Format {
  units: Units;
  volume: (ml: number) => string;
  volumeNumber: (ml: number) => string;
  weight: (g: number) => string;
  length: (mm: number) => string;
  time: (ms: number) => string;
}

export const makeFormat = (units: Units): Format => ({
  units,
  volume: (ml) => volumeLabel(ml, units.volume),
  volumeNumber: (ml) => volumeNumber(ml, units.volume),
  weight: (g) => weightLabel(g, units.weight),
  length: (mm) => lengthLabel(mm, units.length),
  time: (ms) => timeOfDay(ms, units.hour12),
});

/** Metric and 24-hour, for tests. */
export const METRIC = makeFormat({ volume: 'ml', weight: 'kg', length: 'cm', hour12: false });
