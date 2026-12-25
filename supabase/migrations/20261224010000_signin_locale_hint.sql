-- Sprache des Anmeldelinks (Fachpruefung 64007f4b, 24.12.2026).
-- Die Vorlagen von Supabase Auth richten sich nach user_metadata.locale. Ein
-- abgemeldet angeforderter Link uebernimmt die Sprache der Anforderung nicht
-- (signInWithOtp schreibt `data` nur bei der Registrierung). Die API setzt die
-- gewaehlte Sprache deshalb unmittelbar vor dem Versand.
--
-- Schreibt ausschliesslich den Schluessel `locale` und nur einen der vier
-- Produktwerte. Gibt nichts zurueck, verraet also nicht, ob ein Konto
-- existiert. Nur fuer service_role aufrufbar.

CREATE OR REPLACE FUNCTION public.set_signin_locale(p_email text, p_locale text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF p_locale NOT IN ('en', 'de', 'es', 'tr') OR p_email IS NULL OR length(p_email) > 320 THEN
    RETURN;
  END IF;
  UPDATE auth.users
     SET raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb) || jsonb_build_object('locale', p_locale)
   WHERE lower(email) = lower(p_email)
     AND coalesce(raw_user_meta_data ->> 'locale', '') IS DISTINCT FROM p_locale;
END;
$$;

REVOKE ALL ON FUNCTION public.set_signin_locale(text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.set_signin_locale(text, text) TO service_role;
