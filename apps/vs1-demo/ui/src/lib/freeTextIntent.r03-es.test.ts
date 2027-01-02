import { describe, expect, it } from 'vitest';
import { linkedAreas, readFreeText, wizardPrefill } from './freeTextIntent';

// Fachpruefung 23.12.2026 (Nachtest 9da2e8fe), R03.
describe('R03: Zollanmeldung auf Spanisch und Unterlagen pruefen', () => {
  it.each([
    'Necesito documentación de seguridad del producto para electrónica y declaraciones aduaneras de importación para Alemania',
    'Necesito documentación de seguridad para productos electrónicos y declaraciones de aduana para la importación en España',
  ])('erkennt beide Bereiche: %s', (q) => {
    const intent = readFreeText(q);
    expect(linkedAreas(q, intent)).toEqual(['product-compliance', 'logistics-customs']);
    const pre = wizardPrefill(intent).domainAnswers;
    expect(pre.GX_clearance).toEqual(['customs_declarations']);
    expect(pre.GX_declaration_direction).toEqual(['import']);
  });

  it.each([
    'We need to review and update the product safety documents for our electronics',
    'Wir müssen die Sicherheitsunterlagen für unsere Elektronik prüfen und aktualisieren',
    'Necesitamos revisar y actualizar la documentación de seguridad de nuestros productos electrónicos',
    'Elektronik ürünlerimizin güvenlik belgelerini gözden geçirip güncellememiz gerekiyor',
    // Nachtest 64007f4b (24.12.2026): Substantiv „incelenmesi“ wurde nicht erkannt.
    'Ürün güvenliği belgelerinin incelenmesi',
    'Elektronik ürünlerimiz için ürün güvenliği belgelerinin incelenmesi gerekiyor',
  ])('belegt "Unterlagen pruefen/aktualisieren" vor: %s', (q) => {
    expect(wizardPrefill(readFreeText(q)).domainAnswers.R07).toEqual(['review_or_update_documents']);
  });

  it('ohne Pruefwort keine Vorbelegung des Details', () => {
    expect(wizardPrefill(readFreeText('We need product safety documents for our electronics')).domainAnswers.R07).toBeUndefined();
  });
});
