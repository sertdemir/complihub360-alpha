import { useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowRight, Search } from 'lucide-react';
import { Button } from '../ui/Button';
import { useInViewOnce } from '../../lib/useInViewOnce';
import type { DomainSlug } from '../../lib/domains';

interface Props {
  slug: DomainSlug;
  /** The area's translated title, for the band's question. */
  title: string;
}

// ─── The ask band (canvas "Frage C · Der Schweif führt ins Feld", 2026-12-25) ─
// The page's only input. The drawn speech bubble is gone (user ask
// 2026-12-25: the section was too tall and needed motion of its own): the
// invitation runs the full width, and the brand's Schweif does the pointing —
// it comes in from the top right, lands on the field's right end and runs
// along its bottom edge, where it stays as the field's gold underline.
//
// The field is still the REAL search field: it navigates to /search with the
// question as ?q=, the one parameter that page actually reads. It is
// single-line while it holds only the placeholder and grows DOWNWARDS as a
// question is typed; the magnifier is anchored to the top so it stays put.
//
// Under the field sit example questions as chips; a click writes the question
// into the field, it does not send it. The examples are the area's vetted
// placeholder question (and, once the professional review has signed more off,
// whatever `compliance.<slug>.askExamples` lists) — nothing invented here.
// Reduced motion: no flight, the underline simply is there.

const EASE = [0.65, 0, 0.35, 1] as const;

/** "Z. B.: Frage?" / "E.g.: Question?" → the bare question. */
export function stripExamplePrefix(text: string): string {
  const m = text.match(/^[^:?]{1,8}:\s*(.+)$/);
  return m ? m[1] : text;
}

export function AreaAskBand({ slug, title }: Props) {
  const { t } = useTranslation('common');
  const { locale } = useParams();
  const navigate = useNavigate();
  const reduced = useReducedMotion();
  const [ref, inView] = useInViewOnce<HTMLDivElement>('-100px');
  const [value, setValue] = useState('');
  const taRef = useRef<HTMLTextAreaElement>(null);
  const localePrefix = locale ? `/${locale}` : '';
  const run = inView || reduced;

  const submit = () => {
    const q = value.trim();
    navigate(`${localePrefix}/search${q ? `?q=${encodeURIComponent(q)}` : ''}`);
  };

  // rows={1} plus scrollHeight: the textarea is one line with the placeholder
  // and follows the typed question downwards, never sideways.
  const autosize = () => {
    const el = taRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  };

  const example = t(`compliance.${slug}.askPlaceholder`, { defaultValue: '' });
  const more = t(`compliance.${slug}.askExamples`, { returnObjects: true, defaultValue: [] }) as unknown;
  const examples = [
    ...(example ? [stripExamplePrefix(example)] : []),
    ...(Array.isArray(more) ? more.filter((q): q is string => typeof q === 'string') : []),
  ];

  const pick = (q: string) => {
    setValue(q);
    // After React has written the value: grow the field to fit and hand the
    // caret to the reader, so Enter sends what they just chose.
    requestAnimationFrame(() => {
      autosize();
      taRef.current?.focus();
    });
  };

  return (
    <div ref={ref} className="overflow-x-clip border-y border-stroke-subtle py-10 desktop-s:py-12">
      <div className="min-w-0">
        <span className="text-body-3xs font-bold uppercase tracking-[0.14em] text-fg-accent-strong">
          {t('compliance.area.askEyebrow', 'Your question')}
        </span>
        <h2 className="mt-3 font-copy text-[1.625rem] font-semibold leading-tight text-fg">
          {t('compliance.area.askTitle', {
            defaultValue: 'A specific question about {{area}}?',
            area: title,
          })}
        </h2>
        <p className="mt-3.5 max-w-[680px] text-body-sm leading-relaxed text-fg-secondary">
          {t('compliance.area.askLead', {
            defaultValue:
              'Ask it in your own words and get an answer with its sources named. The assessment below is the longer way round — it maps the whole area to your business instead of answering one question.',
          })}
        </p>

        <form
          className="mt-6 flex flex-col gap-3.5 sm:flex-row sm:items-start"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <div className="relative min-w-0 flex-1">
            {/* The flight: only on wide screens, where there is air above the
                field's right end for it to come through. */}
            {!reduced && (
              <motion.svg
                aria-hidden
                viewBox="0 0 150 16"
                className="pointer-events-none absolute bottom-0 right-0 hidden h-4 w-[150px] origin-right desktop-s:block"
                initial={{ opacity: 0, x: 150, y: -118, rotate: 142 }}
                animate={
                  run
                    ? { opacity: [0, 1, 1, 0], x: [150, 0, 0, 0], y: [-118, 6, 6, 6], rotate: [142, 142, 180, 180] }
                    : {}
                }
                transition={{ duration: 1.15, delay: 0.35, times: [0, 0.72, 0.86, 1], ease: EASE }}
              >
                <defs>
                  <linearGradient id="ask-schweif" x1="0" x2="1">
                    <stop offset="0" stopColor="rgb(var(--color-bg-accent))" stopOpacity="0" />
                    <stop offset="1" stopColor="rgb(var(--color-bg-accent))" />
                  </linearGradient>
                </defs>
                <path d="M0 8 L142 2 A6 6 0 0 1 142 14 Z" fill="url(#ask-schweif)" />
                <circle cx="142" cy="8" r="6" fill="#F3DC8A" />
              </motion.svg>
            )}
          <label className="relative flex min-w-0 items-start gap-3.5 overflow-hidden rounded-xl border border-stroke bg-surface px-5 py-3.5 shadow-[0_12px_30px_-24px_rgba(2,22,17,0.25)] transition-colors focus-within:border-stroke-strong dark:bg-surface-secondary">
            <Search size={19} strokeWidth={2} aria-hidden className="mt-0.5 shrink-0 text-fg-tertiary" />
            <textarea
              ref={taRef}
              rows={1}
              value={value}
              onChange={(e) => setValue(e.target.value)}
              onInput={autosize}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  submit();
                }
              }}
              aria-label={t('compliance.area.askQuestion', 'Ask a question')}
              placeholder={t('compliance.area.askPlaceholder', 'Ask your question in your own words')}
              // nowrap while only the placeholder shows — the field is never
              // two lines until a question is actually typed; with content it
              // wraps and the autosize lets it grow downwards.
              className="max-h-40 w-full resize-none overflow-hidden whitespace-nowrap bg-transparent text-body-md leading-normal text-fg outline-none placeholder:text-fg-tertiary [&:not(:placeholder-shown)]:whitespace-normal"
            />
            <motion.span
              aria-hidden
              data-testid="ask-underline"
              className="absolute inset-x-0 bottom-0 h-[3px] origin-right bg-brand-accent"
              initial={reduced ? false : { scaleX: 0 }}
              animate={run ? { scaleX: 1 } : {}}
              transition={{ duration: 0.9, delay: 1.3, ease: EASE }}
            />
          </label>
          </div>
          <Button type="submit" size="lg" className="shrink-0">
            {t('compliance.area.askQuestion', 'Ask a question')}
            <ArrowRight size={17} strokeWidth={2.2} aria-hidden className="ml-1.5" />
          </Button>
        </form>

        {examples.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center gap-2.5">
            <span className="text-body-xs text-fg-tertiary">
              {t('compliance.area.askExample', 'For example:')}
            </span>
            {examples.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => pick(q)}
                className="rounded-full border border-stroke bg-surface px-3.5 py-2 text-left text-body-xs text-fg transition-colors hover:border-brand-accent focus-visible:border-brand-accent focus-visible:outline-none dark:bg-surface-secondary"
              >
                {q}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
