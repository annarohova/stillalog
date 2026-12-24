import type { MedScheduleItem } from '../types/schema';

export interface FassMedicationReference {
  brand_name: string;
  substance: string;
  form: string;
  common_strengths: string[];
  default_category: 'routine' | 'prn';
  default_slot: 'morning' | 'midday' | 'evening' | 'night' | 'prn';
  aliases: string[];
  notes_sv: string;
  notes_en: string;
}

/**
 * Curated FASS.se-aligned medication reference dictionary for grounding
 * multilingual voice/text notes (Ukrainian / Swedish / English) into exact
 * Verksam substans · Beredningsform · Styrka naming.
 * Personal journaling aid only — not prescribing or dosing guidance.
 */
export const FASS_REFERENCE: FassMedicationReference[] = [
  {
    brand_name: 'Elvanse',
    substance: 'lisdexamfetamine',
    form: 'kapsel',
    common_strengths: ['20 mg', '30 mg', '40 mg', '50 mg', '60 mg', '70 mg'],
    default_category: 'routine',
    default_slot: 'morning',
    aliases: [
      'elvanse',
      'elvanse adult',
      'елвансе',
      'ельвансе',
      'елванс',
      'lisdexamfetamin',
      'lisdexamfetamine',
      'vyvanse',
      'stimulant',
      'стимулятор',
    ],
    notes_sv: 'Fasta morgonläkemedel (FASS: hård kapsel). Blodtryck & puls följs ofta vid dosjustering.',
    notes_en: 'Routine morning medication (FASS: hard capsule). BP & pulse often tracked during titration.',
  },
  {
    brand_name: 'Quetiapine',
    substance: 'kvetiapin',
    form: 'tablett',
    common_strengths: ['25 mg', '50 mg', '100 mg'],
    default_category: 'routine',
    default_slot: 'evening',
    aliases: [
      'quetiapine',
      'kvetiapin',
      'seroquel',
      'кветіапін',
      'кветиапин',
      'квет',
      'kvällstablett',
      'вечірня',
    ],
    notes_sv: 'Fasta kvällsläkemedel (FASS: filmdragerad tablett).',
    notes_en: 'Routine evening medication (FASS: film-coated tablet).',
  },
  {
    brand_name: 'Alvedon',
    substance: 'paracetamol',
    form: 'tablett',
    common_strengths: ['500 mg', '1000 mg'],
    default_category: 'prn',
    default_slot: 'prn',
    aliases: [
      'alvedon',
      'paracetamol',
      'альведон',
      'парацетамол',
      'panodil',
      'tylenol',
    ],
    notes_sv: 'Vid behov (FASS: tablett).',
    notes_en: 'As needed / PRN (FASS: tablet).',
  },
  {
    brand_name: 'Atarax',
    substance: 'hydroxizin',
    form: 'tablett',
    common_strengths: ['10 mg', '25 mg'],
    default_category: 'prn',
    default_slot: 'prn',
    aliases: [
      'atarax',
      'hydroxizin',
      'hydroxyzine',
      'атаракс',
      'гідроксизин',
    ],
    notes_sv: 'Vid behov (FASS: filmdragerad tablett).',
    notes_en: 'As needed / PRN (FASS: film-coated tablet).',
  },
  {
    brand_name: 'Vitamin D',
    substance: 'kolekalciferol',
    form: 'kapsel',
    common_strengths: ['2000 IE', '4000 IE'],
    default_category: 'routine',
    default_slot: 'morning',
    aliases: [
      'vitamin d',
      'd-vitamin',
      'вітамін д',
      'вітаміну д',
      'вітамін d',
      'вітаміну d',
      'vit d',
    ],
    notes_sv: 'Kosttillskott / morgonrutin.',
    notes_en: 'Supplement / morning routine.',
  },
  {
    brand_name: 'Melatonin',
    substance: 'melatonin',
    form: 'tablett',
    common_strengths: ['2 mg', '3 mg', '5 mg'],
    default_category: 'prn',
    default_slot: 'night',
    aliases: ['melatonin', 'мелатонін', 'мелатонин', 'circadin'],
    notes_sv: 'Vid behov / sömnstöd.',
    notes_en: 'As needed / sleep support.',
  },
  {
    brand_name: 'Concerta',
    substance: 'metylfenidat',
    form: 'depottablett',
    common_strengths: ['18 mg', '27 mg', '36 mg', '54 mg'],
    default_category: 'routine',
    default_slot: 'morning',
    aliases: ['concerta', 'концерта', 'metylfenidat', 'methylphenidate', 'ritalin'],
    notes_sv: 'Fasta morgonläkemedel (FASS: depottablett).',
    notes_en: 'Routine morning medication (FASS: prolonged-release tablet).',
  },
  {
    brand_name: 'Naltrexon',
    substance: 'naltrexon',
    form: 'tablett',
    common_strengths: ['50 mg'],
    default_category: 'routine',
    default_slot: 'morning',
    aliases: ['naltrexon', 'naltrexone', 'налтрексон'],
    notes_sv: 'Fasta läkemedel (FASS: filmdragerad tablett).',
    notes_en: 'Routine medication (FASS: film-coated tablet).',
  },
];

export const DEFAULT_MED_SCHEDULE: MedScheduleItem[] = [
  {
    id: 'med-elvanse',
    brand_name: 'Elvanse',
    substance: 'lisdexamfetamine',
    form: 'kapsel',
    strength: '50 mg',
    category: 'routine',
    slot: 'morning',
    aliases: ['elvanse', 'елвансе', 'ельвансе', 'lisdexamfetamin', 'stimulant'],
    effective_from: '2026-12-01',
    dose_history: [
      { effective_from: '2026-10-15', dose: '30 mg', note: 'Initial dose' },
      { effective_from: '2026-12-01', dose: '50 mg', note: 'Titration step' },
    ],
    active: true,
  },
  {
    id: 'med-quetiapine',
    brand_name: 'Quetiapine',
    substance: 'kvetiapin',
    form: 'tablett',
    strength: '25 mg',
    category: 'routine',
    slot: 'evening',
    aliases: ['quetiapine', 'kvetiapin', 'кветіапін', 'квет', 'evening pill'],
    effective_from: '2026-10-15',
    dose_history: [{ effective_from: '2026-10-15', dose: '25 mg', note: 'Evening routine' }],
    active: true,
  },
  {
    id: 'med-vitd',
    brand_name: 'Vitamin D',
    substance: 'kolekalciferol',
    form: 'kapsel',
    strength: '2000 IE',
    category: 'routine',
    slot: 'morning',
    aliases: ['vitamin d', 'd-vitamin', 'вітамін д', 'вітаміну d', 'вітамін d'],
    effective_from: '2026-10-15',
    dose_history: [{ effective_from: '2026-10-15', dose: '2000 IE' }],
    active: false, // inactive by default in demo so 2 main meds mirror Infographic 1 cleanly; user can activate anytime
  },
  {
    id: 'med-alvedon',
    brand_name: 'Alvedon',
    substance: 'paracetamol',
    form: 'tablett',
    strength: '500 mg',
    category: 'prn',
    slot: 'prn',
    aliases: ['alvedon', 'paracetamol', 'альведон', 'парацетамол'],
    effective_from: '2026-10-15',
    dose_history: [{ effective_from: '2026-10-15', dose: '500 mg' }],
    active: true,
  },
  {
    id: 'med-atarax',
    brand_name: 'Atarax',
    substance: 'hydroxizin',
    form: 'tablett',
    strength: '10 mg',
    category: 'prn',
    slot: 'prn',
    aliases: ['atarax', 'hydroxizin', 'атаракс'],
    effective_from: '2026-10-15',
    dose_history: [{ effective_from: '2026-10-15', dose: '10 mg' }],
    active: true,
  },
];

export function matchFassMedication(
  query: string,
  schedule: MedScheduleItem[],
): MedScheduleItem | null {
  const normalized = query.toLowerCase().trim();
  if (!normalized) return null;

  for (const med of schedule) {
    if (
      med.brand_name.toLowerCase() === normalized ||
      med.substance.toLowerCase() === normalized ||
      med.aliases.some((alias) => normalized.includes(alias.toLowerCase()))
    ) {
      return med;
    }
  }
  return null;
}
