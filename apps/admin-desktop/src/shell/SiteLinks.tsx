import { ArrowUpRight } from 'lucide-react';
import { cn } from '@ui/lib/utils';
import { ENVS, ENV_KEYS, SITES } from '../env';
import { openInBrowser } from '../native';
import { useAppStrings } from '../strings';

/** Drei Knöpfe: Website von Staging, Beta oder Live im Browser öffnen. Wechselt die Umgebung der App nicht. */
export function SiteLinks({ label = true, className }: { label?: boolean; className?: string }) {
  const { a } = useAppStrings();
  return (
    <div role="group" aria-label={a('inBrowser')} className={className}>
      {label && <p className="holo-label pb-1">{a('inBrowser')}</p>}
      <div className="flex gap-1">
        {ENV_KEYS.map((k) => (
          <button key={k} type="button" data-site={k} className={cn('holo-site', label && 'flex-1')} title={SITES[k]} aria-label={a('siteTo', { v: ENVS[k].label })} onClick={() => openInBrowser(SITES[k])}>
            {ENVS[k].label}<ArrowUpRight size={11} aria-hidden="true" />
          </button>
        ))}
      </div>
    </div>
  );
}
