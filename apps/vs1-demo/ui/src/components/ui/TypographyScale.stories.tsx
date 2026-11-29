import type { Meta, StoryObj } from '@storybook/react-vite';

// Foundations/Typography — Compass type system, drei Rollen (Entscheidung 29.11.2026).
// Young Serif = Titel ab 32 px (font-title, nur Regular) · Inclusive Sans =
// Zwischentitel und Lesetext (font-copy) · Inter = UI (font-ui).

const meta = {
  title: 'Foundations/Typography',
  parameters: { layout: 'fullscreen' },
  tags: ['autodocs'],
} satisfies Meta;
export default meta;
type Story = StoryObj;

type Role = 'title' | 'copy' | 'ui';
const ROLE: Record<Role, string> = { title: 'font-title', copy: 'font-copy', ui: 'font-ui' };

function Row({ style, spec, children, role }: { style: string; spec: string; children: React.ReactNode; role: Role }) {
  return (
    <div className="flex flex-col gap-1 border-b border-stroke-subtle py-4 md:flex-row md:items-baseline md:gap-6">
      <div className="w-44 shrink-0">
        <p className="font-mono text-xs text-fg">{style}</p>
        <p className="font-mono text-[10px] text-fg-tertiary">{spec}</p>
      </div>
      <div className={`min-w-0 text-fg ${ROLE[role]}`}>{children}</div>
    </div>
  );
}

export const Scale: Story = {
  render: () => (
    <div className="bg-surface p-8">
      <p className="mb-2 font-ui text-sm font-semibold text-fg">Display · Young Serif (≥32 px, nur Regular)</p>
      <Row style="display/2xl" spec="72 / 105 / Regular" role="title"><span className="text-[72px] leading-[1.05] tracking-[-0.02em]">Aa</span></Row>
      <Row style="display/lg" spec="48 / 110 / Regular" role="title"><span className="text-[48px] leading-[1.1] tracking-[-0.01em]">Wissen Sie, was zu tun ist.</span></Row>
      <Row style="display/sm" spec="36 / 120 / Regular" role="title"><span className="text-[36px] leading-[1.2]">İşletmeniz için neyin geçerli olduğunu anlayın.</span></Row>

      <p className="mb-2 mt-8 font-ui text-sm font-semibold text-fg">Heading · Young Serif (h1) · Inclusive Sans (h2–h6)</p>
      <Row style="h1" spec="32 / 130 / Regular" role="title"><span className="text-[32px] tracking-[-0.005em]">Ihre Risk Map</span></Row>
      <Row style="h2" spec="24 / 130 / SemiBold" role="copy"><span className="text-[24px] font-semibold">Verpackungen in Österreich lizenzieren</span></Row>
      <Row style="h3" spec="20 / 130 / SemiBold" role="copy"><span className="text-[20px] font-semibold">¿Dónde vende o presta servicios actualmente?</span></Row>
      <Row style="h4" spec="18 / 140 / SemiBold" role="copy"><span className="text-[18px] font-semibold">Ist das Assessment kostenlos?</span></Row>

      <p className="mb-2 mt-8 font-ui text-sm font-semibold text-fg">Body · Inclusive Sans</p>
      <Row style="body/lg" spec="18 / 160" role="copy"><span className="text-[18px] leading-relaxed">CompliHub360 kartiert die Regeln, die für Ihre Geschäftstätigkeit in europäischen Märkten gelten.</span></Row>
      <Row style="body/md ★" spec="16 / 160" role="copy"><span className="text-[16px] leading-relaxed">Avusturya’daki son müşterilere ambalajlı ürün gönderiyorsunuz.</span></Row>
      <Row style="body/sm" spec="14 / 160" role="copy"><span className="text-[14px] leading-relaxed">Cuéntenos dónde y cómo opera. ¿Señal? ¡Añadir! · „Zitat“ · 19 % · 1.280 €</span></Row>

      <p className="mb-2 mt-8 font-ui text-sm font-semibold text-fg">Label & Caption · Inter</p>
      <Row style="label/md ★" spec="14 / 140 / SemiBold" role="ui"><span className="text-[14px] font-semibold">Engagement Request senden</span></Row>
      <Row style="label/xs" spec="11 / +2 / SemiBold UPPER" role="ui"><span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-fg-brand">For verified providers</span></Row>
      <Row style="caption/md" spec="12 / 145" role="ui"><span className="text-[12px] text-fg-tertiary">UStG §18i · last updated 2026-11</span></Row>
    </div>
  ),
};
