import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Info,
  Loader2,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import type {
  CategoryValue,
  CourseLevelValue,
  DisabilityValue,
  EligibilityVerdict,
  GenderValue,
  Language,
  ProfileProvenanceMap,
  SchemeDefinition,
  StudentProfile,
  TrilingualText,
} from '../shared/types.ts';
import { MAX_INCOME_INCLUSIVE } from '../shared/validation.ts';
import { compareEligibilitySimulations } from '../shared/eligibility.ts';
import {
  CATEGORY_OPTIONS,
  COURSE_LEVEL_OPTIONS,
  DISABILITY_OPTIONS,
  FIELD_LABELS,
  GENDER_OPTIONS,
  UI_COPY,
} from '../i18n/translations.ts';
import { requestWhatIfExplanation, TrilingualApiError } from '../utils/apiClient.ts';
import { useSpeechSynthesis } from '../utils/useSpeech.ts';
import { ReadAloudControls } from './ReadAloudControls.tsx';

interface WhatIfSimulatorProps {
  lang: Language;
  profile: StudentProfile;
  provenance: ProfileProvenanceMap;
  schemes: SchemeDefinition[];
}

function verdictBadgeClass(verdict: EligibilityVerdict): string {
  if (verdict === 'eligible') return 'text-emerald-800 bg-emerald-50 border-emerald-200';
  if (verdict === 'possibly_eligible') return 'text-amber-800 bg-amber-50 border-amber-200';
  return 'text-stone-600 bg-stone-100 border-stone-200';
}

export function WhatIfSimulator({
  lang,
  profile,
  provenance,
  schemes,
}: WhatIfSimulatorProps) {
  const [simProfile, setSimProfile] = useState<StudentProfile>(profile);
  const [incomeError, setIncomeError] = useState<string | null>(null);
  const [percentageError, setPercentageError] = useState<string | null>(null);
  const [aiExplanation, setAiExplanation] = useState<{
    text: string;
    modelUsed: string;
  } | null>(null);
  const [isExplaining, setIsExplaining] = useState(false);
  const [explainError, setExplainError] = useState<TrilingualText | null>(null);

  const tts = useSpeechSynthesis(lang);

  // Sync simulator baseline whenever the confirmed student profile updates
  useEffect(() => {
    setSimProfile(profile);
    setIncomeError(null);
    setPercentageError(null);
    setAiExplanation(null);
    setExplainError(null);
  }, [profile]);

  // Clear stale AI explanation whenever simulated fields or language change
  useEffect(() => {
    setAiExplanation(null);
    setExplainError(null);
  }, [simProfile, lang]);

  const simulation = useMemo(
    () => compareEligibilitySimulations(profile, simProfile, schemes, provenance),
    [profile, simProfile, schemes, provenance]
  );

  const changedSchemes = useMemo(
    () => simulation.diffs.filter((d) => d.changed),
    [simulation.diffs]
  );

  const simCounts = useMemo(
    () => ({
      eligible: simulation.simulatedEvaluations.filter((e) => e.verdict === 'eligible').length,
      possibly_eligible: simulation.simulatedEvaluations.filter(
        (e) => e.verdict === 'possibly_eligible'
      ).length,
      not_eligible: simulation.simulatedEvaluations.filter((e) => e.verdict === 'not_eligible')
        .length,
    }),
    [simulation.simulatedEvaluations]
  );

  const hasAnyChange = simulation.changedProfileFields.length > 0;

  const handleReset = () => {
    tts.stop();
    setSimProfile(profile);
    setIncomeError(null);
    setPercentageError(null);
    setAiExplanation(null);
    setExplainError(null);
  };

  const handleSimIncomeChange = (raw: string) => {
    const trimmed = raw.trim();
    if (trimmed === '') {
      setIncomeError(null);
      setSimProfile((prev) => ({ ...prev, income: 'unknown' }));
      return;
    }
    const num = Number(trimmed);
    if (!Number.isFinite(num) || num < 0 || num > MAX_INCOME_INCLUSIVE) {
      setIncomeError(
        lang === 'hi'
          ? 'आय 0 से ₹10,00,00,000 के बीच होनी चाहिए।'
          : lang === 'kn'
            ? 'ಆದಾಯ 0 ರಿಂದ ₹10,00,00,000 ಒಳಗಿರಬೇಕು.'
            : 'Income must be between 0 and ₹10,00,00,000.'
      );
      return;
    }
    setIncomeError(null);
    setSimProfile((prev) => ({ ...prev, income: Math.round(num) }));
  };

  const handleSimPercentageChange = (raw: string) => {
    const trimmed = raw.trim();
    if (trimmed === '') {
      setPercentageError(null);
      setSimProfile((prev) => ({ ...prev, percentage: 'unknown' }));
      return;
    }
    const num = Number(trimmed);
    if (!Number.isFinite(num) || num < 0 || num > 100) {
      setPercentageError(
        lang === 'hi'
          ? 'प्रतिशत 0 से 100 के बीच होना चाहिए।'
          : lang === 'kn'
            ? 'ಶೇಕಡಾವಾರು 0 ರಿಂದ 100 ಒಳಗಿರಬೇಕು.'
            : 'Percentage must be between 0 and 100.'
      );
      return;
    }
    setPercentageError(null);
    setSimProfile((prev) => ({ ...prev, percentage: Math.round(num * 100) / 100 }));
  };

  const handleExplainChanges = async () => {
    if (!hasAnyChange || isExplaining || incomeError || percentageError) return;
    setIsExplaining(true);
    setExplainError(null);

    try {
      const resp = await requestWhatIfExplanation({
        lang,
        baselineProfile: profile,
        simulatedProfile: simProfile,
      });
      setAiExplanation({ text: resp.explanation, modelUsed: resp.modelUsed });
    } catch (err: unknown) {
      const msg: TrilingualText =
        err instanceof TrilingualApiError
          ? err.trilingual
          : {
              en: 'Could not explain the simulation changes right now. Please click Retry.',
              hi: 'अभी सिम्युलेशन बदलावों की व्याख्या नहीं हो सकी। कृपया पुनः प्रयास करें।',
              kn: 'ಈಗ ಸಿಮ್ಯುಲೇಟರ್ ಬದಲಾವಣೆಗಳನ್ನು ವಿವರಿಸಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ. ದಯವಿಟ್ಟು ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.',
            };
      setExplainError(msg);
    } finally {
      setIsExplaining(false);
    }
  };

  const ttsId = 'whatif-explanation';

  return (
    <section
      id="whatif-simulator-section"
      aria-labelledby="whatif-simulator-heading"
      className="mt-10 rounded-xl border border-stone-200 bg-white p-5 sm:p-7"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-3">
          <SlidersHorizontal
            className="mt-1 h-5 w-5 shrink-0 text-[#1E3A8A]"
            aria-hidden="true"
          />
          <div>
            <h2
              id="whatif-simulator-heading"
              className="text-lg sm:text-xl font-bold text-stone-900"
            >
              {UI_COPY.whatIf.heading[lang]}
            </h2>
            <p className="mt-1 text-xs sm:text-sm leading-relaxed text-stone-600">
              {UI_COPY.whatIf.subheading[lang]}
            </p>
          </div>
        </div>

        <button
          type="button"
          disabled={!hasAnyChange && !incomeError && !percentageError}
          onClick={handleReset}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-stone-300 bg-stone-50 px-4 py-2 text-xs sm:text-sm font-semibold text-stone-800 transition-colors hover:bg-stone-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A] disabled:opacity-50 whitespace-nowrap shrink-0"
        >
          <RotateCcw className="h-4 w-4" aria-hidden="true" />
          <span>{UI_COPY.whatIf.resetBtn[lang]}</span>
        </button>
      </div>

      {/* Mandatory Simulation Notice */}
      <div
        role="note"
        className="mt-4 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50/60 px-4 py-2.5 text-xs sm:text-sm font-semibold text-[#1E3A8A]"
      >
        <Info className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>{UI_COPY.whatIf.bannerNotice[lang]}</span>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: 6 Editable Simulation Controls */}
        <div className="lg:col-span-5 space-y-4 rounded-lg border border-stone-200 bg-[#FAF8F5] p-4 sm:p-5">
          <div>
            <label
              htmlFor="whatif-income"
              className="block text-xs font-semibold text-stone-800"
            >
              {FIELD_LABELS.income[lang]}
            </label>
            <input
              id="whatif-income"
              type="number"
              inputMode="numeric"
              min={0}
              max={MAX_INCOME_INCLUSIVE}
              value={simProfile.income === 'unknown' ? '' : simProfile.income}
              placeholder={UI_COPY.review.unknownOption[lang]}
              onChange={(e) => handleSimIncomeChange(e.target.value)}
              className="mt-1.5 min-h-[44px] w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm font-mono-tabular text-stone-900 focus:border-[#1E3A8A] focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/20"
            />
            {incomeError && (
              <p role="alert" className="mt-1 text-xs font-medium text-red-700">
                {incomeError}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="whatif-percentage"
              className="block text-xs font-semibold text-stone-800"
            >
              {FIELD_LABELS.percentage[lang]}
            </label>
            <input
              id="whatif-percentage"
              type="number"
              inputMode="decimal"
              step="0.01"
              min={0}
              max={100}
              value={simProfile.percentage === 'unknown' ? '' : simProfile.percentage}
              placeholder={UI_COPY.review.unknownOption[lang]}
              onChange={(e) => handleSimPercentageChange(e.target.value)}
              className="mt-1.5 min-h-[44px] w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm font-mono-tabular text-stone-900 focus:border-[#1E3A8A] focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/20"
            />
            {percentageError && (
              <p role="alert" className="mt-1 text-xs font-medium text-red-700">
                {percentageError}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="whatif-category"
              className="block text-xs font-semibold text-stone-800"
            >
              {FIELD_LABELS.category[lang]}
            </label>
            <select
              id="whatif-category"
              value={simProfile.category}
              onChange={(e) =>
                setSimProfile((prev) => ({
                  ...prev,
                  category: e.target.value as CategoryValue | 'unknown',
                }))
              }
              className="mt-1.5 min-h-[44px] w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 focus:border-[#1E3A8A] focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/20"
            >
              <option value="unknown">{UI_COPY.review.unknownOption[lang]}</option>
              {CATEGORY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt[lang]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="whatif-course"
              className="block text-xs font-semibold text-stone-800"
            >
              {FIELD_LABELS.course_level[lang]}
            </label>
            <select
              id="whatif-course"
              value={simProfile.course_level}
              onChange={(e) =>
                setSimProfile((prev) => ({
                  ...prev,
                  course_level: e.target.value as CourseLevelValue | 'unknown',
                }))
              }
              className="mt-1.5 min-h-[44px] w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 focus:border-[#1E3A8A] focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/20"
            >
              <option value="unknown">{UI_COPY.review.unknownOption[lang]}</option>
              {COURSE_LEVEL_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt[lang]}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="whatif-gender"
                className="block text-xs font-semibold text-stone-800"
              >
                {FIELD_LABELS.gender[lang]}
              </label>
              <select
                id="whatif-gender"
                value={simProfile.gender}
                onChange={(e) =>
                  setSimProfile((prev) => ({
                    ...prev,
                    gender: e.target.value as GenderValue | 'unknown',
                  }))
                }
                className="mt-1.5 min-h-[44px] w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 focus:border-[#1E3A8A] focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/20"
              >
                <option value="unknown">{UI_COPY.review.unknownOption[lang]}</option>
                {GENDER_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt[lang]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="whatif-disability"
                className="block text-xs font-semibold text-stone-800"
              >
                {FIELD_LABELS.disability[lang]}
              </label>
              <select
                id="whatif-disability"
                value={simProfile.disability}
                onChange={(e) =>
                  setSimProfile((prev) => ({
                    ...prev,
                    disability: e.target.value as DisabilityValue | 'unknown',
                  }))
                }
                className="mt-1.5 min-h-[44px] w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 focus:border-[#1E3A8A] focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/20"
              >
                <option value="unknown">{UI_COPY.review.unknownOption[lang]}</option>
                {DISABILITY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt[lang]}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Right: Instant Deterministic Diffs + Optional Gemini Explanation */}
        <div className="lg:col-span-7 flex flex-col justify-between gap-5">
          <div>
            {/* Simulated Verdict Totals */}
            <div className="rounded-lg border border-stone-200 bg-stone-50/70 p-4">
              <p className="text-xs font-semibold text-stone-600">
                {UI_COPY.whatIf.allMatchesTitle[lang]}
              </p>
              <div className="mt-2.5 grid grid-cols-3 gap-2 text-center">
                <div className="rounded-md border border-emerald-200 bg-white px-2 py-2">
                  <div className="font-mono-tabular text-lg font-bold text-emerald-800">
                    {simCounts.eligible}
                  </div>
                  <div className="text-[11px] font-semibold text-stone-600">
                    {UI_COPY.results.filters.eligible[lang]}
                  </div>
                </div>
                <div className="rounded-md border border-amber-200 bg-white px-2 py-2">
                  <div className="font-mono-tabular text-lg font-bold text-amber-800">
                    {simCounts.possibly_eligible}
                  </div>
                  <div className="text-[11px] font-semibold text-stone-600">
                    {UI_COPY.results.filters.possibly_eligible[lang]}
                  </div>
                </div>
                <div className="rounded-md border border-stone-200 bg-white px-2 py-2">
                  <div className="font-mono-tabular text-lg font-bold text-stone-700">
                    {simCounts.not_eligible}
                  </div>
                  <div className="text-[11px] font-semibold text-stone-600">
                    {UI_COPY.results.filters.not_eligible[lang]}
                  </div>
                </div>
              </div>
            </div>

            {/* Changed Schemes Before -> After List */}
            <div className="mt-5" aria-live="polite">
              {!hasAnyChange ? (
                <p className="rounded-lg border border-stone-200 bg-stone-50 p-4 text-xs sm:text-sm text-stone-600">
                  {UI_COPY.whatIf.promptToChange[lang]}
                </p>
              ) : changedSchemes.length === 0 ? (
                <p className="rounded-lg border border-stone-200 bg-stone-50 p-4 text-xs sm:text-sm text-stone-700">
                  {UI_COPY.whatIf.unchangedNotice[lang]}
                </p>
              ) : (
                <div>
                  <h3 className="text-sm font-bold text-stone-900">
                    {UI_COPY.whatIf.changedSchemesHeading[lang]} ({changedSchemes.length})
                  </h3>
                  <ul className="mt-3 divide-y divide-stone-200 rounded-lg border border-stone-200 bg-white">
                    {changedSchemes.map((diff) => (
                      <li key={diff.scheme.id} className="p-3.5 sm:p-4">
                        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                          <span className="text-sm font-bold text-stone-900">
                            {diff.scheme.name[lang]}
                          </span>
                          <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold">
                            <span
                              className={`rounded-md border px-2 py-0.5 ${verdictBadgeClass(diff.beforeVerdict)}`}
                            >
                              {UI_COPY.results.filters[diff.beforeVerdict][lang]}
                            </span>
                            <ArrowRight className="h-3.5 w-3.5 text-stone-500" aria-hidden="true" />
                            <span
                              className={`rounded-md border px-2 py-0.5 ${verdictBadgeClass(diff.afterVerdict)}`}
                            >
                              {UI_COPY.results.filters[diff.afterVerdict][lang]}
                            </span>
                          </div>
                        </div>

                        {diff.causedByRules.length > 0 && (
                          <ul className="mt-2 space-y-1 text-xs text-stone-600">
                            {diff.causedByRules.map((cause) => (
                              <li key={cause.field}>
                                <span className="font-semibold text-stone-800">
                                  {cause.ruleLabel[lang]}
                                </span>{' '}
                                ({cause.requiredText[lang]}):{' '}
                                <span className="font-mono-tabular">
                                  {cause.beforeValueText[lang]}
                                </span>{' '}
                                →{' '}
                                <span className="font-mono-tabular font-semibold text-stone-900">
                                  {cause.afterValueText[lang]}
                                </span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>

          {/* Gemini Explain-the-Change Control & Output */}
          <div className="border-t border-stone-200 pt-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                disabled={!hasAnyChange || isExplaining || Boolean(incomeError || percentageError)}
                onClick={() => void handleExplainChanges()}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#1E3A8A] px-4 py-2 text-xs sm:text-sm font-semibold text-white transition-colors hover:bg-[#172E6E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A] disabled:opacity-50 whitespace-nowrap"
              >
                {isExplaining ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>{UI_COPY.whatIf.explainingBtn[lang]}</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" aria-hidden="true" />
                    <span>{UI_COPY.whatIf.explainBtn[lang]}</span>
                  </>
                )}
              </button>
            </div>

            {explainError && (
              <div
                role="alert"
                className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50/80 p-3.5 text-xs sm:text-sm text-red-900"
              >
                <div className="flex items-start gap-2">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" aria-hidden="true" />
                  <span>{explainError[lang]}</span>
                </div>
                <button
                  type="button"
                  onClick={() => void handleExplainChanges()}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md border border-red-300 bg-white px-3 py-1.5 text-xs font-semibold text-red-800 hover:bg-red-50 whitespace-nowrap"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{UI_COPY.upload.retryFile[lang]}</span>
                </button>
              </div>
            )}

            {aiExplanation && (
              <div className="mt-3 rounded-lg border border-stone-200 bg-[#FAF8F5] p-4 text-xs sm:text-sm leading-relaxed text-stone-800">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono-tabular text-[11px] text-stone-500">
                    {aiExplanation.modelUsed}
                  </span>

                  <ReadAloudControls
                    id={ttsId}
                    text={aiExplanation.text}
                    lang={lang}
                    activeId={tts.activeId}
                    status={tts.status}
                    onPlay={tts.play}
                    onPause={tts.pause}
                    onResume={tts.resume}
                    onStop={tts.stop}
                  />
                </div>

                <p className="whitespace-pre-line">{aiExplanation.text}</p>

                {tts.unavailableNoticeForId === ttsId && (
                  <p className="mt-2 text-xs font-medium text-stone-600">
                    {UI_COPY.results.ttsUnavailableNote[lang]}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
