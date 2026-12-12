-- Vorbereitung fuer das Matching je Leistung: neue Leistungscodes und
-- Anbieterfelder (Beta-Feedback der Mitgruenderin, 11./12.12.2026).
--
-- NICHTS hiervon aendert Verhalten:
--   * Die neuen Codes sind `active = false`. Die Auswahl im Anbieter-Dossier
--     zeigt nur aktive Codes, kein Anbieter kann sie waehlen, und keine
--     Antwort im Wizard ist ihnen zugeordnet. Aktiviert wird ein Code erst,
--     wenn die Mitgruenderin Code und Zuordnung freigegeben hat
--     (UPDATE ... SET active = true in einer eigenen Migration).
--   * Die neuen Felder sind leer. Das Matching liest sie nicht; ein
--     angefragtes Detail bleibt "nicht pruefbar", bis ein Anbieter es
--     hinterlegt hat UND es freigegeben ist.
--
-- Die Bezeichnungen sind ein Vorschlag, keine fachliche Aussage. Grundlage:
-- docs/wizard/zuordnung-karte-fuer-karte-2026-12-12.md.

-- ─── 1. Vorbereitete Leistungscodes (inaktiv) ────────────────────────────────

INSERT INTO public.service_categories (code, parent_code, label_en, active, sort_order) VALUES
  -- Tax: alle bisherigen Codes sind Umsatzsteuer-Leistungen.
  ('tax-vat.registration-changes',   'tax-vat', 'VAT registration changes',        false, 20),
  ('tax-vat.advisory',               'tax-vat', 'VAT review and advice',           false, 21),
  ('tax-vat.notices-audits',         'tax-vat', 'VAT notices and audits',          false, 22),
  ('tax-vat.sales-tax',              'tax-vat', 'Sales tax',                       false, 23),
  ('tax-vat.business-income-tax',    'tax-vat', 'Business income tax',             false, 24),
  ('tax-vat.payroll-tax',            'tax-vat', 'Payroll taxes',                   false, 25),

  -- EPR: Aendern und Abmelden sind nicht dasselbe wie neu registrieren.
  ('product-packaging.requirements-check',   'product-packaging', 'Packaging requirements check',     false, 20),
  ('product-packaging.registration-changes', 'product-packaging', 'Packaging registration changes',   false, 21),
  ('product-packaging.deregistration',       'product-packaging', 'Packaging deregistration',         false, 22),
  ('product-packaging.notices',              'product-packaging', 'Packaging notices and issues',     false, 23),

  ('data-privacy.internal-policies',     'data-privacy', 'Internal privacy policies',          false, 20),
  ('data-privacy.ongoing-support',       'data-privacy', 'Ongoing privacy support',            false, 21),
  ('data-privacy.complaints-authority',  'data-privacy', 'Privacy complaints and authority notices', false, 22),

  ('marketing-seo.reviews-testimonials', 'marketing-seo', 'Customer reviews and testimonials', false, 20),
  ('marketing-seo.search-ai-visibility', 'marketing-seo', 'Search and AI visibility',          false, 21),
  ('marketing-seo.notices',              'marketing-seo', 'Marketing notices and issues',      false, 22),

  ('corporate-structure.company-changes', 'corporate-structure', 'Company detail changes',     false, 20),
  ('corporate-structure.administration',  'corporate-structure', 'Company administration',     false, 21),

  ('product-compliance.advisory',       'product-compliance', 'Product compliance review and advice', false, 20),
  ('product-compliance.registrations',  'product-compliance', 'Product registrations',                false, 21),
  ('product-compliance.incidents',      'product-compliance', 'Product incidents and notices',        false, 22),

  -- Logistik: eigene Codes; 'logistics-customs.3pl' bleibt Oberbegriff und
  -- bestaetigt keinen davon.
  ('logistics-customs.fulfillment',       'logistics-customs', 'Order fulfillment',          false, 20),
  ('logistics-customs.returns',           'logistics-customs', 'Returns handling',           false, 21),
  ('logistics-customs.parcel',            'logistics-customs', 'Parcel shipping',            false, 22),
  ('logistics-customs.freight',           'logistics-customs', 'Freight',                    false, 23),
  ('logistics-customs.marketplace-prep',  'logistics-customs', 'Marketplace preparation',    false, 24),
  ('logistics-customs.duties',            'logistics-customs', 'Duties and import tax',      false, 25),
  ('logistics-customs.customs-value',     'logistics-customs', 'Customs value',              false, 26),
  ('logistics-customs.origin',            'logistics-customs', 'Origin and trade agreements', false, 27),
  ('logistics-customs.duty-relief',       'logistics-customs', 'Duty relief and refunds',    false, 28),
  ('logistics-customs.shipment-issues',   'logistics-customs', 'Shipment and customs issues', false, 29),
  ('logistics-customs.local-importer',    'logistics-customs', 'Local importer or exporter support', false, 30),

  -- Legal: je Thema ein Code. Die HANDLUNG steht nicht im Code, sondern im
  -- Feld provider_services.actions — das Thema allein bestaetigt sie nicht.
  ('legal-advisory.intellectual-property', 'legal-advisory', 'Trademarks and intellectual property',  false, 1),
  ('legal-advisory.contracts',             'legal-advisory', 'Contracts and agreements',              false, 2),
  ('legal-advisory.employment',            'legal-advisory', 'Employment and workplace',              false, 3),
  ('legal-advisory.disputes',              'legal-advisory', 'Business disputes and claims',          false, 4),
  ('legal-advisory.transactions',          'legal-advisory', 'Company transactions and ownership',    false, 5),
  ('legal-advisory.commercial-property',   'legal-advisory', 'Commercial property and leases',        false, 6),
  ('legal-advisory.regulatory',            'legal-advisory', 'Regulatory advice and authority notices', false, 7),
  ('legal-advisory.notarization',          'legal-advisory', 'Notarization of signatures and documents', false, 8),
  ('legal-advisory.certified-copies',      'legal-advisory', 'Certified copies',                      false, 9),
  ('legal-advisory.notarial-deeds',        'legal-advisory', 'Notarial deeds and transactions',       false, 10),
  ('legal-advisory.apostille',             'legal-advisory', 'Apostille and legalization support',    false, 11),

  ('environment.advisory',             'environment', 'Chemical compliance review and advice', false, 20),
  ('environment.safety-data-sheets',   'environment', 'Safety data sheets',                    false, 21),
  ('environment.hazard-labels',        'environment', 'Hazard labels',                         false, 22),
  ('environment.local-representative', 'environment', 'Local representative',                  false, 23),
  ('environment.ongoing-reporting',    'environment', 'Ongoing reporting and updates',         false, 24),
  ('environment.notices',              'environment', 'Authority notices and issues',          false, 25)
ON CONFLICT (code) DO NOTHING;

-- ─── 2. Anbieterfelder je Leistung ──────────────────────────────────────────
--
-- Jedes Feld traegt die Schluessel, die der Wizard als Antwort speichert
-- (Karte in Klammern). Leer heisst "nicht hinterlegt", nicht "alles".

ALTER TABLE public.provider_services
  ADD COLUMN IF NOT EXISTS actions         text[] NOT NULL DEFAULT '{}',  -- Handlung (J03, D08, M02, R08, H08)
  ADD COLUMN IF NOT EXISTS people_groups   text[] NOT NULL DEFAULT '{}',  -- Personengruppe (D02)
  ADD COLUMN IF NOT EXISTS document_types  text[] NOT NULL DEFAULT '{}',  -- Dokumentart (D07, J06)
  ADD COLUMN IF NOT EXISTS product_groups  text[] NOT NULL DEFAULT '{}',  -- Produktgruppe (R02, H01)
  ADD COLUMN IF NOT EXISTS subtopics       text[] NOT NULL DEFAULT '{}',  -- Teilgebiet (J04, J07, J10, J11, J12)
  ADD COLUMN IF NOT EXISTS delivery_modes  text[] NOT NULL DEFAULT '{}',  -- Durchfuehrung (J15)
  ADD COLUMN IF NOT EXISTS transport_modes text[] NOT NULL DEFAULT '{}';  -- Verkehrstraeger (G05)

COMMENT ON COLUMN public.provider_services.actions IS
  'Welche Handlungen der Anbieter zu dieser Leistung uebernimmt (Schluessel der Wizard-Antworten). Leer = nicht hinterlegt; das Matching wertet ein angefragtes Detail dann als nicht pruefbar.';

-- Die Sprache steht schon am Anbieter (providers.languages), nicht je Leistung.

INSERT INTO public.provider_field_visibility (field_path, visibility_class, note) VALUES
  ('provider_services.actions',         'internal', 'Matching-Eingabe, vorbereitet 2026-12-12'),
  ('provider_services.people_groups',   'internal', 'Matching-Eingabe, vorbereitet 2026-12-12'),
  ('provider_services.document_types',  'internal', 'Matching-Eingabe, vorbereitet 2026-12-12'),
  ('provider_services.product_groups',  'internal', 'Matching-Eingabe, vorbereitet 2026-12-12'),
  ('provider_services.subtopics',       'internal', 'Matching-Eingabe, vorbereitet 2026-12-12'),
  ('provider_services.delivery_modes',  'internal', 'Matching-Eingabe, vorbereitet 2026-12-12'),
  ('provider_services.transport_modes', 'internal', 'Matching-Eingabe, vorbereitet 2026-12-12')
ON CONFLICT (field_path) DO NOTHING;

-- ─── 3. Strecken fuer Paket und Fracht ──────────────────────────────────────
--
-- Eine Laenderfreigabe ist keine Streckenabdeckung. Eine Strecke gilt erst
-- als bestaetigt, wenn Herkunft UND Ziel hier stehen und freigegeben sind —
-- dieselbe Statuslogik wie provider_service_coverage.

CREATE TABLE IF NOT EXISTS public.provider_service_routes (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  service_id          uuid NOT NULL REFERENCES public.provider_services(id) ON DELETE CASCADE,
  origin_country      text NOT NULL,
  destination_country text NOT NULL,

  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'approved', 'rejected', 'limited', 'suspended', 'expired')),
  limitations    text,
  approved_at    timestamptz,
  approved_by    uuid,
  expires_at     timestamptz,

  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS provider_service_routes_unique_idx
  ON public.provider_service_routes(service_id, origin_country, destination_country);
CREATE INDEX IF NOT EXISTS provider_service_routes_lookup_idx
  ON public.provider_service_routes(origin_country, destination_country, status);

COMMENT ON TABLE public.provider_service_routes IS
  'Freigegebene Strecken (Herkunft → Ziel) je Leistung, fuer Paket und Fracht. Vorbereitet 2026-12-12; das Matching liest die Tabelle noch nicht. Ohne Zeile gilt eine Strecke als nicht geprueft.';

-- deny-all gegenueber anon und authenticated, wie die uebrigen Anbieter-
-- Tabellen: gelesen und geschrieben wird nur ueber die API mit Service-Rolle.
ALTER TABLE public.provider_service_routes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.provider_service_routes FROM anon, authenticated;
