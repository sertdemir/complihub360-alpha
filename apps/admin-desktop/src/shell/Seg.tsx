import { cn } from '@ui/lib/utils';

/** Segmentschalter der Titelleiste. */
export function Seg<K extends string>({ label, value, options, onChange }: {
  label: string; value: K; options: Array<{ key: K; label: string; disabled?: boolean; title?: string }>; onChange: (k: K) => void;
}) {
  return (
    <div role="group" aria-label={label} className="holo-seg">
      {options.map((o) => (
        <button key={o.key} type="button" aria-pressed={o.key === value} disabled={o.disabled} title={o.title} onClick={() => onChange(o.key)} className={cn(o.key === value && 'on')} data-key={o.key}>{o.label}</button>
      ))}
    </div>
  );
}
