import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { motion, useReducedMotion } from 'framer-motion';
import { RiskBadge } from '../ui/RiskBadge';
import { EASE_OUT } from '../home/HeroMotion';
import { useAreaRisk } from './AreaRiskCard';
import { SEVERITY_FALLBACK, severityKey } from './severity';
import type { AreaProfile } from '../../lib/areaProfiles';
import type { CountryCode } from './types';

// ─── /compliance/:area · Hero "Messskala" (Abnahme 2026-12-24) ───────────────
// Canvas "Marketing-Heroes" → artboard BereichC → Figma 0tJtkBs5hsgswwBi9m1slJ,
// page "Entwurf · Bereichsseite + Marktseite · Hero", screen 4683:215.
//
// From desktop-m up the risk profile stands straight on the Gradient as a
// measuring drawing instead of a card: the area weight counts up, then a gold
// line draws along each of the three scales to its value. Once, no loop. A
// change of market in the switcher glides lines and number to the new values.
// Every figure comes from useAreaRisk(), the same hook the card reads, so the
// two can never disagree. Below desktop-m the card (AreaRiskCard) stays.
// prefers-reduced-motion: the finished drawing at once.

const DRAW_MS = 900;
const FIRST_MS = 450;
const ROW_GAP_MS = 260;

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

// Tweens towards `target`; the delay only applies to the very first run, so a
// later change of market answers at once.
export function useTween(target: number, reduced: boolean, firstDelay = 0, ms = DRAW_MS): number {
  const [value, setValue] = useState(reduced ? target : 0);
  const current = useRef(reduced ? target : 0);
  const first = useRef(true);
  useEffect(() => {
    if (reduced) {
      current.current = target;
      setValue(target);
      return;
    }
    const from = current.current;
    const t0 = performance.now() + (first.current ? firstDelay : 0);
    first.current = false;
    let raf = 0;
    const tick = (now: number) => {
      const p = clamp01((now - t0) / ms);
      const v = from + (target - from) * (1 - Math.pow(1 - p, 3));
      current.current = v;
      setValue(v);
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, reduced, firstDelay, ms]);
  return value;
}

interface Props {
  profile: AreaProfile;
  selectedCountry: CountryCode;
}

export function AreaScale({ profile, selectedCountry }: Props) {
  const { t, i18n } = useTranslation('common');
  const reduced = useReducedMotion() ?? false;
  const { weight, severity, market, markets, marketLabel } = useAreaRisk(profile, selectedCountry);

  const score = new Intl.NumberFormat(i18n.language, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const whole = new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 1 });

  const big = useTween(weight, reduced, FIRST_MS);
  const line0 = useTween(weight, reduced, FIRST_MS);
  const line1 = useTween(market.enforcement, reduced, FIRST_MS + ROW_GAP_MS);
  const line2 = useTween(market.density, reduced, FIRST_MS + ROW_GAP_MS * 2);

  const rows = [
    { key: 'weight', label: t('compliance.area.risk.weight', 'Risk weight'), target: weight, drawn: line0, text: score.format(weight) },
    { key: 'enforcement', label: t('compliance.area.risk.enforcement', 'Enforcement intensity'), target: market.enforcement, drawn: line1, text: whole.format(market.enforcement) },
    { key: 'density', label: t('compliance.area.risk.strictness', 'Regulatory density'), target: market.density, drawn: line2, text: whole.format(market.density) },
  ];

  const rise = (delay: number) => ({
    initial: reduced ? (false as const) : { opacity: 0, y: 10 },
    animate: { opacity: 1, y: 0 },
    transition: { delay: reduced ? 0 : delay, duration: reduced ? 0 : 0.5, ease: EASE_OUT },
  });

  return (
    <div className="hidden text-fg desktop-m:block">
      <motion.p {...rise(0.2)} className="text-body-3xs font-bold uppercase tracking-[0.14em] text-fg-tertiary">
        {t('compliance.area.risk.title', 'Risk profile')} · {marketLabel}
      </motion.p>

      <div className="mt-4 flex items-end gap-4">
        <motion.span
          {...rise(0.3)}
          className="font-ui text-[5.5rem] font-semibold leading-[0.82] tracking-tight tabular-nums"
        >
          {score.format(big)}
        </motion.span>
        <motion.span {...rise(FIRST_MS / 1000 + 0.9)} className="pb-1">
          <RiskBadge level={severity} size="sm" className="rounded-full">
            {t('compliance.riskBadge', {
              defaultValue: '{{level}} Risk',
              level: t(severityKey(severity), SEVERITY_FALLBACK[severity]),
            })}
          </RiskBadge>
          <span className="mt-1.5 block text-body-3xs text-fg-tertiary">
            {t('compliance.area.risk.outOfTen', 'out of 10 · area weight')}
          </span>
        </motion.span>
      </div>

      <div className="mt-9 flex flex-col gap-6">
        {rows.map((r, i) => (
          <motion.div key={r.key} {...rise(0.35 + i * 0.12)}>
            <div className="flex items-baseline justify-between text-body-2xs font-bold">
              <span>{r.label}</span>
              <span className="tabular-nums">{r.text} / 10</span>
            </div>
            <div aria-hidden className={`relative h-3 ${i === 0 ? 'mt-6' : 'mt-3'}`}>
              {i === 0 &&
                markets.map((m) => (
                  <span
                    key={m.code}
                    title={`${t(`markets.countries.${m.code}`, { defaultValue: m.code })} · ${score.format(m.weight)}/10`}
                    className={`absolute -top-3 h-[5px] w-[5px] -translate-x-1/2 rounded-full ${
                      m.code === selectedCountry ? 'bg-fg' : 'bg-fg/35'
                    }`}
                    style={{ left: `${m.weight * 10}%` }}
                  />
                ))}
              <span className="absolute inset-x-0 top-1/2 h-px bg-fg/25" />
              {Array.from({ length: 11 }, (_, n) => (
                <span key={n} className="absolute top-[2px] h-2 w-px bg-fg/40" style={{ left: `${n * 10}%` }} />
              ))}
              <span
                className="absolute left-0 top-1/2 h-[3px] -translate-y-1/2 rounded-full bg-brand-accent"
                style={{ width: `${r.drawn * 10}%` }}
              />
              <span
                className="absolute top-1/2 h-[11px] w-[11px] -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-brand-accent bg-surface"
                style={{ left: `${r.drawn * 10}%` }}
              />
            </div>
            {i === 0 && (
              <p className="mt-3 flex items-center gap-2 text-body-3xs text-fg-tertiary">
                <span aria-hidden className="h-[5px] w-[5px] rounded-full bg-fg/35" />
                {t('compliance.area.risk.marketsCompared', {
                  defaultValue: '{{count}} markets compared',
                  count: markets.length,
                })}
              </p>
            )}
          </motion.div>
        ))}
      </div>

      <ul className="sr-only">
        {markets.map((m) => (
          <li key={m.code}>
            {t(`markets.countries.${m.code}`, { defaultValue: m.code })}: {score.format(m.weight)} / 10
          </li>
        ))}
      </ul>
    </div>
  );
}
