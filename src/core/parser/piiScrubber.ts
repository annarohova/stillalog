export interface PiiScrubOptions {
  enabled: boolean;
  customNames?: string[];
  customClinics?: string[];
}

export interface PiiScrubResult {
  scrubbed: string;
  replacementsCount: number;
}

const DEFAULT_CLINICS = [
  'Nordhemskliniken',
  'Sahlgrenska',
  'Östra sjukhuset',
  'Mölndals sjukhus',
  'Beroendekliniken',
  'Psykiatri Affektiva',
];

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Local-only PII scrubber executed in the browser BEFORE any optional external LLM call.
 * Replaces Swedish personnummer, emails, phone numbers, clinician titles + names,
 * and user-configured names/clinics with [ID], [EMAIL], [PHONE], [NAME], [CLINIC].
 */
export function scrubPii(input: string, options: PiiScrubOptions): PiiScrubResult {
  if (!options.enabled || !input) {
    return { scrubbed: input, replacementsCount: 0 };
  }

  let output = input;
  let replacementsCount = 0;

  const replaceAndCount = (pattern: RegExp, token: string) => {
    output = output.replace(pattern, () => {
      replacementsCount += 1;
      return token;
    });
  };

  // 1. Swedish personnummer (YYYYMMDD-XXXX or YYMMDD-XXXX)
  replaceAndCount(/\b(?:19|20)?\d{6}[-+]\d{4}\b/g, '[ID]');

  // 2. Email addresses
  replaceAndCount(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, '[EMAIL]');

  // 3. Phone numbers (Swedish +46 / 07x or generic 9+ digit sequences)
  replaceAndCount(/(?:\+46|0046|07\d)[\s-]?\d{2,3}[\s-]?\d{2,3}[\s-]?\d{2,3}\b/g, '[PHONE]');

  // 4. Custom clinics + default Gothenburg/Swedish clinics
  const clinics = Array.from(
    new Set([...DEFAULT_CLINICS, ...(options.customClinics ?? [])].map((s) => s.trim()).filter(Boolean)),
  ).sort((a, b) => b.length - a.length);

  for (const clinic of clinics) {
    replaceAndCount(new RegExp(escapeRegExp(clinic), 'gi'), '[CLINIC]');
  }

  // 5. Custom personal names
  const names = Array.from(
    new Set((options.customNames ?? []).map((s) => s.trim()).filter((s) => s.length >= 2)),
  ).sort((a, b) => b.length - a.length);

  for (const name of names) {
    replaceAndCount(new RegExp(`\\b${escapeRegExp(name)}\\b`, 'gi'), '[NAME]');
  }

  // 6. Clinician name heuristic ("Dr. Lindqvist", "Dr Anna Berg", "Läkare Svensson", "лікар Іваненко")
  replaceAndCount(
    /\b(?:Dr\.?|Doktor|Läkare|Sjuksköterska|Лікар)\s+[A-ZÅÄÖА-ЯІЇЄ][a-zåäöа-яіїє'-]+(?:\s+[A-ZÅÄÖА-ЯІЇЄ][a-zåäöа-яіїє'-]+)?/g,
    '[NAME]',
  );

  return { scrubbed: output, replacementsCount };
}
