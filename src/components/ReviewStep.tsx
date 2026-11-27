import { useState } from 'react';
import { AlertTriangle, ArrowLeft, ArrowRight, CheckCircle2 } from 'lucide-react';
import type {
  CategoryValue,
  CourseLevelValue,
  DisabilityValue,
  DocumentSourceRef,
  FieldConflict,
  FieldValidationFlag,
  GenderValue,
  Language,
  ProfileFieldKey,
  ProfileProvenanceMap,
  StudentProfile,
} from '../shared/types.ts';
import { MAX_INCOME_INCLUSIVE } from '../shared/validation.ts';
import { formatProvenanceLabel } from '../shared/eligibility.ts';
import {
  CATEGORY_OPTIONS,
  COURSE_LEVEL_OPTIONS,
  DISABILITY_OPTIONS,
  FIELD_LABELS,
  formatFieldValue,
  GENDER_OPTIONS,
  UI_COPY,
} from '../i18n/translations.ts';

interface ReviewStepProps {
  lang: Language;
  profile: StudentProfile;
  provenance: ProfileProvenanceMap;
  conflicts: FieldConflict[];
  resolvedConflictFields: Set<ProfileFieldKey>;
  flaggedFields: FieldValidationFlag[];
  onUpdateFieldManual: <K extends ProfileFieldKey>(field: K, value: StudentProfile[K]) => void;
  onResolveConflictChoice: (
    field: ProfileFieldKey,
    value: string | number,
    sources: DocumentSourceRef[]
  ) => void;
  onBackToUpload: () => void;
  onContinueToResults: () => void;
}

export function ReviewStep({
  lang,
  profile,
  provenance,
  conflicts,
  resolvedConflictFields,
  flaggedFields,
  onUpdateFieldManual,
  onResolveConflictChoice,
  onBackToUpload,
  onContinueToResults,
}: ReviewStepProps) {
  const [incomeInputError, setIncomeInputError] = useState<string | null>(null);
  const [percentageInputError, setPercentageInputError] = useState<string | null>(null);

  const unresolvedConflicts = conflicts.filter((c) => !resolvedConflictFields.has(c.field));

  const getInvalidFlag = (field: ProfileFieldKey) =>
    flaggedFields.find((f) => f.field === field && f.reasonCode === 'invalid_value_rejected');

  const getLowConfFlag = (field: ProfileFieldKey) =>
    flaggedFields.find((f) => f.field === field && f.reasonCode === 'low_confidence');

  const getConflictForField = (field: ProfileFieldKey) =>
    conflicts.find((c) => c.field === field);

  const handleIncomeChange = (raw: string) => {
    const trimmed = raw.trim();
    if (trimmed === '') {
      setIncomeInputError(null);
      onUpdateFieldManual('income', 'unknown');
      return;
    }
    const num = Number(trimmed);
    if (!Number.isFinite(num) || num < 0 || num > MAX_INCOME_INCLUSIVE) {
      setIncomeInputError(
        lang === 'hi'
          ? 'आय 0 से ₹10,00,00,000 के बीच एक वैध संख्या होनी चाहिए।'
          : lang === 'kn'
            ? 'ಆದಾಯವು 0 ರಿಂದ ₹10,00,00,000 ಒಳಗಿನ ಮಾನ್ಯ ಸಂಖ್ಯೆಯಾಗಿರಬೇಕು.'
            : 'Income must be a valid non-negative number up to ₹10,00,00,000.'
      );
      return;
    }
    setIncomeInputError(null);
    onUpdateFieldManual('income', Math.round(num));
  };

  const handlePercentageChange = (raw: string) => {
    const trimmed = raw.trim();
    if (trimmed === '') {
      setPercentageInputError(null);
      onUpdateFieldManual('percentage', 'unknown');
      return;
    }
    const num = Number(trimmed);
    if (!Number.isFinite(num) || num < 0 || num > 100) {
      setPercentageInputError(
        lang === 'hi'
          ? 'प्रतिशत 0 से 100 के बीच होना चाहिए।'
          : lang === 'kn'
            ? 'ಶೇಕಡಾವಾರು ಅಂಕ 0 ರಿಂದ 100 ಒಳಗಿರಬೇಕು.'
            : 'Percentage must be between 0 and 100.'
      );
      return;
    }
    setPercentageInputError(null);
    onUpdateFieldManual('percentage', Math.round(num * 100) / 100);
  };

  const canProceed =
    unresolvedConflicts.length === 0 && !incomeInputError && !percentageInputError;

  const renderConflictSelector = (conflict: FieldConflict) => {
    const isResolved = resolvedConflictFields.has(conflict.field);
    const currentValue = profile[conflict.field];

    return (
      <div className="mb-4 rounded-lg border border-amber-300 bg-amber-50/70 p-4">
        <p className="text-xs sm:text-sm font-semibold text-amber-950">
          {UI_COPY.review.chooseValuePrompt[lang]}
        </p>
        <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {conflict.options.map((opt) => {
            const isSelected = isResolved && currentValue === opt.value;
            const sourceStr = opt.sources
              .map((s) => `${s.fileName} (${s.documentType[lang]})`)
              .join(', ');
            return (
              <button
                key={String(opt.value)}
                type="button"
                onClick={() => {
                  if (conflict.field === 'income') setIncomeInputError(null);
                  if (conflict.field === 'percentage') setPercentageInputError(null);
                  onResolveConflictChoice(conflict.field, opt.value, opt.sources);
                }}
                aria-pressed={isSelected}
                className={`flex min-h-[58px] flex-col items-start justify-center rounded-lg border px-4 py-2.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A] ${
                  isSelected
                    ? 'border-[#1E3A8A] bg-white text-stone-900 ring-1 ring-[#1E3A8A]'
                    : 'border-amber-300 bg-white/90 text-stone-800 hover:border-stone-400'
                }`}
              >
                <span className="flex items-center gap-2 text-sm font-bold font-mono-tabular">
                  {isSelected && (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-[#1E3A8A]" aria-hidden="true" />
                  )}
                  <span>{formatFieldValue(conflict.field, opt.value, lang)}</span>
                </span>
                <span className="mt-0.5 text-xs text-stone-600">
                  {UI_COPY.review.fromDocs[lang]}: {sourceStr}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  const renderFieldHeader = (field: ProfileFieldKey, htmlFor: string) => {
    const invalidFlag = getInvalidFlag(field);
    const lowConfFlag = getLowConfFlag(field);
    const prov = provenance[field];
    const isUnknown = profile[field] === 'unknown';
    const provLabel = formatProvenanceLabel(prov)[lang];

    return (
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
        <label htmlFor={htmlFor} className="text-sm font-semibold text-stone-900">
          {FIELD_LABELS[field][lang]}
        </label>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          {invalidFlag && isUnknown ? (
            <span className="font-semibold text-red-700">
              {UI_COPY.review.lowConfidenceTag[lang]}
            </span>
          ) : (prov.kind === 'low_confidence' || lowConfFlag) && isUnknown ? (
            <span className="font-semibold text-amber-800">
              {UI_COPY.review.lowConfidenceTag[lang]}
              {prov.kind === 'low_confidence' && prov.sources.length > 0
                ? ` · ${provLabel}`
                : ''}
            </span>
          ) : isUnknown ? (
            <span className="font-medium text-amber-800">
              {UI_COPY.review.missingFieldTag[lang]}
            </span>
          ) : (
            <span className="text-stone-600">
              {UI_COPY.review.fromDocs[lang]}: {provLabel}
            </span>
          )}
        </div>
      </div>
    );
  };

  return (
    <section
      aria-labelledby="review-step-heading"
      className="mx-auto max-w-4xl px-4 py-8 sm:px-8 sm:py-12"
    >
      <div className="max-w-2xl">
        <h1
          id="review-step-heading"
          className="text-2xl font-bold tracking-tight text-stone-900 sm:text-4xl [text-wrap:balance]"
        >
          {UI_COPY.review.heading[lang]}
        </h1>
        <p className="mt-3 text-base leading-relaxed text-stone-600">
          {UI_COPY.review.subheading[lang]}
        </p>
      </div>

      {/* Conflict Alert Summary */}
      {unresolvedConflicts.length > 0 && (
        <div
          role="alert"
          className="mt-6 flex items-start gap-3.5 rounded-xl border border-amber-300 bg-amber-50/80 p-5 text-amber-950"
        >
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" aria-hidden="true" />
          <div>
            <h2 className="text-sm font-semibold">{UI_COPY.review.conflictBannerTitle[lang]}</h2>
            <p className="mt-1 text-sm leading-relaxed text-amber-900">
              {UI_COPY.review.conflictBannerDesc[lang]}
            </p>
          </div>
        </div>
      )}

      {/* Structured Single-Elevation Form Container */}
      <div className="mt-6 rounded-xl border border-stone-200 bg-white p-5 sm:p-8">
        <div className="divide-y divide-stone-200">
          {/* 1. Annual Family Income */}
          <div className="pb-6">
            {renderFieldHeader('income', 'field-income')}
            {getConflictForField('income') && renderConflictSelector(getConflictForField('income')!)}
            {getInvalidFlag('income') && profile.income === 'unknown' && (
              <p className="mb-2 text-xs font-medium text-red-700">
                {UI_COPY.review.flaggedInvalidNote[lang]}
              </p>
            )}
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <input
                id="field-income"
                type="number"
                inputMode="numeric"
                min={0}
                max={MAX_INCOME_INCLUSIVE}
                placeholder={
                  lang === 'hi' ? 'उदा. 180000' : lang === 'kn' ? 'ಉದಾ. 180000' : 'e.g. 180000'
                }
                value={profile.income === 'unknown' ? '' : profile.income}
                onChange={(e) => handleIncomeChange(e.target.value)}
                className="min-h-[48px] w-full rounded-lg border border-stone-300 bg-white px-4 py-2.5 text-base font-mono-tabular text-stone-900 focus:border-[#1E3A8A] focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/20 sm:max-w-xs"
              />
              {profile.income !== 'unknown' && (
                <button
                  type="button"
                  onClick={() => {
                    setIncomeInputError(null);
                    onUpdateFieldManual('income', 'unknown');
                  }}
                  className="min-h-[44px] self-start px-3 text-xs font-medium text-stone-600 hover:text-stone-900 underline underline-offset-4 sm:self-center whitespace-nowrap"
                >
                  {UI_COPY.review.markUnknownToggle[lang]}
                </button>
              )}
            </div>
            {incomeInputError ? (
              <p role="alert" className="mt-1.5 text-xs font-medium text-red-700">
                {incomeInputError}
              </p>
            ) : (
              <p className="mt-1.5 text-xs text-stone-500">{UI_COPY.review.incomeHint[lang]}</p>
            )}
          </div>

          {/* 2. Reservation Category */}
          <div className="py-6">
            {renderFieldHeader('category', 'field-category')}
            {getConflictForField('category') &&
              renderConflictSelector(getConflictForField('category')!)}
            {getInvalidFlag('category') && profile.category === 'unknown' && (
              <p className="mb-2 text-xs font-medium text-red-700">
                {UI_COPY.review.flaggedInvalidNote[lang]}
              </p>
            )}
            <select
              id="field-category"
              value={profile.category}
              onChange={(e) =>
                onUpdateFieldManual('category', e.target.value as CategoryValue | 'unknown')
              }
              className="min-h-[48px] w-full rounded-lg border border-stone-300 bg-white pl-4 pr-10 py-2.5 text-sm sm:text-base text-stone-900 focus:border-[#1E3A8A] focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/20 sm:max-w-xl"
            >
              <option value="unknown">{UI_COPY.review.unknownOption[lang]}</option>
              {CATEGORY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt[lang]}
                </option>
              ))}
            </select>
          </div>

          {/* 3. Course Level */}
          <div className="py-6">
            {renderFieldHeader('course_level', 'field-course-level')}
            {getConflictForField('course_level') &&
              renderConflictSelector(getConflictForField('course_level')!)}
            {getInvalidFlag('course_level') && profile.course_level === 'unknown' && (
              <p className="mb-2 text-xs font-medium text-red-700">
                {UI_COPY.review.flaggedInvalidNote[lang]}
              </p>
            )}
            <select
              id="field-course-level"
              value={profile.course_level}
              onChange={(e) =>
                onUpdateFieldManual('course_level', e.target.value as CourseLevelValue | 'unknown')
              }
              className="min-h-[48px] w-full rounded-lg border border-stone-300 bg-white pl-4 pr-10 py-2.5 text-sm sm:text-base text-stone-900 focus:border-[#1E3A8A] focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/20 sm:max-w-xl"
            >
              <option value="unknown">{UI_COPY.review.unknownOption[lang]}</option>
              {COURSE_LEVEL_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt[lang]}
                </option>
              ))}
            </select>
          </div>

          {/* 4. Gender */}
          <div className="py-6">
            {renderFieldHeader('gender', 'field-gender')}
            {getConflictForField('gender') && renderConflictSelector(getConflictForField('gender')!)}
            {getInvalidFlag('gender') && profile.gender === 'unknown' && (
              <p className="mb-2 text-xs font-medium text-red-700">
                {UI_COPY.review.flaggedInvalidNote[lang]}
              </p>
            )}
            <select
              id="field-gender"
              value={profile.gender}
              onChange={(e) =>
                onUpdateFieldManual('gender', e.target.value as GenderValue | 'unknown')
              }
              className="min-h-[48px] w-full rounded-lg border border-stone-300 bg-white pl-4 pr-10 py-2.5 text-sm sm:text-base text-stone-900 focus:border-[#1E3A8A] focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/20 sm:max-w-xl"
            >
              <option value="unknown">{UI_COPY.review.unknownOption[lang]}</option>
              {GENDER_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt[lang]}
                </option>
              ))}
            </select>
          </div>

          {/* 5. Qualifying Exam Percentage */}
          <div className="py-6">
            {renderFieldHeader('percentage', 'field-percentage')}
            {getConflictForField('percentage') &&
              renderConflictSelector(getConflictForField('percentage')!)}
            {getInvalidFlag('percentage') && profile.percentage === 'unknown' && (
              <p className="mb-2 text-xs font-medium text-red-700">
                {UI_COPY.review.flaggedInvalidNote[lang]}
              </p>
            )}
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <input
                id="field-percentage"
                type="number"
                inputMode="decimal"
                step="0.01"
                min={0}
                max={100}
                placeholder={lang === 'hi' ? 'उदा. 84.5' : lang === 'kn' ? 'ಉದಾ. 84.5' : 'e.g. 84.5'}
                value={profile.percentage === 'unknown' ? '' : profile.percentage}
                onChange={(e) => handlePercentageChange(e.target.value)}
                className="min-h-[48px] w-full rounded-lg border border-stone-300 bg-white px-4 py-2.5 text-base font-mono-tabular text-stone-900 focus:border-[#1E3A8A] focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/20 sm:max-w-xs"
              />
              {profile.percentage !== 'unknown' && (
                <button
                  type="button"
                  onClick={() => {
                    setPercentageInputError(null);
                    onUpdateFieldManual('percentage', 'unknown');
                  }}
                  className="min-h-[44px] self-start px-3 text-xs font-medium text-stone-600 hover:text-stone-900 underline underline-offset-4 sm:self-center whitespace-nowrap"
                >
                  {UI_COPY.review.markUnknownToggle[lang]}
                </button>
              )}
            </div>
            {percentageInputError ? (
              <p role="alert" className="mt-1.5 text-xs font-medium text-red-700">
                {percentageInputError}
              </p>
            ) : (
              <p className="mt-1.5 text-xs text-stone-500">{UI_COPY.review.percentageHint[lang]}</p>
            )}
          </div>

          {/* 6. Benchmark Disability (PwD) */}
          <div className="pt-6">
            {renderFieldHeader('disability', 'field-disability')}
            {getConflictForField('disability') &&
              renderConflictSelector(getConflictForField('disability')!)}
            {getInvalidFlag('disability') && profile.disability === 'unknown' && (
              <p className="mb-2 text-xs font-medium text-red-700">
                {UI_COPY.review.flaggedInvalidNote[lang]}
              </p>
            )}
            <select
              id="field-disability"
              value={profile.disability}
              onChange={(e) =>
                onUpdateFieldManual('disability', e.target.value as DisabilityValue | 'unknown')
              }
              className="min-h-[48px] w-full rounded-lg border border-stone-300 bg-white pl-4 pr-10 py-2.5 text-sm sm:text-base text-stone-900 focus:border-[#1E3A8A] focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/20 sm:max-w-xl"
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

        {/* Navigation Footer */}
        <div className="mt-8 border-t border-stone-200 pt-6">
          {unresolvedConflicts.length > 0 && (
            <p className="mb-4 text-right text-xs font-medium text-amber-800">
              {UI_COPY.review.resolveConflictsWarning[lang]}
            </p>
          )}
          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
            <button
              type="button"
              onClick={onBackToUpload}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-lg border border-stone-300 bg-white px-5 py-2.5 text-sm font-semibold text-stone-800 transition-colors hover:bg-stone-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A] whitespace-nowrap"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>{UI_COPY.review.backToUpload[lang]}</span>
            </button>

            <button
              type="button"
              disabled={!canProceed}
              onClick={onContinueToResults}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-lg bg-[#1E3A8A] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#172E6E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A] disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap"
            >
              <span>{UI_COPY.review.seeResults[lang]}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
