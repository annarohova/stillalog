import React, { useMemo, useRef, useState } from 'react';
import {
  BatteryLow,
  Code2,
  Keyboard,
  Loader2,
  Mic,
  Send,
  Square,
} from 'lucide-react';
import type {
  AppSettings,
  LogEntry,
  MedScheduleItem,
} from '../types/schema';
import { checkRedFlags } from '../core/parser/redFlagCheck';
import { createLowEnergyEntry, parseEntryPipeline } from '../core/parser/parseEntry';
import { OveMascot } from './OveMascot';
import { RedFlagBanner } from './RedFlagBanner';

interface LogViewProps {
  entries: LogEntry[];
  medSchedule: MedScheduleItem[];
  settings: AppSettings;
  onAddEntry: (entry: LogEntry) => void;
  onUpdateSettings: (next: AppSettings) => void;
  onLoadDemoData: () => void;
}

interface SpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: { results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

function getSpeechRecognitionConstructor(): (new () => SpeechRecognitionInstance) | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionInstance;
    webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export const LogView: React.FC<LogViewProps> = ({
  entries,
  medSchedule,
  settings,
  onAddEntry,
  onUpdateSettings,
  onLoadDemoData,
}) => {
  const [textOpen, setTextOpen] = useState(false);
  const [draftText, setDraftText] = useState('');
  const [isRecording, setIsRecording] = useState(false);
  const [recordingMode, setRecordingMode] = useState<'speech' | 'audio' | null>(null);
  const [isParsing, setIsParsing] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);
  const [lastSaved, setLastSaved] = useState<{
    entry: LogEntry;
    piiReplacements: number;
    usedEngine: 'gemini' | 'local';
  } | null>(null);
  const [showJsonInspector, setShowJsonInspector] = useState(false);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const speechRef = useRef<SpeechRecognitionInstance | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  const todayIso = new Date().toISOString().slice(0, 10);

  // Soft, zero-guilt daily coverage indicators (no streaks, no gap lists, no failure states)
  const todayStatus = useMemo(() => {
    const todayEntries = entries.filter((e) => e.event_date === todayIso);
    const hasMorning = todayEntries.some(
      (e) =>
        e.meds_taken?.some((m) => {
          const sched = medSchedule.find((s) => s.brand_name.toLowerCase() === m.name.toLowerCase());
          return sched ? sched.slot === 'morning' || sched.slot === 'midday' : m.category === 'routine';
        }) ?? false,
    );
    const hasEvening = todayEntries.some(
      (e) =>
        e.meds_taken?.some((m) => {
          const sched = medSchedule.find((s) => s.brand_name.toLowerCase() === m.name.toLowerCase());
          return sched?.slot === 'evening' || sched?.slot === 'night';
        }) ?? false,
    );
    const hasSleep = todayEntries.some((e) => e.sleep_hours !== null);
    const hasVitals = todayEntries.some(
      (e) => e.vitals.bp_systolic !== null || e.vitals.pulse_bpm !== null,
    );
    return { hasMorning, hasEvening, hasSleep, hasVitals };
  }, [entries, medSchedule, todayIso]);

  // Deterministic live red-flag check while typing
  const liveRedFlag = useMemo(() => checkRedFlags(draftText), [draftText]);
  const activeRedFlag =
    liveRedFlag.level !== 'none'
      ? liveRedFlag
      : lastSaved?.entry.red_flag.level !== 'none'
        ? lastSaved?.entry.red_flag ?? liveRedFlag
        : liveRedFlag;

  const quickChips = useMemo(() => {
    const chips = [
      { label: 'Meds ✓', append: 'Meds ✓' },
      { label: 'Skipped meds', append: "Didn't take meds" },
      { label: '0h sleep', append: '0h sleep' },
      { label: 'Low energy', append: 'Low energy' },
    ];
    if (settings.vitals_enabled) {
      chips.push({ label: 'BP', append: 'BP 125/82 p74, sitting down' });
    }
    chips.push(
      { label: 'Craving', append: 'Craving triggered by stress, went for a short walk' },
      { label: 'Question', append: 'Question: ' },
    );
    return chips;
  }, [settings.vitals_enabled]);

  const handleAppendChip = (snippet: string) => {
    setTextOpen(true);
    setParseError(null);
    setDraftText((prev) => {
      const trimmed = prev.trimEnd();
      if (!trimmed) return snippet;
      const separator = trimmed.endsWith('.') || trimmed.endsWith(',') ? ' ' : '. ';
      return `${trimmed}${separator}${snippet}`;
    });
    setTimeout(() => {
      textareaRef.current?.focus();
    }, 30);
  };

  const handleOpenTextComposer = () => {
    setTextOpen((prev) => !prev);
    setParseError(null);
    setTimeout(() => {
      textareaRef.current?.focus();
    }, 30);
  };

  const submitEntry = async (
    rawText: string,
    mode: 'voice' | 'text',
    audioPayload?: { base64: string; mimeType: string },
  ) => {
    const clean = rawText.trim();
    if (!clean && !audioPayload) return;

    setIsParsing(true);
    setParseError(null);
    try {
      const result = await parseEntryPipeline({
        rawInput: clean,
        inputMode: mode,
        medSchedule,
        settings,
        anchorDate: todayIso,
        audioBase64: audioPayload?.base64,
        audioMimeType: audioPayload?.mimeType,
      });
      onAddEntry(result.entry);
      setLastSaved(result);
      setDraftText('');
    } catch (err) {
      setParseError(
        err instanceof Error ? err.message : 'Unable to parse note right now. Please try again.',
      );
    } finally {
      setIsParsing(false);
    }
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitEntry(draftText, recordingMode ? 'voice' : 'text');
  };

  const handleLowEnergyCheckIn = () => {
    setParseError(null);
    const entry = createLowEnergyEntry(todayIso);
    onAddEntry(entry);
    setLastSaved({ entry, piiReplacements: 0, usedEngine: 'local' });
  };

  const stopRecording = () => {
    if (speechRef.current) {
      speechRef.current.stop();
      speechRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    setIsRecording(false);
    setRecordingMode(null);
  };

  const handleVoiceToggle = async () => {
    setParseError(null);
    if (isRecording) {
      stopRecording();
      return;
    }

    const SpeechCtor = getSpeechRecognitionConstructor();
    if (SpeechCtor) {
      try {
        const recognition = new SpeechCtor();
        recognition.lang = settings.voice_lang;
        recognition.continuous = true;
        recognition.interimResults = true;

        let accumulatedFinal = draftText.trim();
        recognition.onresult = (event) => {
          let interim = '';
          let finals = '';
          for (let i = 0; i < event.results.length; i++) {
            const res = event.results[i];
            if (res.isFinal) {
              finals += `${res[0].transcript.trim()} `;
            } else {
              interim += res[0].transcript;
            }
          }
          const combined = [accumulatedFinal, finals.trim(), interim.trim()]
            .filter(Boolean)
            .join(' ');
          setDraftText(combined);
        };

        recognition.onerror = (ev) => {
          if (ev.error !== 'no-speech' && ev.error !== 'aborted') {
            setParseError(`Microphone dictation error: ${ev.error}. You can type directly below instead.`);
          }
          setIsRecording(false);
          setRecordingMode(null);
        };

        recognition.onend = () => {
          setIsRecording(false);
          setRecordingMode(null);
        };

        speechRef.current = recognition;
        setTextOpen(true);
        setIsRecording(true);
        setRecordingMode('speech');
        recognition.start();
        return;
      } catch {
        // Fall through to MediaRecorder
      }
    }

    // Fallback: MediaRecorder audio capture (e.g. Firefox on Linux / Kubuntu)
    if (typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const mimeType = MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : 'audio/mp4';
        const recorder = new MediaRecorder(stream, { mimeType });
        audioChunksRef.current = [];
        recorder.ondataavailable = (ev) => {
          if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
        };
        recorder.onstop = async () => {
          stream.getTracks().forEach((t) => t.stop());
          const blob = new Blob(audioChunksRef.current, { type: mimeType });
          const reader = new FileReader();
          reader.onloadend = async () => {
            const dataUrl = typeof reader.result === 'string' ? reader.result : '';
            const base64 = dataUrl.split(',')[1];
            if (base64) {
              await submitEntry(draftText, 'voice', { base64, mimeType });
            }
          };
          reader.readAsDataURL(blob);
        };
        mediaRecorderRef.current = recorder;
        setIsRecording(true);
        setRecordingMode('audio');
        recorder.start();
      } catch {
        setTextOpen(true);
        setParseError(
          'Microphone permission is unavailable in this browser. Use the text box below or quick chips instead.',
        );
      }
    } else {
      setTextOpen(true);
      setParseError('Voice capture is unavailable here. Use the text box below instead.');
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6 pb-24 md:pb-12">
      {/* Deterministic 112 / 1177 Red Flag Banner (renders immediately if triggered) */}
      {activeRedFlag.level !== 'none' && (
        <RedFlagBanner redFlag={activeRedFlag} language={settings.report_language} />
      )}

      {/* Focused Single-Column Calm Daily Log Card (Zero-Guilt: No chronological history list) */}
      <section className="rounded-2xl border border-[#2E435A] bg-[#1C2A3B] p-6 sm:p-8">
        {/* Calm Zero-Guilt Header with Ove Skarven */}
        <div className="flex items-start justify-between gap-5">
          <div className="min-w-0">
            <h1 className="font-display text-2xl font-semibold tracking-tight text-[#EBF1F5]">
              Calm Daily Log
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-[#A8BCC9]">
              Speak for 15 seconds or type shorthand in Ukrainian, Swedish, or English. Missing details stay{' '}
              <span className="font-mono-num text-[#F8DF8E]">null</span>—never guessed.
            </p>
          </div>
          {settings.mascot_enabled && (
            <OveMascot
              mood={isRecording || draftText.trim().length > 0 ? 'attentive' : 'sleepy'}
              size={72}
              className="shrink-0"
            />
          )}
        </div>

        {/* Soft Unboxed Today Coverage (Zero-Guilt, No Streaks, No Past Gap Lists) */}
        <div className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-1 border-y border-[#2A3D52] py-3 text-xs text-[#A8BCC9]">
          <span className="font-medium text-[#EBF1F5] font-mono-num">{todayIso}</span>
          <span aria-hidden="true" className="text-[#566F85]">·</span>
          <span>
            Morning <span className={todayStatus.hasMorning ? 'text-[#F5C954]' : 'text-[#6D8599]'}>{todayStatus.hasMorning ? '✓' : '○'}</span>
          </span>
          <span aria-hidden="true" className="text-[#566F85]">·</span>
          <span>
            Evening <span className={todayStatus.hasEvening ? 'text-[#F5C954]' : 'text-[#6D8599]'}>{todayStatus.hasEvening ? '✓' : '○'}</span>
          </span>
          <span aria-hidden="true" className="text-[#566F85]">·</span>
          <span>
            Sleep <span className={todayStatus.hasSleep ? 'text-[#F5C954]' : 'text-[#6D8599]'}>{todayStatus.hasSleep ? '✓' : '○'}</span>
          </span>
          {settings.vitals_enabled && (
            <>
              <span aria-hidden="true" className="text-[#566F85]">·</span>
              <span>
                Vitals <span className={todayStatus.hasVitals ? 'text-[#F5C954]' : 'text-[#6D8599]'}>{todayStatus.hasVitals ? '✓' : '○'}</span>
              </span>
            </>
          )}
        </div>

        {/* Equal-Footing Primary Controls: Voice Mic + Type Instead */}
        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
          <button
            type="button"
            onClick={handleVoiceToggle}
            disabled={isParsing}
            className={`inline-flex min-h-[52px] flex-1 items-center justify-center gap-2.5 rounded-xl px-5 py-3 text-sm font-semibold whitespace-nowrap ${
              isRecording
                ? 'bg-[#EA9B29] text-[#141F2D] hover:bg-[#D88B1D]'
                : 'bg-[#F5C954] text-[#141F2D] hover:bg-[#E5B33C]'
            } disabled:opacity-60`}
          >
            {isRecording ? (
              <>
                <Square className="h-4 w-4 fill-current" aria-hidden="true" />
                Stop recording
              </>
            ) : (
              <>
                <Mic className="h-4 w-4" aria-hidden="true" />
                Speak note (15s)
              </>
            )}
          </button>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleOpenTextComposer}
              aria-expanded={textOpen}
              className={`inline-flex min-h-[52px] flex-1 items-center justify-center gap-2 rounded-xl border px-5 py-3 text-sm font-medium whitespace-nowrap sm:flex-initial ${
                textOpen
                  ? 'border-[#C99B3E]/80 bg-[#F5C954]/14 text-[#F8DF8E]'
                  : 'border-[#354C64] bg-[#24364A] text-[#EBF1F5] hover:bg-[#2C4159]'
              }`}
            >
              <Keyboard className="h-4 w-4" aria-hidden="true" />
              Type instead
            </button>

            <select
              aria-label="Voice dictation language"
              value={settings.voice_lang}
              onChange={(e) =>
                onUpdateSettings({
                  ...settings,
                  voice_lang: e.target.value as AppSettings['voice_lang'],
                })
              }
              className="min-h-[52px] w-20 rounded-xl border border-[#354C64] bg-[#141F2D] px-3 text-xs font-medium text-[#EBF1F5] shrink-0"
            >
              <option value="sv-SE">SV</option>
              <option value="uk-UA">UK</option>
              <option value="en-US">EN</option>
            </select>
          </div>
        </div>

        {/* One-Tap Quick-Append Chips for Nonverbal / Shutdown Days */}
        <div className="mt-5">
          <p className="text-xs text-[#879EAE]">
            Quick-tap shorthand (nonverbal / mute-friendly — appends to note):
          </p>
          <div className="mt-2.5 flex flex-wrap gap-2">
            {quickChips.map((chip) => (
              <button
                key={chip.label}
                type="button"
                onClick={() => handleAppendChip(chip.append)}
                className="min-h-[40px] rounded-xl border border-[#334961] bg-[#24364A] px-3.5 py-2 text-xs font-medium text-[#EBF1F5] hover:border-[#C99B3E]/70 hover:bg-[#2C4159] whitespace-nowrap shrink-0"
              >
                + {chip.label}
              </button>
            ))}
          </div>
        </div>

        {/* Equal-Footing Lightweight Multiline Text Composer */}
        {textOpen && (
          <form onSubmit={handleFormSubmit} className="mt-5 space-y-3 border-t border-[#2A3D52] pt-5">
            <label htmlFor="stillalog-note-input" className="block text-xs font-medium text-[#A8BCC9]">
              Voice transcript or text note (supports shorthand like &ldquo;125/82 p74&rdquo;, &ldquo;випила всі ранкові&rdquo;, &ldquo;didn&apos;t sleep&rdquo;)
            </label>
            <textarea
              ref={textareaRef}
              id="stillalog-note-input"
              rows={4}
              value={draftText}
              onChange={(e) => setDraftText(e.target.value)}
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && draftText.trim()) {
                  e.preventDefault();
                  void submitEntry(draftText, recordingMode ? 'voice' : 'text');
                }
              }}
              placeholder="Example: Took morning meds at 09:05, slept 7h, BP 125/82 p74 sitting down. Question: should Elvanse timing change on weekends?"
              className="w-full rounded-xl border border-[#354C64] bg-[#141F2D] p-3.5 text-sm leading-relaxed text-[#EBF1F5] placeholder:text-[#7E95A6]"
            />

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-[#879EAE]">
                <span>
                  Engine: {settings.parser_mode === 'gemini' ? 'Gemini AI (scrubbed)' : 'Local offline parser'}
                </span>
                <span className="mx-1.5" aria-hidden="true">·</span>
                <span>PII scrub {settings.pii_scrubber_enabled ? 'on' : 'off'}</span>
              </div>

              <div className="flex items-center gap-2">
                {draftText.trim() && (
                  <button
                    type="button"
                    onClick={() => setDraftText('')}
                    className="min-h-[42px] rounded-xl px-3 py-2 text-xs font-medium text-[#A8BCC9] hover:bg-[#24364A] hover:text-[#EBF1F5]"
                  >
                    Clear
                  </button>
                )}
                <button
                  type="submit"
                  disabled={isParsing || !draftText.trim()}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#F5C954] px-5 py-2.5 text-sm font-semibold text-[#141F2D] hover:bg-[#E5B33C] disabled:opacity-50 whitespace-nowrap"
                >
                  {isParsing ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      Parsing...
                    </>
                  ) : (
                    <>
                      <Send className="h-4 w-4" aria-hidden="true" />
                      Parse &amp; Save
                    </>
                  )}
                </button>
              </div>
            </div>
          </form>
        )}

        {/* Clear Error Display (Never silently masks API failures) */}
        {parseError && (
          <div
            role="alert"
            className="mt-4 rounded-xl border border-[#C99B3E]/70 bg-[#252017] p-3.5 text-xs text-[#F6EBD4]"
          >
            <p className="font-medium">{parseError}</p>
            {settings.parser_mode === 'gemini' && (
              <button
                type="button"
                onClick={() => {
                  onUpdateSettings({ ...settings, parser_mode: 'local' });
                  setParseError(null);
                }}
                className="mt-2 min-h-[36px] rounded-lg border border-[#C99B3E]/70 bg-[#1C2A3B] px-3 py-1.5 font-medium text-[#F8DF8E] hover:bg-[#24364A]"
              >
                Switch to Local Offline Parser
              </button>
            )}
          </div>
        )}

        {/* One-Tap Low-Energy Check-in */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#2A3D52] pt-5">
          <div>
            <p className="text-xs font-medium text-[#EBF1F5]">Shutdown or zero-spoon day?</p>
            <p className="text-xs text-[#879EAE]">
              Logs a low-energy marker in one tap while keeping sleep &amp; meds strictly{' '}
              <span className="font-mono-num text-[#A8BCC9]">null</span>.
            </p>
          </div>
          <button
            type="button"
            onClick={handleLowEnergyCheckIn}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#354C64] bg-[#24364A] px-4 py-2 text-xs font-semibold text-[#EBF1F5] hover:border-[#C99B3E]/70 hover:bg-[#2C4159] whitespace-nowrap shrink-0"
          >
            <BatteryLow className="h-4 w-4 text-[#F5C954]" aria-hidden="true" />
            Low Energy Check-in
          </button>
        </div>

        {/* Quiet First-Visit Demo Preview Action (hidden once any entries exist) */}
        {entries.length === 0 && (
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#2A3D52] pt-4 text-xs text-[#879EAE]">
            <span>Want to preview the bilingual A4 clinical brief right away?</span>
            <button
              type="button"
              onClick={onLoadDemoData}
              className="min-h-[38px] rounded-xl border border-[#354C64] bg-[#24364A] px-3.5 py-1.5 text-xs font-medium text-[#F8DF8E] hover:bg-[#2C4159] whitespace-nowrap shrink-0"
            >
              Load 30-day Demo Data
            </button>
          </div>
        )}
      </section>

      {/* Transient Last-Saved Verification Card (Only appears right after saving a note) */}
      {lastSaved && (
        <section className="rounded-2xl border border-[#2E435A] bg-[#1C2A3B] p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-[#EBF1F5]">Saved to Local Log</h2>
              <p className="text-xs text-[#879EAE]">
                Event date <span className="font-mono-num text-[#A8BCC9]">{lastSaved.entry.event_date}</span>
                <span className="mx-1.5" aria-hidden="true">·</span>
                <span>Parser: {lastSaved.usedEngine === 'gemini' ? 'Gemini' : 'Local'}</span>
                {lastSaved.piiReplacements > 0 && (
                  <>
                    <span className="mx-1.5" aria-hidden="true">·</span>
                    <span>{lastSaved.piiReplacements} PII item(s) scrubbed</span>
                  </>
                )}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowJsonInspector((v) => !v)}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#354C64] bg-[#24364A] px-3 py-1.5 text-xs font-medium text-[#EBF1F5] hover:bg-[#2C4159]"
            >
              <Code2 className="h-3.5 w-3.5 text-[#F5C954]" aria-hidden="true" />
              {showJsonInspector ? 'Hide JSON' : 'Inspect JSON'}
            </button>
          </div>

          <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-3 border-t border-[#2A3D52] pt-4 text-xs sm:grid-cols-4">
            <div>
              <dt className="text-[#879EAE]">Sleep</dt>
              <dd className="mt-0.5 font-mono-num font-semibold text-[#EBF1F5]">
                {lastSaved.entry.sleep_hours === null
                  ? 'null (unlogged)'
                  : lastSaved.entry.sleep_hours === 0
                    ? '0 h (confirmed)'
                    : `${lastSaved.entry.sleep_hours} h`}
              </dd>
            </div>
            <div>
              <dt className="text-[#879EAE]">Medications</dt>
              <dd className="mt-0.5 font-mono-num font-semibold text-[#EBF1F5]">
                {lastSaved.entry.meds_taken === null
                  ? 'null (unlogged)'
                  : lastSaved.entry.meds_taken.length === 0
                    ? '[] (skipped)'
                    : lastSaved.entry.meds_taken.map((m) => m.name).join(', ')}
              </dd>
            </div>
            <div>
              <dt className="text-[#879EAE]">Vitals</dt>
              <dd className="mt-0.5 font-mono-num font-semibold text-[#EBF1F5]">
                {lastSaved.entry.vitals.bp_systolic !== null || lastSaved.entry.vitals.pulse_bpm !== null
                  ? [
                      lastSaved.entry.vitals.bp_systolic !== null
                        ? `${lastSaved.entry.vitals.bp_systolic}/${lastSaved.entry.vitals.bp_diastolic}`
                        : null,
                      lastSaved.entry.vitals.pulse_bpm !== null
                        ? `${lastSaved.entry.vitals.pulse_bpm} bpm`
                        : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')
                  : 'null'}
              </dd>
            </div>
            <div>
              <dt className="text-[#879EAE]">Energy</dt>
              <dd className="mt-0.5 font-mono-num font-semibold text-[#EBF1F5]">
                {lastSaved.entry.energy_level !== null
                  ? `${lastSaved.entry.energy_level} / 5`
                  : 'null'}
              </dd>
            </div>
          </dl>

          {(lastSaved.entry.symptoms.length > 0 ||
            lastSaved.entry.doctor_questions.length > 0 ||
            (lastSaved.entry.meds_skipped && lastSaved.entry.meds_skipped.length > 0) ||
            lastSaved.entry.sobriety_status !== null) && (
            <div className="mt-3 space-y-1 border-t border-[#2A3D52] pt-3 text-xs text-[#A8BCC9]">
              {lastSaved.entry.meds_skipped && lastSaved.entry.meds_skipped.length > 0 && (
                <p>
                  <span className="font-medium text-[#EBF1F5]">Explicitly skipped:</span>{' '}
                  {lastSaved.entry.meds_skipped.join(', ')}
                </p>
              )}
              {lastSaved.entry.sobriety_status !== null && (
                <p>
                  <span className="font-medium text-[#EBF1F5]">Substance use:</span>{' '}
                  {lastSaved.entry.sobriety_status === 'sober'
                    ? 'Confirmed sober'
                    : `Lapse${
                        lastSaved.entry.substances_used.length > 0
                          ? ` (${lastSaved.entry.substances_used.join(', ')})`
                          : ''
                      }`}
                </p>
              )}
              {lastSaved.entry.symptoms.length > 0 && (
                <p>
                  <span className="font-medium text-[#EBF1F5]">Symptoms:</span>{' '}
                  {lastSaved.entry.symptoms.join(', ')}
                </p>
              )}
              {lastSaved.entry.doctor_questions.length > 0 && (
                <p>
                  <span className="font-medium text-[#EBF1F5]">Doctor question captured:</span>{' '}
                  {lastSaved.entry.doctor_questions.map((q) => q.question).join(' · ')}
                </p>
              )}
            </div>
          )}

          {showJsonInspector && (
            <pre className="mt-4 overflow-x-auto rounded-xl border border-[#2A3D52] bg-[#141F2D] p-3.5 text-[11px] leading-relaxed text-[#D7E3EC] font-mono-num">
              {JSON.stringify(lastSaved.entry, null, 2)}
            </pre>
          )}
        </section>
      )}
    </div>
  );
};
