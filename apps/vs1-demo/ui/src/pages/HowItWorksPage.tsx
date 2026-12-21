import { useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Lock, Wallet } from 'lucide-react';
import { Container } from '../components/ui/Container';
import { Button } from '../components/ui/Button';
import { SiteFooter } from '../components/home';
import { StagesShowcase } from '../components/home/StagesShowcase';
import { HowItWorksHero } from '../components/home/HowItWorksHero';
import { SectionEyebrow, Reveal, Stagger, StaggerItem } from '../components/providers/SectionHeading';

// ─── /how-it-works · Brand & Marketing Map V1 §6 ─────────────────────────────
// The five-stage frame the report asks for — Understand, Assess, Decide, Match,
// Act — plus the two blocks agreed alongside it: what it costs (free for the
// user, the model explained, no amounts named) and what happens to the data
// (anonymous until registration; deliberately NO hosting-location promise —
// the hoster may change, user decision 2026-08-26).
//
// Two report positions are load-bearing here and are stated in the open rather
// than implied: §15 "if you already have everything covered, we say so", and
// "ranking is never for sale". Both live in the Decide and Match stages.
//
// Copy: common.json → howItWorks.* (en/de/es/tr).

// Closing band (canvas "So funktioniert es · Abschluss-Band", 2026-08-26):
// the two info blocks as white cards on the Gradient — pure 44px brand icons,
// no chip box — replacing both the grey info section and the bare CTA section.
function InfoCard({ base, icon }: { base: 'cost' | 'privacy'; icon: React.ReactNode }) {
  const { t } = useTranslation('common');
  return (
    <StaggerItem className="rounded-xl border border-stroke-subtle bg-surface p-7 shadow-[0_18px_44px_-30px_rgba(2,22,17,0.25)] dark:bg-surface-secondary">
      <span className="flex items-center gap-3.5">
        {icon}
        <span className="text-body-3xs font-bold uppercase tracking-[0.1em] text-fg-brand">
          {t(`howItWorks.${base}.kicker`)}
        </span>
      </span>
      <p className="mt-3.5 font-copy text-[1.375rem] font-bold leading-snug text-fg">
        {t(`howItWorks.${base}.title`)}
      </p>
      <p className="mt-2.5 text-body-xs leading-relaxed text-fg-secondary">
        {t(`howItWorks.${base}.body`)}
      </p>
    </StaggerItem>
  );
}

export function HowItWorksPage() {
  const { t } = useTranslation('common');
  const navigate = useNavigate();
  const { locale } = useParams();


  // Handover 1.0 §6: two equal entries, "Ask a Question" and "Assess My
  // Needs" (same variant, same size) — as on the homepage route. The hero
  // (HowItWorksHero) keeps its primary button and names the second way as a
  // quiet link.
  const startAssessment = () => navigate(`/${locale ?? 'en'}/wizard`);
  const askQuestion = () => navigate(`/${locale ?? 'en'}/search`);

  return (
    <main className="bg-surface">
      {/* Hero "Bühne" (canvas BuehneFinal → Figma 4617:2313, 2026-12-07): one
          example question on its way through the five stages, on a plane
          tilted back. Replaces the split hero with the stage-list card. */}
      <HowItWorksHero />

      {/* The five stages as the zigzag showcase route (canvas Variante A) —
          replaces the plain numbered list. */}
      <section className="py-20 lg:py-24">
        <Container size="2xl" bleed className="px-4 md:px-6 lg:px-10">
          <StagesShowcase />
        </Container>
      </section>

      {/* Closing band — replaces the grey info section AND the bare CTA
          section: header, the two info cards (cascade), hairline, then the
          page CTA row. On white since 2026-08-28 (user ask): the Gradient
          already carries this page's hero and the stages showcase directly
          above, and a third tinted band in a row read as one long wash. */}
      <section className="bg-surface px-4 py-16 md:px-6 lg:px-10 lg:py-20">
        <div className="mx-auto max-w-container-xl">
          <Reveal className="max-w-[720px]">
            <SectionEyebrow tone="brand">{t('howItWorks.closing.eyebrow')}</SectionEyebrow>
            <h2 className="mt-2.5 font-title text-[1.75rem] leading-tight tracking-tight text-fg lg:text-[2rem]">
              {t('howItWorks.closing.title')}
            </h2>
          </Reveal>
          <Stagger stagger={0.16} className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-2">
            <InfoCard base="cost" icon={<Wallet size={44} strokeWidth={1.6} className="shrink-0 text-fg-brand" aria-hidden />} />
            <InfoCard base="privacy" icon={<Lock size={44} strokeWidth={1.6} className="shrink-0 text-fg-brand" aria-hidden />} />
          </Stagger>
          <Reveal
            delay={0.2}
            className="mt-10 flex flex-col gap-6 border-t border-stroke-subtle pt-8 md:flex-row md:items-center md:justify-between md:gap-10"
          >
            <div>
              <h3 className="font-copy text-[1.375rem] font-semibold leading-snug text-fg">
                {t('howItWorks.cta.title')}
              </h3>
              <p className="mt-2 text-body-sm leading-relaxed text-fg-secondary">{t('howItWorks.cta.lead')}</p>
            </div>
            <div className="flex shrink-0 flex-col gap-3 sm:flex-row">
              <Button size="lg" variant="outline" onClick={askQuestion}>
                {t('howItWorks.ctaAsk')}
              </Button>
              <Button size="lg" variant="outline" onClick={startAssessment}>
                {t('howItWorks.ctaAssess')}
              </Button>
            </div>
          </Reveal>
        </div>
      </section>

      <SiteFooter />
    </main>
  );
}
