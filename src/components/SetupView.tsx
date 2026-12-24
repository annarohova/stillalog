import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Database,
  Download,
  HeartPulse,
  Plus,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  AppSettings,
  MedCategory,
  MedScheduleItem,
  MedTimingSlot,
  MergeSummary,
} from '../types/schema';
import { FASS_REFERENCE } from '../data/fassReference';
import { PWAInstallButton } from './PWAInstallButton';

interface SetupViewProps {
  settings: AppSettings;
  medSchedule: MedScheduleItem[];
  entryCount: number;
  questionCount: number;
  onUpdateSettings: (next: AppSettings) => void;
  onUpdateMedSchedule: (next: MedScheduleItem[]) => void;
  onLoadDemoData: () => void;
  onExportJson: () => string;
  onImportJson: (jsonText: string) => MergeSummary;
  onClearAllData: () => void;
}

export const SetupView: React.FC<SetupViewProps> = ({
  settings,
  medSchedule,
  entryCount,
  questionCount,
  onUpdateSettings,
  onUpdateMedSchedule,
  onLoadDemoData,
  onExportJson,
  onImportJson,
  onClearAllData,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Add Medication form state
  const [showAddMed, setShowAddMed] = useState(false);
  const [brandName, setBrandName] = useState('');
  const [substance, setSubstance] = useState('');
  const [form, setForm] = useState('tablett');
  const [strength, setStrength] = useState('');
  const [category, setCategory] = useState<MedCategory>('routine');
  const [slot, setSlot] = useState<MedTimingSlot>('morning');
  const [aliasesText, setAliasesText] = useState('');
  const [effectiveFrom, setEffectiveFrom] = useState(() => new Date().toISOString().slice(0, 10));

  // Dose Change inline form
  const [doseEditMedId, setDoseEditMedId] = useState<string | null>(null);
  const [newDoseValue, setNewDoseValue] = useState('');
  const [newDoseDate, setNewDoseDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [newDoseNote, setNewDoseNote] = useState('');

  // Custom PII inputs
  const [customNamesInput, setCustomNamesInput] = useState(settings.custom_pii_names.join(', '));
  const [customClinicsInput, setCustomClinicsInput] = useState(settings.custom_pii_clinics.join(', '));

  useEffect(() => {
    setCustomNamesInput(settings.custom_pii_names.join(', '));
    setCustomClinicsInput(settings.custom_pii_clinics.join(', '));
  }, [settings.custom_pii_names, settings.custom_pii_clinics]);

  // Feedback banners & clear-all confirmation modal
  const [transferFeedback, setTransferFeedback] = useState<string | null>(null);
  const [transferError, setTransferError] = useState<string | null>(null);
  const [showClearModal, setShowClearModal] = useState(false);
  const [clearConfirmText, setClearConfirmText] = useState('');

  const closeClearModal = () => {
    setShowClearModal(false);
    setClearConfirmText('');
  };

  useEffect(() => {
    if (!showClearModal) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeClearModal();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showClearModal]);

  const handleConfirmClearAll = (e: React.FormEvent) => {
    e.preventDefault();
    if (clearConfirmText.trim() !== 'DELETE') return;
    onClearAllData();
    closeClearModal();
    setTransferError(null);
    setTransferFeedback('All local data and medications cleared.');
  };

  const handleApplyFassPreset = (brand: string) => {
    const preset = FASS_REFERENCE.find((f) => f.brand_name === brand);
    if (!preset) return;
    setBrandName(preset.brand_name);
    setSubstance(preset.substance);
    setForm(preset.form);
    setStrength(preset.common_strengths[0] ?? '');
    setCategory(preset.default_category);
    setSlot(preset.default_slot);
    setAliasesText(preset.aliases.join(', '));
  };

  const handleCategoryChange = (nextCategory: MedCategory) => {
    setCategory(nextCategory);
    if (nextCategory === 'routine' && slot === 'prn') {
      setSlot('morning');
    } else if (nextCategory === 'prn' && slot === 'morning') {
      setSlot('prn');
    }
  };

  const handleAddMedication = (e: React.FormEvent) => {
    e.preventDefault();
    if (!brandName.trim() || !strength.trim()) return;

    const aliases = aliasesText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const normalizedSlot: MedTimingSlot =
      category === 'routine' && slot === 'prn' ? 'morning' : slot;

    const newItem: MedScheduleItem = {
      id: `med-${Date.now()}`,
      brand_name: brandName.trim(),
      substance: substance.trim() || brandName.trim().toLowerCase(),
      form: form.trim() || 'tablett',
      strength: strength.trim(),
      category,
      slot: normalizedSlot,
      aliases: aliases.length > 0 ? aliases : [brandName.trim().toLowerCase()],
      effective_from: effectiveFrom,
      dose_history: [{ effective_from: effectiveFrom, dose: strength.trim(), note: 'Added in Setup' }],
      active: true,
    };

    onUpdateMedSchedule([...medSchedule, newItem]);
    setBrandName('');
    setSubstance('');
    setStrength('');
    setAliasesText('');
    setShowAddMed(false);
  };

  const handleToggleMedActive = (id: string) => {
    onUpdateMedSchedule(
      medSchedule.map((m) => (m.id === id ? { ...m, active: !m.active } : m)),
    );
  };

  const handleChangeMedSlot = (id: string, nextSlot: MedTimingSlot) => {
    onUpdateMedSchedule(
      medSchedule.map((m) => (m.id === id ? { ...m, slot: nextSlot } : m)),
    );
  };

  const handleDeleteMed = (e: React.MouseEvent, id: string) => {
    e.preventDefault();
    e.stopPropagation();
    if (doseEditMedId === id) {
      setDoseEditMedId(null);
    }
    onUpdateMedSchedule(medSchedule.filter((m) => m.id !== id));
  };

  const handleSaveDoseChange = (medId: string) => {
    if (!newDoseValue.trim() || !newDoseDate) return;
    onUpdateMedSchedule(
      medSchedule.map((m) => {
        if (m.id !== medId) return m;
        const nextHistory = [
          ...m.dose_history,
          {
            effective_from: newDoseDate,
            dose: newDoseValue.trim(),
            note: newDoseNote.trim() || undefined,
          },
        ].sort((a, b) => a.effective_from.localeCompare(b.effective_from));
        return {
          ...m,
          strength: newDoseValue.trim(),
          effective_from: newDoseDate,
          dose_history: nextHistory,
        };
      }),
    );
    setDoseEditMedId(null);
    setNewDoseValue('');
    setNewDoseNote('');
  };

  const handleExportClick = () => {
    setTransferError(null);
    const filename = onExportJson();
    setTransferFeedback(`Exported UTF-8 backup (${filename}) with ${entryCount} entries.`);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setTransferError(null);
    setTransferFeedback(null);
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const summary = onImportJson(text);
      setTransferFeedback(
        `Merged cleanly: +${summary.added} new, ${summary.updated} updated, ${summary.unchanged} unchanged (${summary.totalEntries} total entries).`,
      );
    } catch (err) {
      setTransferError(err instanceof Error ? err.message : 'Could not import JSON file.');
    } finally {
      e.target.value = '';
    }
  };

  const handleSavePiiLists = () => {
    const names = customNamesInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const clinics = customClinicsInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    onUpdateSettings({
      ...settings,
      custom_pii_names: names,
      custom_pii_clinics: clinics,
    });
  };

  const routineMeds = medSchedule.filter((m) => m.category === 'routine');
  const prnMeds = medSchedule.filter((m) => m.category === 'prn');

  const inputClass =
    'mt-1 min-h-[44px] w-full rounded-xl border border-[#354C64] bg-[#141F2D] px-3.5 text-sm text-[#EBF1F5] placeholder:text-[#7E95A6]';
  const selectClass =
    'mt-1 min-h-[44px] w-full rounded-xl border border-[#354C64] bg-[#141F2D] px-3 pr-8 text-sm text-[#EBF1F5] disabled:opacity-50';

  return (
    <div className="mx-auto max-w-6xl space-y-6 sm:space-y-8 pb-24 md:pb-12">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div className="max-w-2xl">
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[#EBF1F5]">
            Setup &amp; Local Data
          </h1>
          <p className="mt-1 text-sm text-[#A8BCC9]">
            Configure your personal FASS.se medication schedule, blood pressure &amp; pulse module, privacy scrubber, and iPhone ↔ Linux JSON sync.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#879EAE] tabular-nums shrink-0">
          <span>{entryCount} entries stored locally</span>
          <span className="text-[#566F85]" aria-hidden="true">·</span>
          <span>{questionCount} open doctor questions</span>
        </div>
      </div>

      {/* Main 2-column balanced grid on desktop, crisp stacked cards on mobile */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:gap-8">
        {/* Left Column: Medications & Schedule History (7 cols) */}
        <section className="space-y-6 lg:col-span-7">
          <div className="rounded-2xl border border-[#2E435A] bg-[#1C2A3B] p-4 sm:p-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <h2 className="text-lg font-semibold text-[#EBF1F5]">Medication Schedule &amp; Aliases</h2>
                <p className="mt-0.5 text-xs leading-relaxed text-[#879EAE]">
                  Used for macro expansion (e.g. &ldquo;took morning meds&rdquo; / &ldquo;випила всі ранкові&rdquo;) and FASS.se report tables.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAddMed((v) => !v)}
                className="inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl bg-[#F5C954] px-4 py-2 text-xs font-semibold text-[#141F2D] hover:bg-[#E5B33C] whitespace-nowrap sm:w-auto sm:shrink-0"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                {showAddMed ? 'Close form' : 'Add medication'}
              </button>
            </div>

            {showAddMed && (
              <form
                onSubmit={handleAddMedication}
                className="mt-5 space-y-4 border-t border-[#2A3D52] pt-5"
              >
                <div>
                  <label className="block text-xs font-medium text-[#A8BCC9]">
                    Quick FASS.se preset (optional)
                  </label>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {FASS_REFERENCE.map((item) => (
                      <button
                        key={item.brand_name}
                        type="button"
                        onClick={() => handleApplyFassPreset(item.brand_name)}
                        className="min-h-[36px] rounded-lg border border-[#354C64] bg-[#24364A] px-3 py-1 text-xs font-medium text-[#EBF1F5] hover:border-[#C99B3E]/70 hover:bg-[#2C4159] whitespace-nowrap shrink-0"
                      >
                        {item.brand_name} ({item.substance})
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="med-brand" className="block text-xs font-medium text-[#A8BCC9]">
                      Brand name *
                    </label>
                    <input
                      id="med-brand"
                      type="text"
                      required
                      value={brandName}
                      onChange={(e) => setBrandName(e.target.value)}
                      placeholder="e.g. Elvanse"
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label htmlFor="med-substance" className="block text-xs font-medium text-[#A8BCC9]">
                      Substance (Verksam substans)
                    </label>
                    <input
                      id="med-substance"
                      type="text"
                      value={substance}
                      onChange={(e) => setSubstance(e.target.value)}
                      placeholder="e.g. lisdexamfetamine"
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label htmlFor="med-form" className="block text-xs font-medium text-[#A8BCC9]">
                      Form (Beredningsform)
                    </label>
                    <input
                      id="med-form"
                      type="text"
                      value={form}
                      onChange={(e) => setForm(e.target.value)}
                      placeholder="kapsel / tablett"
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label htmlFor="med-strength" className="block text-xs font-medium text-[#A8BCC9]">
                      Strength (Styrka) *
                    </label>
                    <input
                      id="med-strength"
                      type="text"
                      required
                      value={strength}
                      onChange={(e) => setStrength(e.target.value)}
                      placeholder="e.g. 30 mg"
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label htmlFor="med-category" className="block text-xs font-medium text-[#A8BCC9]">
                      Schedule type
                    </label>
                    <select
                      id="med-category"
                      value={category}
                      onChange={(e) => handleCategoryChange(e.target.value as MedCategory)}
                      className={selectClass}
                    >
                      <option value="routine" className="bg-[#141F2D] text-[#EBF1F5]">
                        Routine (Fasta)
                      </option>
                      <option value="prn" className="bg-[#141F2D] text-[#EBF1F5]">
                        As-needed (Vid behov / PRN)
                      </option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="med-slot" className="block text-xs font-medium text-[#A8BCC9]">
                      Timing slot (Morning / Evening / Night)
                    </label>
                    <select
                      id="med-slot"
                      value={category === 'routine' && slot === 'prn' ? 'morning' : slot}
                      onChange={(e) => setSlot(e.target.value as MedTimingSlot)}
                      className={selectClass}
                    >
                      <option value="morning" className="bg-[#141F2D] text-[#EBF1F5]">
                        Morning (Morgon)
                      </option>
                      <option value="midday" className="bg-[#141F2D] text-[#EBF1F5]">
                        Midday (Dag / Lunch)
                      </option>
                      <option value="evening" className="bg-[#141F2D] text-[#EBF1F5]">
                        Evening (Kväll)
                      </option>
                      <option value="night" className="bg-[#141F2D] text-[#EBF1F5]">
                        Night / Bedtime (Natt)
                      </option>
                      {category === 'prn' && (
                        <option value="prn" className="bg-[#141F2D] text-[#EBF1F5]">
                          Any time / As needed (Vid behov)
                        </option>
                      )}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="med-effective" className="block text-xs font-medium text-[#A8BCC9]">
                      Effective from
                    </label>
                    <input
                      id="med-effective"
                      type="date"
                      value={effectiveFrom}
                      onChange={(e) => setEffectiveFrom(e.target.value)}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label htmlFor="med-aliases" className="block text-xs font-medium text-[#A8BCC9]">
                      Multilingual aliases (comma-separated)
                    </label>
                    <input
                      id="med-aliases"
                      type="text"
                      value={aliasesText}
                      onChange={(e) => setAliasesText(e.target.value)}
                      placeholder="elvanse, елвансе, stimulant"
                      className={inputClass}
                    />
                  </div>
                </div>

                <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                  <button
                    type="button"
                    onClick={() => setShowAddMed(false)}
                    className="min-h-[42px] rounded-xl border border-[#354C64] bg-[#24364A] px-4 py-2 text-xs font-medium text-[#A8BCC9] hover:bg-[#2C4159] hover:text-[#EBF1F5]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="min-h-[42px] rounded-xl bg-[#F5C954] px-4 py-2 text-xs font-semibold text-[#141F2D] hover:bg-[#E5B33C]"
                  >
                    Save medication
                  </button>
                </div>
              </form>
            )}

            {/* Routine List */}
            <div className="mt-6 space-y-1">
              <h3 className="text-xs font-semibold text-[#879EAE]">Routine / Fasta läkemedel</h3>
              {routineMeds.length === 0 ? (
                <div className="mt-2 rounded-xl border border-dashed border-[#334961] bg-[#141F2D]/60 px-4 py-4 text-xs leading-relaxed text-[#879EAE]">
                  No routine medications added yet. Tap <strong className="text-[#EBF1F5]">Add medication</strong> above to set up your morning, midday, evening, or night schedule.
                </div>
              ) : (
                <div className="divide-y divide-[#2A3D52]">
                  {routineMeds.map((med) => (
                    <div key={med.id} className="py-4">
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                            <span
                              className={`text-sm font-semibold ${
                                med.active ? 'text-[#EBF1F5]' : 'text-[#6D8599] line-through'
                              }`}
                            >
                              {med.brand_name}
                            </span>
                            <span className="text-xs text-[#879EAE]">
                              ({med.substance}) · {med.form} ·{' '}
                              <strong className="font-mono-num text-[#F8DF8E]">{med.strength}</strong>
                            </span>
                          </div>
                          <p className="text-xs leading-relaxed text-[#879EAE]">
                            <span>Slot: {med.slot}</span>
                            <span className="mx-1.5" aria-hidden="true">·</span>
                            <span>From {med.effective_from}</span>
                            {med.aliases.length > 0 && (
                              <>
                                <span className="mx-1.5" aria-hidden="true">·</span>
                                <span>Aliases: {med.aliases.slice(0, 4).join(', ')}</span>
                              </>
                            )}
                          </p>
                          {med.dose_history.length > 1 && (
                            <p className="text-xs leading-relaxed text-[#A8BCC9] font-mono-num">
                              History:{' '}
                              {med.dose_history.map((h) => `${h.dose} (${h.effective_from})`).join(' → ')}
                            </p>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
                          <select
                            aria-label={`Timing slot for ${med.brand_name}`}
                            value={med.slot === 'prn' ? 'morning' : med.slot}
                            onChange={(e) =>
                              handleChangeMedSlot(med.id, e.target.value as MedTimingSlot)
                            }
                            className="min-h-[38px] rounded-lg border border-[#354C64] bg-[#141F2D] px-2.5 py-1.5 text-xs font-medium text-[#EBF1F5]"
                          >
                            <option value="morning" className="bg-[#141F2D] text-[#EBF1F5]">Morning</option>
                            <option value="midday" className="bg-[#141F2D] text-[#EBF1F5]">Midday</option>
                            <option value="evening" className="bg-[#141F2D] text-[#EBF1F5]">Evening</option>
                            <option value="night" className="bg-[#141F2D] text-[#EBF1F5]">Night</option>
                          </select>
                          <button
                            type="button"
                            onClick={() => {
                              setDoseEditMedId(doseEditMedId === med.id ? null : med.id);
                              setNewDoseValue(med.strength);
                            }}
                            className="min-h-[38px] rounded-lg border border-[#354C64] bg-[#24364A] px-3 py-1.5 text-xs font-medium text-[#EBF1F5] hover:bg-[#2C4159] whitespace-nowrap"
                          >
                            Log dose change
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleMedActive(med.id)}
                            aria-label={`${med.active ? 'Pause' : 'Activate'} ${med.brand_name}`}
                            className="min-h-[38px] rounded-lg border border-[#354C64] bg-[#24364A] px-3 py-1.5 text-xs font-medium text-[#EBF1F5] hover:bg-[#2C4159] whitespace-nowrap"
                          >
                            {med.active ? 'Active' : 'Paused'}
                          </button>
                          <button
                            type="button"
                            onClick={(e) => handleDeleteMed(e, med.id)}
                            aria-label={`Remove ${med.brand_name}`}
                            className="ml-auto flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg text-[#879EAE] hover:bg-[#24364A] hover:text-[#EBF1F5] sm:ml-0"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>

                      {doseEditMedId === med.id && (
                        <div className="mt-3 grid grid-cols-1 gap-2.5 rounded-xl border border-[#2E435A] bg-[#141F2D] p-3 sm:grid-cols-12 sm:items-end">
                          <div className="sm:col-span-3">
                            <label className="block text-[11px] font-medium text-[#A8BCC9]">New dose</label>
                            <input
                              type="text"
                              value={newDoseValue}
                              onChange={(e) => setNewDoseValue(e.target.value)}
                              placeholder="e.g. 50 mg"
                              className="mt-1 min-h-[40px] w-full rounded-lg border border-[#354C64] bg-[#1C2A3B] px-2.5 text-xs text-[#EBF1F5]"
                            />
                          </div>
                          <div className="sm:col-span-4">
                            <label className="block text-[11px] font-medium text-[#A8BCC9]">Effective from</label>
                            <input
                              type="date"
                              value={newDoseDate}
                              onChange={(e) => setNewDoseDate(e.target.value)}
                              className="mt-1 min-h-[40px] w-full rounded-lg border border-[#354C64] bg-[#1C2A3B] px-2.5 text-xs text-[#EBF1F5]"
                            />
                          </div>
                          <div className="sm:col-span-3">
                            <label className="block text-[11px] font-medium text-[#A8BCC9]">Note (optional)</label>
                            <input
                              type="text"
                              value={newDoseNote}
                              onChange={(e) => setNewDoseNote(e.target.value)}
                              placeholder="Titration step"
                              className="mt-1 min-h-[40px] w-full rounded-lg border border-[#354C64] bg-[#1C2A3B] px-2.5 text-xs text-[#EBF1F5] placeholder:text-[#7E95A6]"
                            />
                          </div>
                          <button
                            type="button"
                            onClick={() => handleSaveDoseChange(med.id)}
                            className="min-h-[40px] w-full rounded-lg bg-[#F5C954] px-3.5 text-xs font-semibold text-[#141F2D] hover:bg-[#E5B33C] sm:col-span-2"
                          >
                            Save
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* PRN List */}
            <div className="mt-6 space-y-1 border-t border-[#2A3D52] pt-5">
              <h3 className="text-xs font-semibold text-[#879EAE]">As-Needed / Vid behovs-läkemedel (PRN)</h3>
              {prnMeds.length === 0 ? (
                <p className="pt-2 text-xs text-[#879EAE]">
                  No as-needed (PRN) medications added yet.
                </p>
              ) : (
                <div className="divide-y divide-[#2A3D52]">
                  {prnMeds.map((med) => (
                    <div
                      key={med.id}
                      className="flex flex-col gap-2.5 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                          <span
                            className={`text-sm font-semibold ${
                              med.active ? 'text-[#EBF1F5]' : 'text-[#6D8599] line-through'
                            }`}
                          >
                            {med.brand_name}
                          </span>
                          <span className="text-xs text-[#879EAE]">
                            ({med.substance}) · {med.form} ·{' '}
                            <strong className="font-mono-num text-[#F8DF8E]">{med.strength}</strong>
                          </span>
                        </div>
                        <p className="text-xs leading-relaxed text-[#879EAE]">
                          <span>Slot: {med.slot}</span>
                          {med.aliases.length > 0 && (
                            <>
                              <span className="mx-1.5" aria-hidden="true">·</span>
                              <span>Aliases: {med.aliases.join(', ')}</span>
                            </>
                          )}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 sm:shrink-0">
                        <button
                          type="button"
                          onClick={() => handleToggleMedActive(med.id)}
                          aria-label={`${med.active ? 'Pause' : 'Activate'} ${med.brand_name}`}
                          className="min-h-[38px] rounded-lg border border-[#354C64] bg-[#24364A] px-3 py-1.5 text-xs font-medium text-[#EBF1F5] hover:bg-[#2C4159]"
                        >
                          {med.active ? 'Active' : 'Paused'}
                        </button>
                        <button
                          type="button"
                          onClick={(e) => handleDeleteMed(e, med.id)}
                          aria-label={`Remove ${med.brand_name}`}
                          className="ml-auto flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg text-[#879EAE] hover:bg-[#24364A] hover:text-[#EBF1F5] sm:ml-0"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Optional Modules: Blood Pressure & Pulse + Preferences */}
          <div className="rounded-2xl border border-[#2E435A] bg-[#1C2A3B] p-4 sm:p-6 space-y-5">
            <h2 className="text-lg font-semibold text-[#EBF1F5]">Tracking Modules &amp; Preferences</h2>

            {/* Optional Vitals Card — Header row with switch + full-width description on mobile */}
            <div className="space-y-2 border-b border-[#2A3D52] pb-5">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <HeartPulse className="h-5 w-5 shrink-0 text-[#F5C954]" aria-hidden="true" />
                  <p className="text-sm font-semibold text-[#EBF1F5]">
                    Blood Pressure &amp; Pulse{' '}
                    <span className="font-normal text-[#879EAE]">/ Blodtryck &amp; puls</span>
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={settings.vitals_enabled}
                  aria-label="Toggle Blood Pressure and Pulse module"
                  onClick={() =>
                    onUpdateSettings({ ...settings, vitals_enabled: !settings.vitals_enabled })
                  }
                  className={`min-h-[38px] rounded-xl px-3.5 text-xs font-semibold whitespace-nowrap shrink-0 ${
                    settings.vitals_enabled
                      ? 'bg-[#F5C954] text-[#141F2D]'
                      : 'border border-[#354C64] bg-[#24364A] text-[#A8BCC9]'
                  }`}
                >
                  {settings.vitals_enabled ? 'Enabled' : 'Disabled'}
                </button>
              </div>
              <p className="text-xs leading-relaxed text-[#A8BCC9] sm:pl-7">
                Optional module for stimulant titration (e.g., Elvanse). Parses shorthand like &ldquo;125/82 p74&rdquo; with strict null preservation and adds mean/range vitals to Page 1 of your report.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="patient-alias" className="block text-xs font-medium text-[#A8BCC9]">
                  Patient alias on report (optional, no ID required)
                </label>
                <input
                  id="patient-alias"
                  type="text"
                  value={settings.patient_alias}
                  onChange={(e) =>
                    onUpdateSettings({ ...settings, patient_alias: e.target.value })
                  }
                  placeholder="Leave blank for anonymous brief"
                  className={inputClass}
                />
              </div>

              <div>
                <label htmlFor="report-lang-select" className="block text-xs font-medium text-[#A8BCC9]">
                  Default report language
                </label>
                <select
                  id="report-lang-select"
                  value={settings.report_language}
                  onChange={(e) =>
                    onUpdateSettings({
                      ...settings,
                      report_language: e.target.value as 'sv' | 'en',
                    })
                  }
                  className={selectClass}
                >
                  <option value="sv">Svenska (SV — Besöksunderlag)</option>
                  <option value="en">English (EN — Visit Summary)</option>
                </select>
              </div>

              <div>
                <label htmlFor="parser-mode-select" className="block text-xs font-medium text-[#A8BCC9]">
                  Parsing engine
                </label>
                <select
                  id="parser-mode-select"
                  value={settings.parser_mode}
                  onChange={(e) =>
                    onUpdateSettings({
                      ...settings,
                      parser_mode: e.target.value as 'gemini' | 'local',
                    })
                  }
                  className={selectClass}
                >
                  <option value="gemini">Gemini AI Parser (scrubbed)</option>
                  <option value="local">Local Parser (100% offline)</option>
                </select>
              </div>

              <div>
                <label htmlFor="voice-lang-select" className="block text-xs font-medium text-[#A8BCC9]">
                  Voice dictation language
                </label>
                <select
                  id="voice-lang-select"
                  value={settings.voice_lang}
                  onChange={(e) =>
                    onUpdateSettings({
                      ...settings,
                      voice_lang: e.target.value as AppSettings['voice_lang'],
                    })
                  }
                  className={selectClass}
                >
                  <option value="sv-SE">Svenska (sv-SE)</option>
                  <option value="uk-UA">Українська (uk-UA)</option>
                  <option value="en-US">English (en-US)</option>
                </select>
              </div>
            </div>
          </div>
        </section>

        {/* Right Column: Local Transfer, Demo Data, Privacy Scrubber & PWA (5 cols) */}
        <section className="space-y-6 lg:col-span-5">
          {/* Cross-Device JSON Transfer (iPhone <-> Kubuntu / Linux) */}
          <div className="rounded-2xl border border-[#2E435A] bg-[#1C2A3B] p-4 sm:p-6 space-y-4">
            <div className="flex items-start gap-3">
              <Database className="mt-0.5 h-5 w-5 shrink-0 text-[#F5C954]" aria-hidden="true" />
              <div>
                <h2 className="text-lg font-semibold text-[#EBF1F5]">iPhone ↔ Linux JSON Sync</h2>
                <p className="mt-0.5 text-xs leading-relaxed text-[#A8BCC9]">
                  Zero cloud lock-in. Export UTF-8 JSON (safe for å, ä, ö and Cyrillic) and merge cleanly across iPhone Safari and Kubuntu without overwriting newer edits.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                onClick={handleExportClick}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#F5C954] px-4 py-2.5 text-sm font-semibold text-[#141F2D] hover:bg-[#E5B33C] whitespace-nowrap"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                Export JSON
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#354C64] bg-[#24364A] px-4 py-2.5 text-sm font-medium text-[#EBF1F5] hover:bg-[#2C4159] whitespace-nowrap"
              >
                <Upload className="h-4 w-4" aria-hidden="true" />
                Import &amp; Merge
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                onChange={handleFileChange}
                className="sr-only"
                aria-label="Import StillaLog JSON backup file"
              />
            </div>

            {transferFeedback && (
              <p className="flex items-start gap-2 rounded-xl border border-[#3E6A63] bg-[#1A2F2D] px-3.5 py-2.5 text-xs text-[#D7ECE8]">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#F5C954]" aria-hidden="true" />
                <span>{transferFeedback}</span>
              </p>
            )}
            {transferError && (
              <p className="rounded-xl border border-[#C99B3E]/70 bg-[#252017] px-3.5 py-2.5 text-xs text-[#F6EBD4]">
                {transferError}
              </p>
            )}

            <div className="border-t border-[#2A3D52] pt-4 space-y-2.5">
              <p className="text-xs font-medium text-[#A8BCC9]">Portfolio &amp; Testing Dataset</p>
              <button
                type="button"
                onClick={() => {
                  onLoadDemoData();
                  setTransferError(null);
                  setTransferFeedback('Loaded 30-day synthetic demo dataset (including null gaps, confirmed 0h, dose change, vitals, and 5 doctor questions).');
                }}
                className="min-h-[44px] w-full rounded-xl border border-[#354C64] bg-[#24364A] px-4 py-2.5 text-sm font-medium text-[#F8DF8E] hover:border-[#C99B3E]/70 hover:bg-[#2C4159]"
              >
                Load Demo Data (30d Synthetic)
              </button>

              <button
                type="button"
                onClick={() => {
                  setClearConfirmText('');
                  setShowClearModal(true);
                }}
                className="min-h-[40px] w-full rounded-xl px-4 py-2 text-xs font-medium text-[#879EAE] hover:bg-[#24364A] hover:text-[#EBF1F5]"
              >
                Clear all local data
              </button>
            </div>
          </div>

          {/* Local PII Scrubber — Header row with switch + full-width description */}
          <div className="rounded-2xl border border-[#2E435A] bg-[#1C2A3B] p-4 sm:p-6 space-y-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <ShieldCheck className="h-5 w-5 shrink-0 text-[#F5C954]" aria-hidden="true" />
                  <h2 className="text-base font-semibold text-[#EBF1F5]">Local PII Scrubber</h2>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={settings.pii_scrubber_enabled}
                  aria-label="Toggle local PII scrubber"
                  onClick={() =>
                    onUpdateSettings({
                      ...settings,
                      pii_scrubber_enabled: !settings.pii_scrubber_enabled,
                    })
                  }
                  className={`min-h-[38px] rounded-xl px-3.5 text-xs font-semibold whitespace-nowrap shrink-0 ${
                    settings.pii_scrubber_enabled
                      ? 'bg-[#F5C954] text-[#141F2D]'
                      : 'border border-[#354C64] bg-[#24364A] text-[#A8BCC9]'
                  }`}
                >
                  {settings.pii_scrubber_enabled ? 'Active' : 'Off'}
                </button>
              </div>
              <p className="text-xs leading-relaxed text-[#A8BCC9] sm:pl-7">
                Replaces names, clinics, emails, phones, and Swedish personnummer with{' '}
                <span className="font-mono-num text-[#F8DF8E]">[NAME]</span> /{' '}
                <span className="font-mono-num text-[#F8DF8E]">[CLINIC]</span> before any server parse.
              </p>
            </div>

            <div className="space-y-3">
              <div>
                <label htmlFor="pii-names" className="block text-xs font-medium text-[#A8BCC9]">
                  Extra names to scrub (comma-separated)
                </label>
                <input
                  id="pii-names"
                  type="text"
                  value={customNamesInput}
                  onChange={(e) => setCustomNamesInput(e.target.value)}
                  onBlur={handleSavePiiLists}
                  placeholder="e.g. Lindqvist, Anna"
                  className="mt-1 min-h-[42px] w-full rounded-xl border border-[#354C64] bg-[#141F2D] px-3 text-xs text-[#EBF1F5] placeholder:text-[#7E95A6]"
                />
              </div>
              <div>
                <label htmlFor="pii-clinics" className="block text-xs font-medium text-[#A8BCC9]">
                  Clinics to scrub (comma-separated)
                </label>
                <input
                  id="pii-clinics"
                  type="text"
                  value={customClinicsInput}
                  onChange={(e) => setCustomClinicsInput(e.target.value)}
                  onBlur={handleSavePiiLists}
                  placeholder="Nordhemskliniken, Sahlgrenska"
                  className="mt-1 min-h-[42px] w-full rounded-xl border border-[#354C64] bg-[#141F2D] px-3 text-xs text-[#EBF1F5] placeholder:text-[#7E95A6]"
                />
              </div>
            </div>
          </div>

          {/* Installable PWA Card (iPhone Home Screen + Linux) */}
          <div className="rounded-2xl border border-[#2E435A] bg-[#1C2A3B] p-4 sm:p-6 space-y-3">
            <h2 className="text-base font-semibold text-[#EBF1F5]">Install on iPhone &amp; Linux</h2>
            <p className="text-xs leading-relaxed text-[#A8BCC9]">
              Safari on iOS can clear unpinned browser storage after periods of inactivity. Adding StillaLog to your iPhone Home Screen keeps offline caching active and protects local logs alongside your JSON backups.
            </p>
            <div className="pt-1">
              <PWAInstallButton variant="card" />
            </div>
          </div>
        </section>
      </div>

      {/* Destructive Action Confirmation Pop-up (Requires typing DELETE) */}
      {showClearModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="clear-data-modal-title"
          onClick={closeClearModal}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#091018]/75 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-[#C99B3E]/60 bg-[#1C2A3B] p-6 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-2.5">
                <AlertTriangle className="h-5 w-5 shrink-0 text-[#EA9B29]" aria-hidden="true" />
                <h3 id="clear-data-modal-title" className="text-lg font-semibold text-[#EBF1F5]">
                  Clear all local data?
                </h3>
              </div>
              <button
                type="button"
                onClick={closeClearModal}
                aria-label="Close delete confirmation"
                className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-[#A8BCC9] hover:bg-[#24364A] hover:text-[#EBF1F5]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <p className="mt-3 text-sm leading-relaxed text-[#B8C9D5]">
              This permanently removes all local log entries, your medication schedule, open doctor questions, and custom settings from this device. Export a JSON backup first if you want to keep your records.
            </p>

            <form onSubmit={handleConfirmClearAll} className="mt-4 space-y-4">
              <div>
                <label
                  htmlFor="confirm-delete-input"
                  className="block text-xs font-medium text-[#A8BCC9]"
                >
                  Type <span className="font-mono-num font-semibold text-[#F8DF8E]">DELETE</span> to confirm
                </label>
                <input
                  id="confirm-delete-input"
                  type="text"
                  autoComplete="off"
                  autoFocus
                  value={clearConfirmText}
                  onChange={(e) => setClearConfirmText(e.target.value)}
                  placeholder="DELETE"
                  className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#354C64] bg-[#141F2D] px-3.5 text-sm font-mono-num text-[#EBF1F5] placeholder:text-[#7E95A6]"
                />
              </div>

              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={closeClearModal}
                  className="min-h-[44px] rounded-xl border border-[#354C64] bg-[#24364A] px-4 py-2 text-sm font-medium text-[#EBF1F5] hover:bg-[#2C4159]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={clearConfirmText.trim() !== 'DELETE'}
                  className="min-h-[44px] rounded-xl bg-[#EA9B29] px-4 py-2 text-sm font-semibold text-[#141F2D] hover:bg-[#D88B1D] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Delete all local data
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
