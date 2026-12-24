import React from 'react';
import { Phone, ShieldAlert } from 'lucide-react';
import type { RedFlagMatch, ReportLanguage } from '../types/schema';

interface RedFlagBannerProps {
  redFlag: RedFlagMatch;
  language: ReportLanguage;
  compact?: boolean;
}

/**
 * Neutral, non-diagnostic Swedish healthcare contact reminder (112 / 1177).
 * Triggered deterministically by redFlagCheck.ts without waiting for LLM parsing.
 */
export const RedFlagBanner: React.FC<RedFlagBannerProps> = ({
  redFlag,
  language,
  compact = false,
}) => {
  if (redFlag.level === 'none') return null;

  const isEmergency = redFlag.level === '112';

  const title =
    language === 'sv'
      ? isEmergency
        ? 'Påminnelse om akutsjukvård — Ring 112 vid akuta besvär'
        : 'Påminnelse om sjukvårdsrådgivning — Kontakta 1177'
      : isEmergency
        ? 'Emergency care reminder — Call 112 for urgent symptoms'
        : 'Healthcare advice reminder — Contact 1177';

  const body =
    language === 'sv'
      ? isEmergency
        ? 'Din anteckning innehåller ord som kan tyda på akuta symtom. StillaLog är inte en medicinteknisk produkt och kan inte bedöma akuta tillstånd. Ring 112 vid livshotande symtom eller 1177 för sjukvårdsrådgivning. Din anteckning sparas fortfarande lokalt som vanligt.'
        : 'Din anteckning nämner symtom eller värden som kan behöva bedömas av vårdpersonal. Kontakta 1177 (eller 112 vid akuta symtom) för medicinsk rådgivning.'
      : isEmergency
        ? 'Your note mentions symptoms that may need immediate medical evaluation. StillaLog is a personal journal, not a medical device. In Sweden, call 112 for emergencies or 1177 for medical advice. Your note is still saved locally as usual.'
        : 'Your note mentions symptoms or readings that may warrant clinical guidance. Contact 1177 (or 112 in an emergency) for standard Swedish healthcare advice.';

  return (
    <div
      role="status"
      aria-live="polite"
      className={`rounded-2xl border border-[#C99B3E]/70 bg-[#252017] text-[#F5ECD9] ${
        compact ? 'px-3.5 py-2.5 text-xs' : 'p-4 text-sm'
      }`}
    >
      <div className="flex items-start gap-3">
        <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-[#F5C954]" aria-hidden="true" />
        <div className="min-w-0 flex-1 space-y-1.5">
          <p className="font-semibold leading-snug text-[#FDF5E2]">{title}</p>
          <p className="leading-relaxed text-[#E3D4B5]">{body}</p>
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <a
              href="tel:112"
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#F5C954] px-3.5 py-2 text-xs font-semibold text-[#141F2D] hover:bg-[#E5B33C] whitespace-nowrap shrink-0"
            >
              <Phone className="h-3.5 w-3.5" aria-hidden="true" />
              {language === 'sv' ? 'Ring 112 (Akut)' : 'Call 112 (Emergency)'}
            </a>
            <a
              href="tel:1177"
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#C99B3E]/70 bg-[#1B1A16] px-3.5 py-2 text-xs font-semibold text-[#F7DF9E] hover:bg-[#2B261C] whitespace-nowrap shrink-0"
            >
              <Phone className="h-3.5 w-3.5" aria-hidden="true" />
              {language === 'sv' ? 'Ring 1177 (Vårdguiden)' : 'Call 1177 (Care Advice)'}
            </a>
            {redFlag.matchedTerms.length > 0 && (
              <span className="text-xs text-[#D5C093]">
                {language === 'sv' ? 'Noterat:' : 'Noted:'} {redFlag.matchedTerms.slice(0, 3).join(', ')}
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
