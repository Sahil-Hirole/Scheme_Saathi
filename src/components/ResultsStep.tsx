import { useState, type Dispatch, type SetStateAction } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  FileCheck2,
  Globe,
  HelpCircle,
  Info,
  Loader2,
  Printer,
  RefreshCw,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import type {
  BatchExplanationResponse,
  DocumentAnalysisResult,
  EligibilityVerdict,
  GroundedChatMessage,
  Language,
  LinkReachability,
  ProfileProvenanceMap,
  SchemeDefinition,
  SchemeEvaluation,
  StudentProfile,
  SuggestedOfficialUpdate,
  TrilingualText,
} from '../shared/types.ts';
import { PROFILE_FIELD_KEYS } from '../shared/types.ts';
import { formatProvenanceLabel } from '../shared/eligibility.ts';
import {
  CONFIDENCE_LABELS,
  FIELD_LABELS,
  FILE_STATUS_TEXT,
  formatFieldValue,
  formatVerifiedDate,
  RULE_STATUS_LABELS,
  UI_COPY,
} from '../i18n/translations.ts';
import { requestOfficialSchemeCheck, TrilingualApiError } from '../utils/apiClient.ts';
import {
  buildDeterministicSchemeReadAloudText,
  useSpeechSynthesis,
} from '../utils/useSpeech.ts';
import { ReadAloudControls } from './ReadAloudControls.tsx';
import { ApplicationReadinessCard } from './ApplicationReadinessCard.tsx';
import { WhatIfSimulator } from './WhatIfSimulator.tsx';
import { GroundedChatPanel } from './GroundedChatPanel.tsx';

interface ResultsStepProps {
  lang: Language;
  profile: StudentProfile;
  provenance: ProfileProvenanceMap;
  schemes: SchemeDefinition[];
  uploadedResults: DocumentAnalysisResult[];
  evaluations: SchemeEvaluation[];
  linkStatuses: Record<string, LinkReachability>;
  checkedDocsByScheme: Record<string, Record<string, boolean>>;
  onToggleSchemeDoc: (schemeId: string, docName: string) => void;
  aiBatch: BatchExplanationResponse | null;
  aiBatchLoading: boolean;
  aiBatchError: TrilingualText | null;
  onRetryAiBatch: () => void;
  onOpenPrintablePlan: () => void;
  onDownloadIcs: () => void;
  onEditProfile: () => void;
  onStartOver: () => void;
  chatMessages: GroundedChatMessage[];
  onChatMessagesChange: Dispatch<SetStateAction<GroundedChatMessage[]>>;
}

type FilterOption = 'all' | EligibilityVerdict;

interface OfficialCheckState {
  loading: boolean;
  data?: SuggestedOfficialUpdate;
  error?: TrilingualText;
}

export function ResultsStep({
  lang,
  profile,
  provenance,
  schemes,
  uploadedResults,
  evaluations,
  linkStatuses,
  checkedDocsByScheme,
  onToggleSchemeDoc,
  aiBatch,
  aiBatchLoading,
  aiBatchError,
  onRetryAiBatch,
  onOpenPrintablePlan,
  onDownloadIcs,
  onEditProfile,
  onStartOver,
  chatMessages,
  onChatMessagesChange,
}: ResultsStepProps) {
  const [activeFilter, setActiveFilter] = useState<FilterOption>('all');
  const [expandedDocs, setExpandedDocs] = useState<Record<string, boolean>>({});
  const [expandedAudit, setExpandedAudit] = useState<Record<string, boolean>>({});
  const [officialChecks, setOfficialChecks] = useState<Record<string, OfficialCheckState>>({});
  const tts = useSpeechSynthesis(lang);

  const counts = {
    all: evaluations.length,
    eligible: evaluations.filter((e) => e.verdict === 'eligible').length,
    possibly_eligible: evaluations.filter((e) => e.verdict === 'possibly_eligible').length,
    not_eligible: evaluations.filter((e) => e.verdict === 'not_eligible').length,
  };

  const actionableCount = counts.eligible + counts.possibly_eligible;

  const filtered =
    activeFilter === 'all'
      ? evaluations
      : evaluations.filter((e) => e.verdict === activeFilter);

  const handleCheckOfficialPage = async (schemeId: string) => {
    setOfficialChecks((prev) => ({
      ...prev,
      [schemeId]: { loading: true, data: prev[schemeId]?.data },
    }));

    try {
      const update = await requestOfficialSchemeCheck(schemeId);
      setOfficialChecks((prev) => ({
        ...prev,
        [schemeId]: { loading: false, data: update },
      }));
    } catch (err: unknown) {
      const message: TrilingualText =
        err instanceof TrilingualApiError
          ? err.trilingual
          : {
              en: 'Could not check the official page right now. Please retry.',
              hi: 'अभी आधिकारिक पेज की जांच नहीं हो सकी। कृपया पुनः प्रयास करें।',
              kn: 'ಈಗ ಅಧಿಕೃತ ಪುಟ ಪರಿಶೀಲಿಸಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ. ದಯವಿಟ್ಟು ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.',
            };
      setOfficialChecks((prev) => ({
        ...prev,
        [schemeId]: { loading: false, error: message },
      }));
    }
  };

  const toggleRequiredDocs = (schemeId: string) => {
    setExpandedDocs((prev) => ({ ...prev, [schemeId]: !prev[schemeId] }));
  };

  const toggleHowIDecided = (schemeId: string) => {
    setExpandedAudit((prev) => ({ ...prev, [schemeId]: !prev[schemeId] }));
  };

  const filterButtons: { key: FilterOption; label: string; count: number }[] = [
    { key: 'all', label: UI_COPY.results.filters.all[lang], count: counts.all },
    { key: 'eligible', label: UI_COPY.results.filters.eligible[lang], count: counts.eligible },
    {
      key: 'possibly_eligible',
      label: UI_COPY.results.filters.possibly_eligible[lang],
      count: counts.possibly_eligible,
    },
    {
      key: 'not_eligible',
      label: UI_COPY.results.filters.not_eligible[lang],
      count: counts.not_eligible,
    },
  ];

  const gateModelsUsed = Array.from(
    new Set(uploadedResults.map((r) => r.gateModel).filter(Boolean))
  );
  const extractionModelsUsed = Array.from(
    new Set(uploadedResults.map((r) => r.extractionModel).filter(Boolean))
  );

  return (
    <section
      aria-labelledby="results-step-heading"
      className="mx-auto max-w-5xl px-4 py-8 sm:px-8 sm:py-12"
    >
      {/* Mandatory Visible Guidance Disclaimer */}
      <div
        role="note"
        className="mb-6 flex items-start gap-2.5 rounded-xl border border-stone-300 bg-white p-4 text-xs sm:text-sm text-stone-800"
      >
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#1E3A8A]" aria-hidden="true" />
        <p className="font-semibold">{UI_COPY.results.guidanceNotice[lang]}</p>
      </div>

      {/* Header & Primary Result Actions */}
      <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-2xl">
          <h1
            id="results-step-heading"
            className="text-2xl font-bold tracking-tight text-stone-900 sm:text-4xl [text-wrap:balance]"
          >
            {UI_COPY.results.heading[lang]}
          </h1>
          <p className="mt-2.5 text-base leading-relaxed text-stone-600">
            {UI_COPY.results.subheading[lang]}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onOpenPrintablePlan}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#1E3A8A] px-4 py-2 text-xs sm:text-sm font-semibold text-white transition-colors hover:bg-[#172E6E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A] whitespace-nowrap"
          >
            <Printer className="h-4 w-4" aria-hidden="true" />
            <span>{UI_COPY.results.printablePlanBtn[lang]}</span>
          </button>

          <button
            type="button"
            disabled={actionableCount === 0}
            onClick={onDownloadIcs}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-stone-300 bg-white px-4 py-2 text-xs sm:text-sm font-semibold text-stone-800 transition-colors hover:bg-stone-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A] disabled:opacity-50 whitespace-nowrap"
          >
            <Calendar className="h-4 w-4 text-[#1E3A8A]" aria-hidden="true" />
            <span>{UI_COPY.results.downloadIcsBtn[lang]}</span>
          </button>

          <button
            type="button"
            onClick={onEditProfile}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-stone-300 bg-white px-4 py-2 text-xs sm:text-sm font-semibold text-stone-800 transition-colors hover:bg-stone-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A] whitespace-nowrap"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>{UI_COPY.results.editProfile[lang]}</span>
          </button>

          <button
            type="button"
            onClick={onStartOver}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-stone-300 bg-stone-100 px-4 py-2 text-xs sm:text-sm font-semibold text-stone-800 transition-colors hover:bg-stone-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A] whitespace-nowrap"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            <span>{UI_COPY.results.startOver[lang]}</span>
          </button>
        </div>
      </div>

      {/* Overall Plain-Language AI Overview Banner */}
      {aiBatchLoading && !aiBatch && (
        <div className="mt-6 flex items-center gap-2.5 rounded-xl border border-stone-200 bg-white p-4 text-xs sm:text-sm text-stone-600">
          <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[#1E3A8A]" aria-hidden="true" />
          <span>{UI_COPY.results.aiPlanLoading[lang]}</span>
        </div>
      )}

      {aiBatchError && !aiBatchLoading && (
        <div
          role="alert"
          className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50/80 p-4 text-xs sm:text-sm text-red-900"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" aria-hidden="true" />
            <span>{aiBatchError[lang]}</span>
          </div>
          <button
            type="button"
            onClick={onRetryAiBatch}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md border border-red-300 bg-white px-3 py-1.5 text-xs font-semibold text-red-800 hover:bg-red-50 whitespace-nowrap"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{UI_COPY.upload.retryFile[lang]}</span>
          </button>
        </div>
      )}

      {aiBatch?.overallSummary && (
        <div className="mt-6 rounded-xl border border-stone-200 bg-white p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <p className="flex-1 text-sm leading-relaxed text-stone-800">{aiBatch.overallSummary}</p>
            <ReadAloudControls
              id="results-overall-summary"
              text={aiBatch.overallSummary}
              lang={lang}
              activeId={tts.activeId}
              status={tts.status}
              onPlay={tts.play}
              onPause={tts.pause}
              onResume={tts.resume}
              onStop={tts.stop}
              surface="stone"
            />
          </div>
          {tts.unavailableNoticeForId === 'results-overall-summary' && (
            <p className="mt-2 text-xs font-medium text-stone-600">
              {UI_COPY.results.ttsUnavailableNote[lang]}
            </p>
          )}
        </div>
      )}

      {/* Application Readiness Summary & WhatsApp Plain-Text Copy */}
      <ApplicationReadinessCard
        lang={lang}
        evaluations={evaluations}
        checkedDocsByScheme={checkedDocsByScheme}
      />

      {/* Interactive Segmented Filter Controls */}
      <div
        role="group"
        aria-label={
          lang === 'hi'
            ? 'परिणाम फ़िल्टर'
            : lang === 'kn'
              ? 'ಫಲಿತಾಂಶ ಫಿಲ್ಟರ್'
              : 'Filter scheme results'
        }
        className="mt-6 flex flex-wrap items-center gap-1.5 rounded-xl border border-stone-200 bg-stone-100/90 p-1.5"
      >
        {filterButtons.map((fb) => {
          const isActive = activeFilter === fb.key;
          return (
            <button
              key={fb.key}
              type="button"
              onClick={() => setActiveFilter(fb.key)}
              aria-pressed={isActive}
              className={`min-h-[44px] rounded-lg px-3.5 sm:px-4 py-2 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A] ${
                isActive
                  ? 'bg-white text-stone-900 shadow-xs'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              <span>{fb.label}</span>{' '}
              <span className="font-mono-tabular text-xs text-stone-500">({fb.count})</span>
            </button>
          );
        })}
      </div>

      {/* Scheme Result Cards */}
      <div className="mt-6 space-y-6">
        {filtered.length === 0 ? (
          <div className="rounded-xl border border-stone-200 bg-white p-8 text-center text-sm text-stone-600">
            {UI_COPY.results.emptyFilter[lang]}
          </div>
        ) : (
          filtered.map(({ scheme, verdict, checks }) => {
            const checkState = officialChecks[scheme.id];
            const isActionable = verdict === 'eligible' || verdict === 'possibly_eligible';
            const isDocsOpen = Boolean(expandedDocs[scheme.id]);
            const isHowOpen = Boolean(expandedAudit[scheme.id]);
            const schemeAi = aiBatch?.schemes[scheme.id];
            const linkStatus = linkStatuses[scheme.id] ?? 'checking';
            const reqDocs = scheme.required_documents[lang];
            const canonicalReqDocs = scheme.required_documents.en;
            const schemeCheckedMap = checkedDocsByScheme[scheme.id] ?? {};
            const readyCount = canonicalReqDocs.filter((dKey) => Boolean(schemeCheckedMap[dKey])).length;
            const readyPercent =
              canonicalReqDocs.length > 0
                ? Math.round((readyCount / canonicalReqDocs.length) * 100)
                : 0;
            const schemeTtsId = `scheme-ai-${scheme.id}`;
            const deterministicSummaryText = buildDeterministicSchemeReadAloudText({
              schemeName: scheme.name[lang],
              verdictLabel: UI_COPY.results.verdicts[verdict][lang],
              description: scheme.description[lang],
              ruleSummaries: checks.map((c) => c.summaryText[lang]),
            });
            const schemeReadAloudText = schemeAi
              ? `${scheme.name[lang]}. ${schemeAi.explanation} ${schemeAi.nextSteps.join('. ')}`
              : deterministicSummaryText;

            return (
              <article
                key={scheme.id}
                className="rounded-xl border border-stone-200 bg-white p-5 sm:p-7"
              >
                {/* Verdict Kicker + Title */}
                <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold">
                      {verdict === 'eligible' && (
                        <>
                          <CheckCircle2
                            className="h-4 w-4 shrink-0 text-emerald-700"
                            aria-hidden="true"
                          />
                          <span className="text-emerald-800">
                            {UI_COPY.results.verdicts.eligible[lang]}
                          </span>
                        </>
                      )}
                      {verdict === 'possibly_eligible' && (
                        <>
                          <HelpCircle
                            className="h-4 w-4 shrink-0 text-amber-700"
                            aria-hidden="true"
                          />
                          <span className="text-amber-800">
                            {UI_COPY.results.verdicts.possibly_eligible[lang]}
                          </span>
                        </>
                      )}
                      {verdict === 'not_eligible' && (
                        <>
                          <XCircle className="h-4 w-4 shrink-0 text-stone-500" aria-hidden="true" />
                          <span className="text-stone-600">
                            {UI_COPY.results.verdicts.not_eligible[lang]}
                          </span>
                        </>
                      )}
                    </div>

                    <h2 className="mt-1.5 text-lg sm:text-xl font-bold text-stone-900">
                      {scheme.name[lang]}
                    </h2>
                  </div>

                  {/* Benefit Highlight */}
                  <div className="sm:text-right sm:max-w-xs shrink-0">
                    <p className="text-sm font-semibold text-[#1E3A8A] tabular-nums">
                      {scheme.benefit[lang]}
                    </p>
                  </div>
                </div>

                {/* Unboxed Metadata Line: Ministry · Rules last verified · Deadline */}
                <div className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-stone-500">
                  <span>{scheme.ministry[lang]}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-medium text-stone-600">
                    {UI_COPY.results.lastVerifiedPrefix[lang]}{' '}
                    <time dateTime={scheme.last_verified} className="font-mono-tabular">
                      {formatVerifiedDate(scheme.last_verified, lang)}
                    </time>
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-medium text-stone-600">
                    {UI_COPY.results.deadlinePrefix[lang]}{' '}
                    <time dateTime={scheme.application_deadline} className="font-mono-tabular">
                      {formatVerifiedDate(scheme.application_deadline, lang)}
                    </time>
                  </span>
                </div>

                <p className="mt-3 text-sm leading-relaxed text-stone-700">
                  {scheme.description[lang]}
                </p>

                {/* Structured 5-Column Deterministic Rule Evidence Breakdown */}
                <div className="mt-5 border-t border-stone-200 pt-4">
                  <div className="hidden sm:grid sm:grid-cols-12 gap-3 pb-2 text-xs font-semibold text-stone-500 border-b border-stone-200">
                    <div className="col-span-3">{UI_COPY.results.ruleTableHeaders.rule[lang]}</div>
                    <div className="col-span-2">
                      {UI_COPY.results.ruleTableHeaders.required[lang]}
                    </div>
                    <div className="col-span-2">
                      {UI_COPY.results.ruleTableHeaders.student[lang]}
                    </div>
                    <div className="col-span-2">
                      {UI_COPY.results.ruleTableHeaders.status[lang]}
                    </div>
                    <div className="col-span-3">
                      {UI_COPY.results.ruleTableHeaders.source[lang]}
                    </div>
                  </div>

                  <div className="divide-y divide-stone-100">
                    {checks.map((chk) => {
                      const sourceLabel = formatProvenanceLabel(chk.provenance)[lang];
                      return (
                        <div
                          key={chk.field}
                          className="grid grid-cols-1 gap-1.5 py-3 text-xs sm:grid-cols-12 sm:items-center sm:gap-3"
                        >
                          <div className="sm:col-span-3 font-semibold text-stone-900">
                            {chk.ruleLabel[lang]}
                          </div>

                          <div className="sm:col-span-2 font-mono-tabular text-stone-700">
                            <span className="sm:hidden text-stone-500">
                              {UI_COPY.results.ruleTableHeaders.required[lang]}:{' '}
                            </span>
                            {chk.ruleValueText[lang]}
                          </div>

                          <div className="sm:col-span-2 font-mono-tabular text-stone-800">
                            <span className="sm:hidden text-stone-500">
                              {UI_COPY.results.ruleTableHeaders.student[lang]}:{' '}
                            </span>
                            {chk.studentValueText[lang]}
                          </div>

                          <div className="sm:col-span-2 flex items-center gap-1.5 font-semibold">
                            {chk.status === 'pass' && (
                              <>
                                <CheckCircle2
                                  className="h-4 w-4 shrink-0 text-emerald-700"
                                  aria-hidden="true"
                                />
                                <span className="text-emerald-800">
                                  {RULE_STATUS_LABELS.pass[lang]}
                                </span>
                              </>
                            )}
                            {chk.status === 'unknown' && (
                              <>
                                <HelpCircle
                                  className="h-4 w-4 shrink-0 text-amber-700"
                                  aria-hidden="true"
                                />
                                <span className="text-amber-800">
                                  {RULE_STATUS_LABELS.unknown[lang]}
                                </span>
                              </>
                            )}
                            {chk.status === 'fail' && (
                              <>
                                <XCircle
                                  className="h-4 w-4 shrink-0 text-red-700"
                                  aria-hidden="true"
                                />
                                <span className="text-red-800">
                                  {RULE_STATUS_LABELS.fail[lang]}
                                </span>
                              </>
                            )}
                          </div>

                          <div className="sm:col-span-3 text-stone-600 break-words">
                            <span className="sm:hidden text-stone-500">
                              {UI_COPY.results.ruleTableHeaders.source[lang]}:{' '}
                            </span>
                            {sourceLabel}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Gemini Plain-Language Explanation & Action Plan (Grounded in rule results + schemes.json) */}
                <div className="mt-4 border-t border-stone-200 pt-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-xs sm:text-sm font-semibold text-stone-900">
                      {UI_COPY.results.aiPlanTitle[lang]}
                    </h3>

                    {(schemeAi || !aiBatchLoading) && (
                      <ReadAloudControls
                        id={schemeTtsId}
                        text={schemeReadAloudText}
                        lang={lang}
                        activeId={tts.activeId}
                        status={tts.status}
                        onPlay={tts.play}
                        onPause={tts.pause}
                        onResume={tts.resume}
                        onStop={tts.stop}
                        surface="stone"
                      />
                    )}
                  </div>

                  {schemeAi ? (
                    <div className="mt-1.5 text-xs sm:text-sm leading-relaxed text-stone-700">
                      <p>{schemeAi.explanation}</p>
                      {schemeAi.nextSteps.length > 0 && (
                        <ol className="mt-2 list-decimal space-y-1 pl-5 text-stone-800">
                          {schemeAi.nextSteps.map((stepStr, idx) => (
                            <li key={idx}>{stepStr}</li>
                          ))}
                        </ol>
                      )}
                      {tts.unavailableNoticeForId === schemeTtsId && (
                        <p className="mt-2 text-xs font-medium text-stone-600">
                          {UI_COPY.results.ttsUnavailableNote[lang]}
                        </p>
                      )}
                    </div>
                  ) : aiBatchLoading ? (
                    <p className="mt-1.5 flex items-center gap-2 text-xs text-stone-500">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      <span>{UI_COPY.results.aiPlanLoading[lang]}</span>
                    </p>
                  ) : (
                    <div className="mt-1.5 text-xs sm:text-sm leading-relaxed text-stone-700">
                      <p>
                        {UI_COPY.results.verdicts[verdict][lang]} —{' '}
                        {checks.map((c) => c.summaryText[lang]).join(' · ')}
                      </p>
                      {tts.unavailableNoticeForId === schemeTtsId && (
                        <p className="mt-2 text-xs font-medium text-stone-600">
                          {UI_COPY.results.ttsUnavailableNote[lang]}
                        </p>
                      )}
                    </div>
                  )}
                </div>

                {/* Actionable Scheme Interactive Document Checklist (In-memory only) */}
                {isActionable && (
                  <div className="mt-4 border-t border-stone-200 pt-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h4 className="text-xs sm:text-sm font-semibold text-stone-900">
                        {UI_COPY.results.documentsToggleShow[lang]}
                      </h4>
                      <span className="font-mono-tabular text-xs font-semibold text-[#1E3A8A]">
                        {readyCount} / {reqDocs.length} {UI_COPY.results.readyLabel[lang]}
                      </span>
                    </div>
                    <div
                      role="progressbar"
                      aria-valuenow={readyPercent}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-label={`${scheme.name[lang]} — ${UI_COPY.results.documentsToggleShow[lang]}`}
                      className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-stone-200"
                    >
                      <div
                        className="h-full rounded-full bg-[#1E3A8A] transition-all duration-200"
                        style={{ width: `${readyPercent}%` }}
                      />
                    </div>
                    <ul className="mt-3 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                      {reqDocs.map((docName, dIdx) => {
                        const cbId = `scheme-${scheme.id}-doc-${dIdx}`;
                        const docKey = canonicalReqDocs[dIdx] ?? docName;
                        const checked = Boolean(schemeCheckedMap[docKey]);
                        return (
                          <li key={docKey}>
                            <label
                              htmlFor={cbId}
                              className="flex min-h-[44px] cursor-pointer items-center gap-2.5 rounded-lg border border-stone-200 bg-[#FAF8F5] px-3 py-2 text-xs sm:text-sm transition-colors hover:bg-stone-100"
                            >
                              <input
                                id={cbId}
                                type="checkbox"
                                checked={checked}
                                onChange={() => onToggleSchemeDoc(scheme.id, docKey)}
                                className="h-4 w-4 shrink-0 rounded border-stone-300 text-[#1E3A8A] focus:ring-[#1E3A8A]"
                              />
                              <span
                                className={
                                  checked
                                    ? 'line-through text-stone-500'
                                    : 'font-medium text-stone-800'
                                }
                              >
                                {docName}
                              </span>
                            </label>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}

                {/* Suggested Official Page Update (strictly informational, labeled "Suggested update, not verified") */}
                {checkState?.error && (
                  <div
                    role="alert"
                    className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50/70 p-4 text-xs sm:text-sm text-red-900"
                  >
                    <div className="flex items-start gap-2.5">
                      <AlertCircle
                        className="mt-0.5 h-4 w-4 shrink-0 text-red-700"
                        aria-hidden="true"
                      />
                      <span>{checkState.error[lang]}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCheckOfficialPage(scheme.id)}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md border border-red-300 bg-white px-3 py-1.5 text-xs font-semibold text-red-800 hover:bg-red-50 whitespace-nowrap"
                    >
                      <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{UI_COPY.upload.retryFile[lang]}</span>
                    </button>
                  </div>
                )}

                {checkState?.data && (
                  <div className="mt-4 rounded-lg border border-amber-300 bg-amber-50/60 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-amber-900">
                      <span className="inline-flex items-center gap-1.5">
                        <AlertCircle className="h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
                        <span>{UI_COPY.results.suggestedBadge[lang]}</span>
                      </span>
                      <span className="font-mono-tabular text-[11px] font-normal text-amber-800">
                        {checkState.data.modelUsed}
                      </span>
                    </div>

                    <dl className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs sm:text-sm">
                      <div>
                        <dt className="text-stone-500">{UI_COPY.results.statusLabel[lang]}</dt>
                        <dd className="mt-0.5 font-semibold text-stone-900">
                          {checkState.data.applicationStatus[lang]}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-stone-500">{UI_COPY.results.deadlineLabel[lang]}</dt>
                        <dd className="mt-0.5 font-semibold text-stone-900 font-mono-tabular">
                          {checkState.data.deadlineText[lang]}
                        </dd>
                      </div>
                    </dl>

                    <p className="mt-2.5 text-xs sm:text-sm leading-relaxed text-stone-700">
                      {checkState.data.summary[lang]}
                    </p>
                    {checkState.data.groundingSources &&
                      checkState.data.groundingSources.length > 0 && (
                        <div className="mt-2.5 border-t border-stone-200/80 pt-2">
                          <p className="text-xs font-semibold text-stone-700">
                            {UI_COPY.chat.webSearchSourcesHeading[lang]}:
                          </p>
                          <ul className="mt-1 space-y-1">
                            {checkState.data.groundingSources.map((src) => (
                              <li key={src.uri}>
                                <a
                                  href={src.uri}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#1E3A8A] underline underline-offset-4 hover:text-[#172E6E] break-all"
                                >
                                  <span>{src.title}</span>
                                  <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                                </a>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    <p className="mt-2 text-xs text-stone-500">
                      {UI_COPY.results.suggestedDisclaimer[lang]}
                    </p>
                  </div>
                )}

                {/* Collapsible "How I decided" Transparency Panel */}
                {isHowOpen && (
                  <div className="mt-4 space-y-4 border-t border-stone-200 bg-[#FAF8F5] p-4 sm:p-5 rounded-lg text-xs sm:text-sm">
                    {/* 1. Gate Output */}
                    <div>
                      <h4 className="font-bold text-stone-900">
                        {UI_COPY.results.howIDecidedSections.gate[lang]}
                      </h4>
                      {uploadedResults.length === 0 ? (
                        <p className="mt-1 text-stone-600">
                          {UI_COPY.results.howIDecidedSections.noDocsManual[lang]}
                        </p>
                      ) : (
                        <ul className="mt-1.5 space-y-1.5 text-stone-700">
                          {uploadedResults.map((doc) => (
                            <li key={doc.fileId}>
                              <span className="font-semibold text-stone-900">{doc.fileName}</span>
                              {' · '}
                              <span>{FILE_STATUS_TEXT[doc.status][lang]}</span>
                              {doc.documentTypeLabel && (
                                <>
                                  {' · '}
                                  <span>{doc.documentTypeLabel[lang]}</span>
                                </>
                              )}
                              {doc.message && (
                                <>
                                  {' — '}
                                  <span>{doc.message[lang]}</span>
                                </>
                              )}
                              {doc.gateModel && (
                                <span className="font-mono-tabular text-xs text-stone-500">
                                  {' '}
                                  [{doc.gateModel}]
                                </span>
                              )}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>

                    {/* 2. Extracted Fields & Confidence */}
                    <div className="border-t border-stone-200 pt-3">
                      <h4 className="font-bold text-stone-900">
                        {UI_COPY.results.howIDecidedSections.extracted[lang]}
                      </h4>
                      {uploadedResults.filter((d) => d.status === 'done' && d.fields).length > 0 ? (
                        <div className="mt-1.5 space-y-2.5">
                          {uploadedResults
                            .filter((d) => d.status === 'done' && d.fields)
                            .map((doc) => (
                              <div key={doc.fileId}>
                                <p className="font-semibold text-stone-800">
                                  {doc.fileName}{' '}
                                  {doc.extractionModel && (
                                    <span className="font-mono-tabular text-xs font-normal text-stone-500">
                                      [{doc.extractionModel}]
                                    </span>
                                  )}
                                </p>
                                <ul className="mt-1 grid grid-cols-1 gap-1 sm:grid-cols-2 text-xs text-stone-700">
                                  {PROFILE_FIELD_KEYS.map((fieldKey) => {
                                    const rawVal = doc.fields![fieldKey];
                                    const conf = doc.confidences?.[fieldKey] ?? 'none';
                                    const displayVal =
                                      rawVal === 'not_present'
                                        ? CONFIDENCE_LABELS.none[lang]
                                        : formatFieldValue(fieldKey, rawVal, lang);
                                    return (
                                      <li key={fieldKey}>
                                        <span className="font-medium text-stone-900">
                                          {FIELD_LABELS[fieldKey][lang]}:
                                        </span>{' '}
                                        <span className="font-mono-tabular">{displayVal}</span> (
                                        {CONFIDENCE_LABELS[conf][lang]})
                                      </li>
                                    );
                                  })}
                                </ul>
                              </div>
                            ))}
                        </div>
                      ) : (
                        <p className="mt-1 text-stone-600">
                          {UI_COPY.results.howIDecidedSections.noDocsManual[lang]}
                        </p>
                      )}

                      {/* Final Active Profile Values Used */}
                      <p className="mt-2 text-xs text-stone-600">
                        {PROFILE_FIELD_KEYS.map(
                          (k) =>
                            `${FIELD_LABELS[k][lang]}: ${formatFieldValue(k, profile[k], lang)} (${formatProvenanceLabel(provenance[k])[lang]})`
                        ).join(' · ')}
                      </p>
                    </div>

                    {/* 3. Deterministic Rules Applied */}
                    <div className="border-t border-stone-200 pt-3">
                      <h4 className="font-bold text-stone-900">
                        {UI_COPY.results.howIDecidedSections.rules[lang]}
                      </h4>
                      <ul className="mt-1.5 space-y-1 text-stone-700">
                        {checks.map((chk) => (
                          <li key={chk.field}>
                            <span className="font-medium text-stone-900">
                              {chk.ruleLabel[lang]}
                            </span>{' '}
                            ({chk.ruleValueText[lang]}) → {chk.studentValueText[lang]} :{' '}
                            <span className="font-semibold">
                              {RULE_STATUS_LABELS[chk.status][lang]}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    {/* 4. Models Per Step */}
                    <div className="border-t border-stone-200 pt-3">
                      <h4 className="font-bold text-stone-900">
                        {UI_COPY.results.howIDecidedSections.models[lang]}
                      </h4>
                      <ul className="mt-1.5 space-y-1 font-mono-tabular text-xs text-stone-700">
                        <li>
                          Document Gate:{' '}
                          {gateModelsUsed.length > 0 ? gateModelsUsed.join(', ') : 'N/A (manual)'}
                        </li>
                        <li>
                          Field Extraction:{' '}
                          {extractionModelsUsed.length > 0
                            ? extractionModelsUsed.join(', ')
                            : 'N/A (manual)'}
                        </li>
                        <li>
                          Eligibility Rules Engine: Deterministic code (src/shared/eligibility.ts +
                          schemes.json — Gemini never decides eligibility)
                        </li>
                        <li>
                          Plain-Language Explanation:{' '}
                          {aiBatch?.modelUsed ?? (aiBatchLoading ? 'Running…' : 'Pending')}
                        </li>
                        {checkState?.data?.modelUsed && (
                          <li>Official Page Check: {checkState.data.modelUsed}</li>
                        )}
                      </ul>
                    </div>
                  </div>
                )}

                {/* Required Documents Disclosure for Not Eligible cards */}
                {!isActionable && isDocsOpen && (
                  <div className="mt-4 border-t border-stone-200 pt-4">
                    <ul className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 text-xs sm:text-sm text-stone-700 list-disc pl-5">
                      {scheme.required_documents[lang].map((docName) => (
                        <li key={docName}>{docName}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Card Footer: Official Portal Link + Neutral Availability Note + Check Official Page + Disclosures */}
                <div className="mt-5 flex flex-col gap-3 border-t border-stone-200 pt-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
                  <div className="flex flex-wrap items-center gap-3">
                    <a
                      href={scheme.source_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#1E3A8A] px-4 py-2 text-xs sm:text-sm font-semibold text-white transition-colors hover:bg-[#172E6E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A] whitespace-nowrap"
                    >
                      <span>{UI_COPY.results.officialLink[lang]}</span>
                      <ExternalLink className="h-4 w-4" aria-hidden="true" />
                    </a>

                    {linkStatus === 'unavailable' && (
                      <span
                        role="status"
                        className="inline-flex items-center gap-1.5 rounded-md border border-stone-200 bg-stone-50 px-2.5 py-1.5 text-xs font-medium text-stone-600"
                      >
                        <Info className="h-4 w-4 shrink-0 text-stone-500" aria-hidden="true" />
                        <span>{UI_COPY.results.linkUnavailableNote[lang]}</span>
                      </span>
                    )}

                    {linkStatus === 'checking' && (
                      <span role="status" className="text-xs text-stone-500">
                        {UI_COPY.results.linkCheckingNote[lang]}
                      </span>
                    )}

                    <button
                      type="button"
                      disabled={checkState?.loading}
                      onClick={() => handleCheckOfficialPage(scheme.id)}
                      aria-label={`${UI_COPY.results.checkOfficialBtn[lang]} — ${scheme.name[lang]}`}
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-stone-300 bg-stone-50 px-4 py-2 text-xs sm:text-sm font-semibold text-stone-800 transition-colors hover:bg-stone-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A] disabled:opacity-60 whitespace-nowrap"
                    >
                      {checkState?.loading ? (
                        <>
                          <Loader2
                            className="h-4 w-4 animate-spin text-[#1E3A8A]"
                            aria-hidden="true"
                          />
                          <span>{UI_COPY.results.checkingOfficialBtn[lang]}</span>
                        </>
                      ) : (
                        <>
                          <Globe className="h-4 w-4 text-[#1E3A8A]" aria-hidden="true" />
                          <span>
                            {checkState?.data
                              ? UI_COPY.results.recheckOfficialBtn[lang]
                              : UI_COPY.results.checkOfficialBtn[lang]}
                          </span>
                        </>
                      )}
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      aria-expanded={isHowOpen}
                      onClick={() => toggleHowIDecided(scheme.id)}
                      aria-label={`${UI_COPY.results.howIDecidedBtn[lang]} — ${scheme.name[lang]}`}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-stone-200 px-3 py-2 text-xs sm:text-sm font-semibold text-stone-700 transition-colors hover:bg-stone-50 hover:text-stone-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A] whitespace-nowrap"
                    >
                      <FileCheck2 className="h-4 w-4 text-[#1E3A8A]" aria-hidden="true" />
                      <span>{UI_COPY.results.howIDecidedBtn[lang]}</span>
                      {isHowOpen ? (
                        <ChevronUp className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <ChevronDown className="h-4 w-4" aria-hidden="true" />
                      )}
                    </button>

                    {!isActionable && (
                      <button
                        type="button"
                        aria-expanded={isDocsOpen}
                        onClick={() => toggleRequiredDocs(scheme.id)}
                        className="inline-flex min-h-[44px] items-center gap-1.5 px-2 text-xs sm:text-sm font-medium text-stone-600 hover:text-stone-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A] whitespace-nowrap"
                      >
                        <span>{UI_COPY.results.documentsToggleShow[lang]}</span>
                        {isDocsOpen ? (
                          <ChevronUp className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <ChevronDown className="h-4 w-4" aria-hidden="true" />
                        )}
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })
        )}
      </div>

      {/* Deterministic What-If Simulator */}
      <WhatIfSimulator
        lang={lang}
        profile={profile}
        provenance={provenance}
        schemes={schemes}
      />

      {/* Grounded Q&A Chat ("Ask about my results") */}
      <GroundedChatPanel
        lang={lang}
        profile={profile}
        provenance={provenance}
        schemeUrls={schemes.map((s) => s.source_url)}
        messages={chatMessages}
        onMessagesChange={onChatMessagesChange}
        hasConfirmedProfile={true}
      />
    </section>
  );
}
