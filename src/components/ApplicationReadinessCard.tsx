import { useMemo, useState } from 'react';
import { Check, ClipboardList, Copy } from 'lucide-react';
import type { Language, SchemeEvaluation } from '../shared/types.ts';
import { buildPlainTextSummary } from '../shared/eligibility.ts';
import { sortSchemesByDeadlineSoonest } from '../shared/icsGenerator.ts';
import { formatVerifiedDate, UI_COPY } from '../i18n/translations.ts';

interface ApplicationReadinessCardProps {
  lang: Language;
  evaluations: SchemeEvaluation[];
  checkedDocsByScheme: Record<string, Record<string, boolean>>;
}

export function ApplicationReadinessCard({
  lang,
  evaluations,
  checkedDocsByScheme,
}: ApplicationReadinessCardProps) {
  const [copied, setCopied] = useState(false);

  const actionableSorted = useMemo(
    () =>
      sortSchemesByDeadlineSoonest(
        evaluations.filter(
          (ev) => ev.verdict === 'eligible' || ev.verdict === 'possibly_eligible'
        )
      ),
    [evaluations]
  );

  const totals = useMemo(() => {
    let required = 0;
    let ready = 0;
    const perScheme = actionableSorted.map(({ scheme, verdict }) => {
      const canonicalDocs = scheme.required_documents.en;
      const schemeChecked = checkedDocsByScheme[scheme.id] ?? {};
      const schemeReady = canonicalDocs.filter((docKey) => Boolean(schemeChecked[docKey])).length;
      required += canonicalDocs.length;
      ready += schemeReady;
      return {
        scheme,
        verdict,
        readyCount: schemeReady,
        totalCount: canonicalDocs.length,
      };
    });
    const percent = required > 0 ? Math.round((ready / required) * 100) : 0;
    return { required, ready, percent, perScheme };
  }, [actionableSorted, checkedDocsByScheme]);

  const handleCopySummary = async () => {
    const summaryText = buildPlainTextSummary(evaluations, lang);
    let success = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(summaryText);
        success = true;
      }
    } catch {
      success = false;
    }

    if (!success) {
      const textarea = document.createElement('textarea');
      textarea.value = summaryText;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.left = '-9999px';
      document.body.appendChild(textarea);
      textarea.select();
      try {
        success = document.execCommand('copy');
      } catch {
        success = false;
      }
      document.body.removeChild(textarea);
    }

    if (success) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    }
  };

  return (
    <section
      aria-labelledby="application-readiness-heading"
      className="mt-6 rounded-xl border border-stone-200 bg-white p-5 sm:p-6"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-3">
          <ClipboardList className="mt-0.5 h-5 w-5 shrink-0 text-[#1E3A8A]" aria-hidden="true" />
          <div>
            <h2
              id="application-readiness-heading"
              className="text-base sm:text-lg font-bold text-stone-900"
            >
              {UI_COPY.results.readinessHeading[lang]}
            </h2>
            <p className="mt-1 text-xs sm:text-sm text-stone-600">
              {UI_COPY.results.readinessSubheading[lang]}
            </p>
          </div>
        </div>

        <button
          type="button"
          id="copy-summary-btn"
          onClick={() => void handleCopySummary()}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-stone-300 bg-stone-50 px-4 py-2 text-xs sm:text-sm font-semibold text-stone-800 transition-colors hover:bg-stone-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A] whitespace-nowrap shrink-0"
        >
          {copied ? (
            <>
              <Check className="h-4 w-4 text-emerald-700" aria-hidden="true" />
              <span className="text-emerald-800">{UI_COPY.results.copiedBtn[lang]}</span>
            </>
          ) : (
            <>
              <Copy className="h-4 w-4 text-[#1E3A8A]" aria-hidden="true" />
              <span>{UI_COPY.results.copySummaryBtn[lang]}</span>
            </>
          )}
        </button>
      </div>

      <span className="sr-only" aria-live="polite">
        {copied ? UI_COPY.results.copiedBtn[lang] : ''}
      </span>

      {totals.perScheme.length === 0 ? (
        <p className="mt-4 rounded-lg border border-stone-200 bg-stone-50 p-3.5 text-xs sm:text-sm text-stone-600">
          {UI_COPY.results.readinessEmpty[lang]}
        </p>
      ) : (
        <div className="mt-4 space-y-3 border-t border-stone-200 pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
            <span className="font-semibold text-stone-800 font-mono-tabular">
              {totals.ready} / {totals.required} {UI_COPY.results.readyLabel[lang]} ({totals.percent}%)
            </span>
          </div>

          <div
            role="progressbar"
            aria-valuenow={totals.percent}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={UI_COPY.results.readinessHeading[lang]}
            className="h-2 w-full overflow-hidden rounded-full bg-stone-200"
          >
            <div
              className="h-full rounded-full bg-[#1E3A8A] transition-all duration-200"
              style={{ width: `${totals.percent}%` }}
            />
          </div>

          <ul className="divide-y divide-stone-100 text-xs sm:text-sm">
            {totals.perScheme.map(({ scheme, readyCount, totalCount }) => (
              <li
                key={scheme.id}
                className="flex flex-wrap items-center justify-between gap-2 py-2.5"
              >
                <div className="min-w-0 flex-1">
                  <span className="font-semibold text-stone-900">{scheme.name[lang]}</span>
                  <span className="ml-2 font-mono-tabular text-xs text-stone-500">
                    ({UI_COPY.results.deadlinePrefix[lang]}{' '}
                    {formatVerifiedDate(scheme.application_deadline, lang)})
                  </span>
                </div>
                <span className="font-mono-tabular text-xs font-semibold text-[#1E3A8A] shrink-0">
                  {readyCount} / {totalCount} {UI_COPY.results.readyLabel[lang]}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
