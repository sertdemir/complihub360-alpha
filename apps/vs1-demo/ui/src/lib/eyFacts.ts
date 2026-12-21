import { publicRest } from './supabase';
import { EY_SOURCE, eyCountryCode, type EyFact } from './sourceAnswer';

// ─── EY-Angaben lesen, unabhaengig von der Anmeldung (Fachpruefung 20.12.2026)
//
// Die Tabelle `jurisdiction_facts` ist oeffentlich lesbar (RLS: SELECT true).
// Bis 521346fa lief die Abfrage ueber den angemeldeten Supabase-Client. Laut
// Protokoll lieferte Beta die Spanien-Zeilen, die Antwort zeigte sie trotzdem
// nicht: Eine Abfrage, die am Sitzungs-Token haengt (Token-Erneuerung, mehrere
// Tabs), kann scheitern, bevor sie gesendet wird — und wurde bis dahin als
// "keine passende Zeile" angezeigt. Jetzt: ohne Sitzung, ein zweiter Versuch,
// und ein Fehler heisst "Tabelle nicht erreichbar", nie "keine Zeile".
//
// Gesendet werden nur Quelle, Landescode und Faktenschluessel — nie der Freitext.

export class EyFactsUnavailable extends Error {}

async function once(country: string, keys: string[], signal?: AbortSignal): Promise<EyFact[]> {
  if (!publicRest) throw new EyFactsUnavailable('not configured');
  const cc = eyCountryCode(country);
  const params = new URLSearchParams({
    select: 'fact_key,value_text,source_page',
    source: `eq.${EY_SOURCE}`,
    country_code: `eq.${cc}`,
    jurisdiction_code: `eq.${cc}`,
    fact_key: `in.(${keys.join(',')})`,
  });
  const res = await fetch(`${publicRest.base}/jurisdiction_facts?${params}`, {
    headers: { apikey: publicRest.key, Accept: 'application/json' },
    signal,
  });
  if (!res.ok) throw new EyFactsUnavailable(`HTTP ${res.status}`);
  const data = await res.json();
  if (!Array.isArray(data)) throw new EyFactsUnavailable('unexpected body');
  return data as EyFact[];
}

export async function fetchEyFacts(country: string, keys: string[], signal?: AbortSignal): Promise<EyFact[]> {
  try {
    return await once(country, keys, signal);
  } catch (e) {
    if (signal?.aborted) throw e;
    return once(country, keys, signal);
  }
}
