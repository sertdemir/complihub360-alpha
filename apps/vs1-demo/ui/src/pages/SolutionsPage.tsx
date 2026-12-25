import { useEffect, useRef, useState } from 'react';
import { useNavigate, useLocation, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowRight, BarChart3, Brain, Globe, Users } from 'lucide-react';
import { Button } from '../components/ui/Button';
import { Container } from '../components/ui/Container';
import { Section } from '../components/ui/Section';
import { SiteFooter } from '../components/home';
import { HowOrchestrationWorks } from '../components/compliance-areas';
import { SectionEyebrow, Reveal } from '../components/providers/SectionHeading';
import { SolutionsHero, type HeroRole } from '../components/solutions/SolutionsHero';
import { RolesStage } from '../components/solutions/RolesStage';

// ─── /solutions · "Für wen" ──────────────────────────────────────────────────
// Redesigned 2026-08-28 (canvas "Für wen · Redesign": W1 A, W2 A, W3 A on the
// full-bleed Gradient, W4 B, W5 A). What the page was: three sections built
// three different ways, four black panels, three separate stat rows, a sticky
// anchor bar under a header it did not fit, a dark closing band — and its OWN
// mini footer instead of the site's.
//
// What it is now: one hero that names the three roles, ONE stage that carries
// all three (RolesStage since 2026-12-25; before that the obligations
// explorer's rail and dossier), the
// four-step path on the Gradient, the numbers as one quiet gold-hairline row,
// and the site's own light close plus the real SiteFooter.
//
// Copy: common.json → solutions.* (en/de/es/tr). Nothing is authored here; the
// role dossiers read the pains, cards and benefits the page already had.

const PATH_STEPS = [
  { icon: Globe, key: 'node1' },
  { icon: Brain, key: 'node2' },
  { icon: BarChart3, key: 'node3' },
  { icon: Users, key: 'node4' },
];

// The four figures that hold whatever the role: the SLA the watchdog enforces
// and the share the privacy gate masks.
const PAGE_STATS = [
  { value: '4–5', labelKey: 'solutions.founders.stat1Label' },
  { value: '24h', labelKey: 'solutions.founders.stat2Label' },
  { value: '48h', labelKey: 'solutions.founders.stat3Label' },
  { value: '100 %', labelKey: 'solutions.counsel.stat1Label' },
];

export function SolutionsPage() {
  const { t } = useTranslation('common');
  const navigate = useNavigate();
  const location = useLocation();
  const { locale } = useParams();
  const startAssessment = () => navigate(`/${locale ?? 'en'}/wizard`);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [location.pathname]);

  // The hero's link: open that role in the instrument and bring it into view.
  const rolesRef = useRef<HTMLDivElement>(null);
  const [pickedRole, setPickedRole] = useState<HeroRole | null>(null);
  const pickRole = (role: HeroRole) => {
    setPickedRole(role);
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    rolesRef.current?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
  };

  return (
    <main className="bg-surface">
      {/* ── 1 · Hero: one role at a time as an animated figure (canvas E,
          2026-12-22). The floating role card is gone — the hero names the
          roles itself, and its link opens the role in the instrument below. */}
      <SolutionsHero onPickRole={pickRole} />

      {/* ── 2 · The three roles on one stage (canvas "Rollen C", 2026-12-25):
          role list, the hero's figures, and what each role is relieved of —
          one low band, no card. */}
      <div ref={rolesRef} className="scroll-mt-20">
        <Section className="pb-14 pt-12 desktop-s:pb-16 desktop-s:pt-14" spacing="none">
          <RolesStage pickId={pickedRole} onStart={startAssessment} />
        </Section>
      </div>

      {/* ── 3 · The path, on the full-bleed Gradient (W3 · Variante A) ────── */}
      {/* Pure brand icons, no tile and no frame — the site's icon convention
          since the hub's step cards. */}
      <section className="bg-gradient-stage py-16 desktop-s:py-20">
        <Container size="xl">
          <Reveal className="max-w-[660px]">
            <SectionEyebrow tone="brand">{t('solutions.path.eyebrow')}</SectionEyebrow>
            <h2 className="mt-2.5 font-title text-[1.75rem] leading-tight tracking-tight text-fg lg:text-[2rem]">
              {t('solutions.path.title')}
            </h2>
            <p className="mt-3 text-body leading-relaxed text-fg-secondary">{t('solutions.path.lead')}</p>
          </Reveal>
          <div className="mt-9 grid grid-cols-1 gap-4 tablet:grid-cols-2 desktop-s:grid-cols-4">
            {PATH_STEPS.map((step, i) => {
              const Icon = step.icon;
              return (
                <Reveal
                  key={step.key}
                  delay={0.1 + i * 0.1}
                  className="flex flex-col rounded-xl bg-surface p-5 shadow-[0_34px_80px_-30px_rgba(2,22,17,0.35)] dark:bg-surface-secondary desktop-s:p-6"
                >
                  <div className="mb-3.5 flex items-center gap-3">
                    <Icon size={38} strokeWidth={1.6} className="shrink-0 text-fg-brand" aria-hidden />
                    <span className="text-body-3xs font-bold uppercase tracking-[0.1em] tabular-nums text-fg-brand">
                      {t('compliance.howItWorks.stepLabel', 'Step {{num}}', { num: i + 1 })}
                    </span>
                  </div>
                  <span className="font-copy text-[1.1875rem] font-bold leading-snug text-fg">
                    {t(`solutions.founders.${step.key}Label`)}
                  </span>
                  <p className="mt-2 text-body-xs leading-relaxed text-fg-secondary">
                    {t(`solutions.founders.${step.key}Desc`)}
                  </p>
                </Reveal>
              );
            })}
          </div>
        </Container>
      </section>

      {/* ── 4 · The numbers, as one quiet row (W4 · Variante B) ───────────── */}
      <Section className="py-16 desktop-s:py-20" spacing="none">
        <Reveal className="mx-auto max-w-[900px] text-center">
          <SectionEyebrow tone="brand">{t('solutions.stats.eyebrow')}</SectionEyebrow>
          <h2 className="mt-2.5 font-title text-[1.75rem] leading-tight tracking-tight text-fg lg:text-[2rem]">
            {t('solutions.stats.title')}
          </h2>
          <div className="mt-9 grid grid-cols-2 gap-y-8 border-y border-stroke-subtle py-9 tablet:grid-cols-4 tablet:divide-x tablet:divide-stroke-subtle">
            {PAGE_STATS.map((s) => (
              <div key={s.labelKey} className="min-w-0 px-5 text-left">
                <p className="font-ui text-[2.25rem] font-bold leading-none tabular-nums text-fg">
                  {s.value}
                </p>
                <p className="mt-2.5 text-body-xs leading-snug text-fg-tertiary">{t(s.labelKey)}</p>
              </div>
            ))}
          </div>
          <p className="mt-5 text-body-xs text-fg-tertiary">{t('solutions.stats.note')}</p>
        </Reveal>
      </Section>

      {/* ── 5 · The close · the site's light orchestration block ──────────── */}
      <Section className="py-10 desktop-s:py-12" spacing="none">
        <HowOrchestrationWorks
          cta={
            <div className="flex flex-col gap-6 desktop-s:flex-row desktop-s:items-center desktop-s:justify-between desktop-s:gap-10">
              <div className="max-w-[560px]">
                <h3 className="font-copy text-[1.375rem] font-semibold leading-snug text-fg">
                  {t('solutions.cta.title')}
                </h3>
                <p className="mt-2 text-body-sm leading-relaxed text-fg-secondary">
                  {t('solutions.cta.body')}
                </p>
              </div>
              <Button size="lg" variant="primary" className="shrink-0" onClick={startAssessment}>
                {t('solutions.cta.btnAssessment')}
                <ArrowRight size={17} className="ml-1.5" />
              </Button>
            </div>
          }
        />
      </Section>

      <SiteFooter />
    </main>
  );
}
