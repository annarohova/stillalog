import type { RedFlagMatch, Vitals } from '../../types/schema';

interface Rule {
  level: '112' | '1177';
  category: string;
  patterns: RegExp[];
}

/**
 * Deterministic multilingual red-flag triage keywords (Swedish, English, Ukrainian).
 * Runs synchronously in the browser without waiting for or trusting any LLM output.
 * Framed strictly as neutral reminders to contact standard Swedish care (112 / 1177).
 */
const RED_FLAG_RULES: Rule[] = [
  {
    level: '112',
    category: 'chest_pain',
    patterns: [
      /\b(?:severe\s+)?chest\s+pain\b/i,
      /\bcrushing\s+chest\b/i,
      /\bheart\s+attack\b/i,
      /\bbröstsmärt(?:a|or)\b/i,
      /\btryck\s+över\s+bröstet\b/i,
      /\bhjärtinfarkt\b/i,
      /біль\s+у\s+грудях/i,
      /болить\s+(?:у\s+)?грудях/i,
      /стискає\s+(?:в\s+)?грудях/i,
      /інфаркт/i,
    ],
  },
  {
    level: '112',
    category: 'consciousness_or_breathing',
    patterns: [
      /\b(?:passed\s+out|lost\s+consciousness|fainted|seizure)\b/i,
      /\b(?:can'?t\s+breathe|cannot\s+breathe|unable\s+to\s+breathe)\b/i,
      /\b(?:svimmade|medvetslös|krampanfall|kan\s+inte\s+andas|svår\s+andnöd)\b/i,
      /втратил[аи]?\s+свідомість/i,
      /знепритомніл[аи]?/i,
      /не\s+можу\s+дихати/i,
      /судом(?:и|ах)/i,
    ],
  },
  {
    level: '112',
    category: 'self_harm_crisis',
    patterns: [
      /\b(?:suicidal|suicide|kill\s+myself|want\s+to\s+die|end\s+my\s+life|hurt\s+myself)\b/i,
      /\b(?:självmord|ta\s+mitt\s+liv|vill\s+dö|skada\s+mig\s+själv)\b/i,
      /не\s+хочу\s+жити/i,
      /хочу\s+померти/i,
      /суїцид/i,
      /покінчити\s+з\s+собою/i,
    ],
  },
  {
    level: '112',
    category: 'overdose',
    patterns: [
      /\b(?:overdose|overdosed)\b/i,
      /\b(?:överdos|överdoserade)\b/i,
      /передозування/i,
    ],
  },
  {
    level: '1177',
    category: 'urgent_symptoms',
    patterns: [
      /\b(?:hallucinations?|severe\s+withdrawal|severe\s+dizziness|persistent\s+palpitations)\b/i,
      /\b(?:hallucinationer|svår\s+abstinens|kraftig\s+yrsel|hjärtklappning\s+som\s+inte\s+går\s+över)\b/i,
      /галюцинаці(?:ї|й)/i,
      /сильна\s+абстиненція/i,
      /сильне\s+запаморочення/i,
    ],
  },
];

export function checkRedFlags(text: string, vitals?: Vitals | null): RedFlagMatch {
  const matchedTerms: string[] = [];
  let highestLevel: 'none' | '1177' | '112' = 'none';
  let primaryCategory: string | null = null;

  const source = text ?? '';
  for (const rule of RED_FLAG_RULES) {
    for (const pattern of rule.patterns) {
      const match = source.match(pattern);
      if (match) {
        matchedTerms.push(match[0]);
        if (rule.level === '112') {
          highestLevel = '112';
          primaryCategory = primaryCategory ?? rule.category;
        } else if (highestLevel === 'none') {
          highestLevel = '1177';
          primaryCategory = primaryCategory ?? rule.category;
        }
      }
    }
  }

  // Deterministic hypertensive crisis / extreme vitals check (neutral reminder for 1177/112)
  if (vitals) {
    const sys = vitals.bp_systolic;
    const dia = vitals.bp_diastolic;
    const pulse = vitals.pulse_bpm;

    if ((sys !== null && sys >= 180) || (dia !== null && dia >= 120)) {
      matchedTerms.push(`BP ${sys ?? '?'}/${dia ?? '?'}`);
      if (highestLevel === 'none') {
        highestLevel = '1177';
        primaryCategory = primaryCategory ?? 'elevated_bp';
      }
    }
    if (pulse !== null && (pulse >= 140 || pulse <= 40)) {
      matchedTerms.push(`Pulse ${pulse} bpm`);
      if (highestLevel === 'none') {
        highestLevel = '1177';
        primaryCategory = primaryCategory ?? 'extreme_pulse';
      }
    }
  }

  return {
    level: highestLevel,
    matchedTerms: Array.from(new Set(matchedTerms)),
    category: primaryCategory,
  };
}
