-- Registrierungsadresse als eigene Leistung (Fachpruefung, 12.12.2026).
--
-- Registrierungsadresse und Registered Agent sind getrennte Leistungen: Wer
-- beides anfragt, braucht beide einzeln bestaetigt; ein Anbieter, der nur den
-- Registered Agent abdeckt, ergibt Teilabdeckung, nie einen vollstaendigen
-- Treffer. Bisher gab es nur 'corporate-structure.registered-agent'.
--
-- Wie die Codes aus 20261212000000 ist auch dieser inaktiv: kein Anbieter
-- kann ihn waehlen, keine Wizard-Antwort ist ihm zugeordnet.

INSERT INTO public.service_categories (code, parent_code, label_en, active, sort_order) VALUES
  ('corporate-structure.registered-address', 'corporate-structure', 'Registered address', false, 22)
ON CONFLICT (code) DO NOTHING;
