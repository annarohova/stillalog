import React, { useEffect, useState } from 'react';
import { FileText, Mic, SlidersHorizontal } from 'lucide-react';
import type {
  AppSettings,
  DoctorQuestion,
  LogEntry,
  MedScheduleItem,
  MergeSummary,
} from './types/schema';
import {
  clearAllLocalData,
  importJsonIntoState,
  loadState,
  saveState,
  triggerJsonDownload,
  type StillaLogState,
} from './core/storage/db';
import { buildDemoDataset } from './data/demoData';
import { LogView } from './components/LogView';
import { SetupView } from './components/SetupView';
import { ReportView } from './components/ReportView';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';

type TabKey = 'log' | 'setup' | 'report';

const ACTIVE_TAB_STORAGE_KEY = 'stillalog:v1:active_tab';

function readInitialTab(): TabKey {
  if (typeof window === 'undefined') return 'log';
  const hash = window.location.hash.replace(/^#/, '');
  if (hash === 'log' || hash === 'setup' || hash === 'report') {
    return hash;
  }
  try {
    const stored = window.sessionStorage.getItem(ACTIVE_TAB_STORAGE_KEY);
    if (stored === 'log' || stored === 'setup' || stored === 'report') {
      return stored;
    }
  } catch {
    // ignore storage errors
  }
  return 'log';
}

export default function App() {
  const [activeTab, setActiveTab] = useState<TabKey>(() => readInitialTab());
  const [state, setState] = useState<StillaLogState>(() => loadState());

  useEffect(() => {
    saveState(state);
  }, [state]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      window.sessionStorage.setItem(ACTIVE_TAB_STORAGE_KEY, activeTab);
    } catch {
      // ignore storage errors
    }
    const desiredHash = `#${activeTab}`;
    if (window.location.hash !== desiredHash) {
      window.history.replaceState(null, '', desiredHash);
    }
  }, [activeTab]);

  const handleAddEntry = (entry: LogEntry) => {
    setState((prev) => {
      const nextEntries = [entry, ...prev.entries].sort((a, b) => {
        if (a.event_date !== b.event_date) return b.event_date.localeCompare(a.event_date);
        return b.timestamp.localeCompare(a.timestamp);
      });
      // Promote any newly extracted doctor questions into standaloneQuestions for easy management
      const existingIds = new Set(prev.standaloneQuestions.map((q) => q.id));
      const newQuestions = entry.doctor_questions.filter((q) => !existingIds.has(q.id));
      return {
        ...prev,
        entries: nextEntries,
        standaloneQuestions: [...newQuestions, ...prev.standaloneQuestions],
      };
    });
  };

  const handleUpdateSettings = (nextSettings: AppSettings) => {
    setState((prev) => ({ ...prev, settings: nextSettings }));
  };

  const handleUpdateMedSchedule = (nextSchedule: MedScheduleItem[]) => {
    setState((prev) => ({ ...prev, medSchedule: nextSchedule }));
  };

  const handleUpdateStandaloneQuestions = (nextQuestions: DoctorQuestion[]) => {
    setState((prev) => ({ ...prev, standaloneQuestions: nextQuestions }));
  };

  const handleLoadDemoData = () => {
    const demo = buildDemoDataset();
    setState((prev) => ({
      ...prev,
      medSchedule: demo.medSchedule,
      entries: demo.entries,
      standaloneQuestions: demo.standaloneQuestions,
    }));
  };

  const handleExportJson = (): string => {
    return triggerJsonDownload(state);
  };

  const handleImportJson = (jsonText: string): MergeSummary => {
    const { nextState, summary } = importJsonIntoState(state, jsonText);
    setState(nextState);
    return summary;
  };

  const handleClearAllData = () => {
    const cleared = clearAllLocalData();
    setState(cleared);
  };

  return (
    <div className="min-h-screen bg-[#141F2D] text-[#EBF1F5]">
      {/* Top Bar (Desktop 3-zone contract: Brand — 3 Clean Nav Tabs — 1 Primary Action) */}
      <header className="no-print sticky top-0 z-30 border-b border-[#25364A] bg-[#141F2D]/92 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-8 px-4 sm:px-6">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('log')}
            className="font-display text-lg font-bold tracking-tight text-[#EBF1F5] whitespace-nowrap shrink-0"
          >
            StillaLog
          </button>

          {/* Zone 2: Desktop 3-Tab Navigation (clean typography with warm lantern-gold active underline) */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-7 text-sm font-medium"
          >
            {(
              [
                { key: 'log', label: 'Log' },
                { key: 'setup', label: 'Setup' },
                { key: 'report', label: 'Report' },
              ] as const
            ).map((tab) => {
              const active = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setActiveTab(tab.key)}
                  aria-current={active ? 'page' : undefined}
                  className={`relative py-4 whitespace-nowrap shrink-0 ${
                    active
                      ? 'font-semibold text-[#F5C954]'
                      : 'text-[#A8BCC9] hover:text-[#EBF1F5]'
                  }`}
                >
                  {tab.label}
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-0 bottom-0 h-0.5 bg-[#F5C954]"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Single Primary Action */}
          <div className="flex items-center shrink-0">
            <PWAInstallButton variant="compact" />
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="px-4 pt-6 sm:px-6 md:pt-8">
        {activeTab === 'log' && (
          <LogView
            entries={state.entries}
            medSchedule={state.medSchedule}
            settings={state.settings}
            onAddEntry={handleAddEntry}
            onUpdateSettings={handleUpdateSettings}
            onLoadDemoData={handleLoadDemoData}
          />
        )}

        {activeTab === 'setup' && (
          <SetupView
            settings={state.settings}
            medSchedule={state.medSchedule}
            entryCount={state.entries.length}
            questionCount={state.standaloneQuestions.filter((q) => !q.resolved).length}
            onUpdateSettings={handleUpdateSettings}
            onUpdateMedSchedule={handleUpdateMedSchedule}
            onLoadDemoData={handleLoadDemoData}
            onExportJson={handleExportJson}
            onImportJson={handleImportJson}
            onClearAllData={handleClearAllData}
          />
        )}

        {activeTab === 'report' && (
          <ReportView
            entries={state.entries}
            medSchedule={state.medSchedule}
            standaloneQuestions={state.standaloneQuestions}
            settings={state.settings}
            onUpdateSettings={handleUpdateSettings}
            onUpdateStandaloneQuestions={handleUpdateStandaloneQuestions}
            onLoadDemoData={handleLoadDemoData}
          />
        )}
      </main>

      {/* Quiet Non-Diagnostic EU MDR Footer */}
      <footer className="no-print mx-auto max-w-6xl px-4 pb-24 pt-6 text-center text-xs text-[#879EAE] sm:px-6 md:pb-10">
        Personligt besöksunderlag — inte en medicinteknisk produkt (ej diagnos, ej dosrekommendation). Local-first browser storage.
      </footer>

      {/* Mobile Fixed Bottom Tab Bar (Thumb Zone Ergonomics, <=15% total sticky height) */}
      <nav
        aria-label="Mobile navigation"
        className="no-print fixed bottom-0 left-0 right-0 z-40 border-t border-[#25364A] bg-[#141F2D]/95 backdrop-blur-md md:hidden pb-safe"
      >
        <div className="grid h-15 grid-cols-3 items-center">
          <button
            type="button"
            onClick={() => setActiveTab('log')}
            aria-current={activeTab === 'log' ? 'page' : undefined}
            className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
              activeTab === 'log' ? 'text-[#F5C954] font-semibold' : 'text-[#879EAE]'
            }`}
          >
            <Mic className="h-5 w-5" aria-hidden="true" />
            <span>Log</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('setup')}
            aria-current={activeTab === 'setup' ? 'page' : undefined}
            className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
              activeTab === 'setup' ? 'text-[#F5C954] font-semibold' : 'text-[#879EAE]'
            }`}
          >
            <SlidersHorizontal className="h-5 w-5" aria-hidden="true" />
            <span>Setup</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('report')}
            aria-current={activeTab === 'report' ? 'page' : undefined}
            className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
              activeTab === 'report' ? 'text-[#F5C954] font-semibold' : 'text-[#879EAE]'
            }`}
          >
            <FileText className="h-5 w-5" aria-hidden="true" />
            <span>Report</span>
          </button>
        </div>
      </nav>

      <OfflineIndicator />
    </div>
  );
}
