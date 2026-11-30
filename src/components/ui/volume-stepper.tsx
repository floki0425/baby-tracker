import { Stepper } from '@/components/ui/stepper';
import { useFormat } from '@/features/settings/preferences';
import { mlToOz, ozToMl } from '@/lib/units';

const halfOz = (ml: number, round: (n: number) => number) => round(mlToOz(ml) * 2) / 2;

/** An amount stepper that keeps millilitres but steps in the parent's unit: ml as given, or 0.5 oz. */
export function VolumeStepper({ label, ml, step, min, max, onChange }: { label: string; ml: number; step: number; min: number; max: number; onChange: (ml: number) => void }) {
  const { units } = useFormat();
  if (units.volume === 'ml') return <Stepper label={label} value={ml} unit="ml" step={step} min={min} max={max} onChange={onChange} />;
  return (
    <Stepper
      label={label}
      value={halfOz(ml, Math.round)}
      unit="oz"
      step={0.5}
      min={halfOz(min, Math.ceil)}
      max={halfOz(max, Math.floor)}
      onChange={(oz) => onChange(ozToMl(oz))}
    />
  );
}
