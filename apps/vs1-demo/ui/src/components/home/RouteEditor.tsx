import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowRight, Plus, X } from 'lucide-react';
import { Select } from '../ui/Select';
import { Button } from '../ui/Button';
import { ISO_COUNTRIES, countryName } from '../../lib/countries';

// Gerichtete Streckenpaare (Vorgabe der Fachpruefung, 12.12.2026): eine
// Strecke ist ein Paar Abgang → Ziel. "DE → UK" und "NL → US" erzeugen weder
// "DE → US" noch "NL → UK"; "UK → DE" ist eine eigene Strecke. Deshalb zwei
// Felder und eine Liste von Paaren statt zweier unabhaengiger Laenderlisten.
export interface Route { from: string; to: string }

export function RouteEditor({ routes, onAdd, onRemove, copy = 'route' }: {
  routes: Route[];
  onAdd: (r: Route) => void;
  onRemove: (r: Route) => void;
  /** Beschriftung: Versandstrecke oder Herkunft → Verwendung von Dokumenten. */
  copy?: 'route' | 'docRoute';
}) {
  const { t, i18n } = useTranslation(['home']);
  const lang = i18n.resolvedLanguage || 'en';
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const options = useMemo(
    // Die Plattform fuehrt das Vereinigte Koenigreich als "UK"; in der ISO-Liste steht es deshalb nicht.
    () => [...new Set<string>([...ISO_COUNTRIES, 'UK'])].map((c) => ({ code: c, name: countryName(c, lang) })).sort((a, b) => a.name.localeCompare(b.name, lang)),
    [lang],
  );
  const exists = routes.some((r) => r.from === from && r.to === to);
  const ready = !!from && !!to && from !== to && !exists;
  const add = () => { if (!ready) return; onAdd({ from, to }); setFrom(''); setTo(''); };
  return (
    <div className="mt-5 flex flex-col gap-4" data-testid="route-editor">
      {routes.length > 0 && (
        <ul className="flex flex-col gap-2" aria-label={t(`home:wizard.${copy}.listLabel`)}>
          {routes.map((r) => (
            <li key={`${r.from}>${r.to}`} data-testid="route-row" className="flex items-center justify-between gap-3 rounded-lg border border-stroke-brand bg-brand-subtle px-4 py-2.5 text-body-sm font-semibold text-fg">
              <span className="inline-flex items-center gap-2">
                {countryName(r.from, lang)} <ArrowRight size={15} aria-label={t(`home:wizard.${copy}.to`)} className="text-fg-brand" /> {countryName(r.to, lang)}
              </span>
              <button type="button" onClick={() => onRemove(r)} aria-label={t(`home:wizard.${copy}.remove`, { from: countryName(r.from, lang), to: countryName(r.to, lang) })} className="rounded p-1 text-fg-secondary transition-colors hover:text-fg focus:outline-none focus-visible:ring-2 focus-visible:ring-stroke-focus">
                <X size={16} />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
        <label className="flex flex-col gap-1.5 text-body-xs font-semibold text-fg-secondary">
          {t(`home:wizard.${copy}.from`)}
          <Select value={from} onChange={(e) => setFrom(e.target.value)} data-testid="route-from">
            <option value="">{t(`home:wizard.${copy}.choose`)}</option>
            {options.map((o) => <option key={o.code} value={o.code}>{o.name}</option>)}
          </Select>
        </label>
        <label className="flex flex-col gap-1.5 text-body-xs font-semibold text-fg-secondary">
          {t(`home:wizard.${copy}.to`)}
          <Select value={to} onChange={(e) => setTo(e.target.value)} data-testid="route-to">
            <option value="">{t(`home:wizard.${copy}.choose`)}</option>
            {options.map((o) => <option key={o.code} value={o.code}>{o.name}</option>)}
          </Select>
        </label>
        <Button type="button" variant="outline" onClick={add} disabled={!ready} data-testid="route-add">
          <Plus size={16} /> {t(`home:wizard.${copy}.add`)}
        </Button>
      </div>
      {!!from && from === to && <p className="text-body-xs text-fg-secondary">{t(`home:wizard.${copy}.same`)}</p>}
      {exists && <p className="text-body-xs text-fg-secondary">{t(`home:wizard.${copy}.exists`)}</p>}
    </div>
  );
}
