import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../components/ui/Button';
import { Checkbox } from '../../components/ui/Checkbox';
import { fetchServiceCatalog, saveService, type DetailField, type DetailSpec, type Service } from '../../api/application';
import { qAnswerText } from '../../components/home/wizardDomainCards';

// ─── Angaben je Leistung (Beta-Feedback 12.12.2026) ─────────────────────────
//
// Eine bestaetigte Leistung im Land sagt nicht, fuer welche Personengruppe,
// welches Dokument oder welche Taetigkeit der Anbieter sie uebernimmt. Hier
// hinterlegt er das — mit denselben Worten, die der Wizard den Nutzer fragt
// (home:wizard.cards.q_<Karte>_<Antwort>).
//
// Was die Seite NICHT behauptet: dass eine Angabe schon gilt. Bei einer
// freigegebenen Leistung haelt der Server sie bis zur Pruefung zurueck
// (changeControl.ts); die Rueckmeldung nach dem Speichern sagt, was davon
// der Fall war.

let specsOnce: Promise<Record<string, DetailSpec[]>> | null = null;
/** Die Spezifikation aendert sich nur mit einem Deploy — einmal laden reicht.
 *  Ein Fehlschlag wird nicht gemerkt, damit "Erneut laden" wirklich laedt. */
const loadSpecs = () => {
  specsOnce ??= fetchServiceCatalog().then((c) => c.detail_fields ?? {}).catch((e) => { specsOnce = null; throw e; });
  return specsOnce;
};
/** Nur fuer Tests: den gemerkten Katalog verwerfen. */
export const resetServiceDetailSpecs = () => { specsOnce = null; };

const areaOf = (code: string) => code.split('.')[0];
/** Felder fuer genau diese Leistung (Fachpruefung 22.12.2026): ein Feld mit
 *  `codes` gilt nur dort und geht einem allgemeinen gleichen Namens vor. */
export const specsForService = (specs: DetailSpec[], code: string): DetailSpec[] =>
  specs.filter((sp) => sp.codes ? sp.codes.includes(code) : !specs.some((o) => o !== sp && o.field === sp.field && o.codes?.includes(code)));
const listOf = (s: Service, f: DetailField): string[] => (Array.isArray(s[f]) ? (s[f] as string[]) : []);

export function ServiceDetails({ service: s, onChanged }: { service: Service; onChanged: () => Promise<void> | void }) {
  const { t } = useTranslation(['providerws', 'home']);
  const [specs, setSpecs] = useState<DetailSpec[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<Partial<Record<DetailField, string[]>>>({});
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  const load = () => {
    setLoadFailed(false);
    loadSpecs().then((all) => setSpecs(specsForService(all[areaOf(s.service_code)] ?? [], s.service_code))).catch(() => setLoadFailed(true));
  };
  useEffect(load, [s.service_code]); // eslint-disable-line react-hooks/exhaustive-deps

  if (loadFailed) {
    return (
      <p role="alert" className="text-[12px] text-fg-error" data-testid="service-details-load-failed">
        {t('application.details.loadFailed')}{' '}
        <button type="button" onClick={load} className="font-medium underline underline-offset-2 hover:no-underline">{t('application.details.retry')}</button>
      </p>
    );
  }
  // Ein Bereich ohne solche Angaben zeigt keinen leeren Kasten.
  if (!specs || specs.length === 0) return null;

  // Laender (`@US`) mit ihrem Namen, alles andere mit den Worten des Wizards.
  const label = (spec: DetailSpec, option: string) => qAnswerText(t, spec.card, option, 'home:');
  const legend = (spec: DetailSpec) => t(`application.details.fieldFor.${spec.card}`, { defaultValue: t(`application.details.field.${spec.field}`) });
  // Paare (Fachpruefung, 15.12.2026): Vertragsart und Handlung werden einzeln
  // als Paar hinterlegt. Die Vertragsart kommt aus dem Feld mit derselben
  // Karte; nur fuer gewaehlte Vertragsarten gibt es Paare.
  const typeFieldOf = (pairSpec: DetailSpec) => specs.find((sp) => !sp.pair && sp.card === pairSpec.card)?.field;
  const typesOf = (pairSpec: DetailSpec) => [...new Set(pairSpec.options.map((o) => o.split(':')[0]))];
  const actionsOf = (pairSpec: DetailSpec, type: string) => pairSpec.options.filter((o) => o.startsWith(`${type}:`));
  const typeLabel = (pairSpec: DetailSpec, type: string) => t(`home:wizard.cards.q_${pairSpec.card}_${type}.title`);
  const actionLabel = (pairSpec: DetailSpec, option: string) => t(`home:wizard.cards.q_${pairSpec.pair!.card}_${option.split(':')[1]}.title`);
  /** Paare zaehlen nur fuer Vertragsarten, die auch gewaehlt sind. */
  const pairsFor = (pairSpec: DetailSpec, chosen: string[], types: string[]) => pairSpec.options.filter((o) => chosen.includes(o) && types.includes(o.split(':')[0]));
  const start = () => { setDraft(Object.fromEntries(specs.map((sp) => [sp.field, listOf(s, sp.field)]))); setNotice(null); setFailed(false); setEditing(true); };
  const toggle = (f: DetailField, option: string) => setDraft((d) => {
    const cur = d[f] ?? [];
    return { ...d, [f]: cur.includes(option) ? cur.filter((o) => o !== option) : [...cur, option] };
  });
  const save = async () => {
    if (busy) return;
    // Nur was sich geaendert hat — in der Reihenfolge der Spezifikation, damit
    // dieselbe Auswahl in anderer Klickfolge keine Aenderung ist.
    const patch: Partial<Record<DetailField, string[]>> = {};
    for (const sp of specs) {
      const typeField = sp.pair ? typeFieldOf(sp) : undefined;
      const next = sp.pair && typeField
        ? pairsFor(sp, draft[sp.field] ?? [], draft[typeField] ?? [])
        : sp.options.filter((o) => (draft[sp.field] ?? []).includes(o));
      if (JSON.stringify(next) !== JSON.stringify(sp.options.filter((o) => listOf(s, sp.field).includes(o)))) patch[sp.field] = next;
    }
    if (!Object.keys(patch).length) { setEditing(false); return; }
    setBusy(true); setFailed(false);
    try {
      const r = await saveService(s.id, patch);
      setEditing(false);
      setNotice(r.held?.length ? t('application.change.sent') : t('application.change.saved'));
      await onChanged();
    } catch { setFailed(true); }
    finally { setBusy(false); }
  };

  return (
    <div className="rounded-md border border-stroke-subtle px-3 py-3" data-testid="service-details">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-semibold text-fg">{t('application.details.title')}</p>
          <p className="mt-0.5 text-[12px] text-fg-tertiary">{t('application.details.sub')}</p>
        </div>
        {!editing && s.status !== 'retired' && <Button size="sm" variant="secondary" onClick={start}>{t('application.details.edit')}</Button>}
      </div>
      {editing ? (
        <div className="mt-3 space-y-4">
          {specs.map((sp) => sp.pair ? (
            <div key={sp.field} data-testid="service-details-pairs">
              <p className="text-[12px] font-medium text-fg-secondary">{t(`application.details.field.${sp.field}`)}</p>
              <p className="mt-0.5 text-[12px] text-fg-tertiary">{t('application.details.pairsSub')}</p>
              {(() => {
                const typeField = typeFieldOf(sp);
                const types = typesOf(sp).filter((ty) => !typeField || (draft[typeField] ?? []).includes(ty));
                if (!types.length) return <p className="mt-2 text-[12px] text-fg-tertiary">{t('application.details.pairsHint')}</p>;
                return types.map((ty) => (
                  <fieldset key={ty} className="mt-3">
                    <legend className="text-[12px] text-fg-secondary">{typeLabel(sp, ty)}</legend>
                    <div className="mt-2 grid grid-cols-1 gap-x-6 gap-y-2 md:grid-cols-2">
                      {actionsOf(sp, ty).map((o) => (
                        <Checkbox key={o} size="sm" label={actionLabel(sp, o)} checked={(draft[sp.field] ?? []).includes(o)} onChange={() => toggle(sp.field, o)} />
                      ))}
                    </div>
                  </fieldset>
                ));
              })()}
            </div>
          ) : (
            <fieldset key={sp.field}>
              <legend className="text-[12px] font-medium text-fg-secondary">{legend(sp)}</legend>
              <div className="mt-2 grid grid-cols-1 gap-x-6 gap-y-2 md:grid-cols-2">
                {sp.options.map((o) => (
                  <Checkbox key={o} size="sm" label={label(sp, o)} checked={(draft[sp.field] ?? []).includes(o)} onChange={() => toggle(sp.field, o)} />
                ))}
              </div>
            </fieldset>
          ))}
          {failed && <p role="alert" className="text-[12px] text-fg-error">{t('application.details.failed')}</p>}
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={save} disabled={busy}>{t('application.details.save')}</Button>
            <Button size="sm" variant="secondary" onClick={() => setEditing(false)} disabled={busy}>{t('application.change.cancel')}</Button>
          </div>
        </div>
      ) : (
        <dl className="mt-3 grid grid-cols-1 gap-x-6 gap-y-2 text-[12px] md:grid-cols-2">
          {specs.map((sp) => {
            const chosen = sp.options.filter((o) => listOf(s, sp.field).includes(o));
            if (sp.pair) {
              const byType = typesOf(sp).map((ty) => ({ ty, acts: chosen.filter((o) => o.startsWith(`${ty}:`)) })).filter((g) => g.acts.length);
              return (
                <div key={sp.field} className="md:col-span-2">
                  <dt className="text-fg-tertiary">{t(`application.details.field.${sp.field}`)}</dt>
                  <dd className="text-fg-secondary">
                    {byType.length ? byType.map((g) => <span key={g.ty} className="block">{typeLabel(sp, g.ty)}: {g.acts.map((o) => actionLabel(sp, o)).join(', ')}</span>) : t('application.details.none')}
                  </dd>
                </div>
              );
            }
            return (
              <div key={sp.field}>
                <dt className="text-fg-tertiary">{legend(sp)}</dt>
                <dd className="text-fg-secondary">{chosen.length ? chosen.map((o) => label(sp, o)).join(', ') : t('application.details.none')}</dd>
              </div>
            );
          })}
        </dl>
      )}
      {notice && <p className="mt-2 text-[12px] text-fg-secondary">{notice}</p>}
    </div>
  );
}
