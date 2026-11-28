import { useMemo } from 'react';
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  ExternalLink,
  HelpCircle,
  Info,
  Printer,
} from 'lucide-react';
import type {
  BatchExplanationResponse,
  Language,
  LinkReachability,
  ProfileProvenanceMap,
  SchemeEvaluation,
  StudentProfile,
} from '../shared/types.ts';
import { PROFILE_FIELD_KEYS } from '../shared/types.ts';
import { formatProvenanceLabel } from '../shared/eligibility.ts';
import { sortSchemesByDeadlineSoonest } from '../shared/icsGenerator.ts';
import {
  FIELD_LABELS,
  formatFieldValue,
  formatVerifiedDate,
  UI_COPY,
} from '../i18n/translations.ts';
import { useSpeechSynthesis } from '../utils/useSpeech.ts';
import { ReadAloudControls } from './ReadAloudControls.tsx';

interface PrintableActionPlanProps {
  lang: Language;
  profile: StudentProfile;
  provenance: ProfileProvenanceMap;
  evaluations: SchemeEvaluation[];
  aiBatch: BatchExplanationResponse | null;
  linkStatuses: Record<string, LinkReachability>;
  checkedDocsByScheme: Record<string, Record<string, boolean>>;
  onToggleSchemeDoc: (schemeId: string, docName: string) => void;
  onDownloadIcs: () => void;
  onBackToResults: () => void;
}

export function PrintableActionPlan({
  lang,
  profile,
  provenance,
  evaluations,
  aiBatch,
  linkStatuses,
  checkedDocsByScheme,
  onToggleSchemeDoc,
  onDownloadIcs,
  onBackToResults,
}: PrintableActionPlanProps) {
  const tts = useSpeechSynthesis(lang);

  const actionableByDeadline = useMemo(
    () =>
      sortSchemesByDeadlineSoonest(
        evaluations.filter(
          (ev) => ev.verdict === 'eligible' || ev.verdict === 'possibly_eligible'
        )
      ),
    [evaluations]
  );

  const uniqueDocuments = useMemo(() => {
    const map = new Map<string, { schemeId: string; schemeName: string; docKey: string }[]>();
    for (const ev of actionableByDeadline) {
      const localizedDocs = ev.scheme.required_documents[lang];
      const canonicalDocs = ev.scheme.required_documents.en;
      for (let i = 0; i < localizedDocs.length; i++) {
        const docName = localizedDocs[i];
        const docKey = canonicalDocs[i] ?? docName;
        const existing = map.get(docName);
        const ref = { schemeId: ev.scheme.id, schemeName: ev.scheme.name[lang], docKey };
        if (existing) {
          existing.push(ref);
        } else {
          map.set(docName, [ref]);
        }
      }
    }
    return Array.from(map.entries()).map(([docName, schemeRefs]) => ({
      docName,
      schemeRefs,
      schemeNames: schemeRefs.map((r) => r.schemeName),
      isChecked: schemeRefs.some((r) => Boolean(checkedDocsByScheme[r.schemeId]?.[r.docKey])),
    }));
  }, [actionableByDeadline, checkedDocsByScheme, lang]);

  const toggleDoc = (schemeRefs: { schemeId: string; docKey: string }[]) => {
    for (const ref of schemeRefs) {
      onToggleSchemeDoc(ref.schemeId, ref.docKey);
    }
  };

  const planReadAloudText = useMemo(() => {
    const parts: string[] = [UI_COPY.printPlan.heading[lang]];
    if (aiBatch?.overallSummary) {
      parts.push(aiBatch.overallSummary);
    }
    for (const ev of actionableByDeadline) {
      parts.push(
        `${ev.scheme.name[lang]}. ${UI_COPY.results.verdicts[ev.verdict][lang]}. ${UI_COPY.results.deadlinePrefix[lang]} ${formatVerifiedDate(ev.scheme.application_deadline, lang)}.`
      );
      const aiPlan = aiBatch?.schemes[ev.scheme.id];
      if (aiPlan) {
        parts.push(aiPlan.explanation);
      }
    }
    return parts.join(' ');
  }, [actionableByDeadline, aiBatch, lang]);

  const planTtsId = 'printable-action-plan';

  return (
    <section
      aria-labelledby="printable-plan-heading"
      className="mx-auto max-w-4xl px-4 py-8 sm:px-8 sm:py-12"
    >
      {/* Top Toolbar (Hidden when printing) */}
      <div className="no-print mb-6 flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBackToResults}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-stone-300 bg-white px-4 py-2 text-sm font-semibold text-stone-800 transition-colors hover:bg-stone-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A] whitespace-nowrap"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>{UI_COPY.printPlan.backBtn[lang]}</span>
        </button>

        <div className="flex flex-wrap items-center gap-3">
          <ReadAloudControls
            id={planTtsId}
            text={planReadAloudText}
            lang={lang}
            activeId={tts.activeId}
            status={tts.status}
            onPlay={tts.play}
            onPause={tts.pause}
            onResume={tts.resume}
            onStop={tts.stop}
            size="regular"
          />

          <button
            type="button"
            disabled={actionableByDeadline.length === 0}
            onClick={onDownloadIcs}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-stone-300 bg-white px-4 py-2 text-sm font-semibold text-stone-800 transition-colors hover:bg-stone-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A] disabled:opacity-50 whitespace-nowrap"
          >
            <Calendar className="h-4 w-4 text-[#1E3A8A]" aria-hidden="true" />
            <span>{UI_COPY.results.downloadIcsBtn[lang]}</span>
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#1E3A8A] px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#172E6E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A] whitespace-nowrap"
          >
            <Printer className="h-4 w-4" aria-hidden="true" />
            <span>{UI_COPY.printPlan.printBtn[lang]}</span>
          </button>
        </div>
      </div>

      {tts.unavailableNoticeForId === planTtsId && (
        <p className="no-print mb-4 rounded-lg border border-stone-200 bg-stone-50 px-4 py-2.5 text-xs text-stone-700">
          {UI_COPY.results.ttsUnavailableNote[lang]}
        </p>
      )}

      {/* Guidance Disclaimer */}
      <div className="mb-6 flex items-start gap-2.5 rounded-xl border border-stone-300 bg-white p-4 text-xs sm:text-sm text-stone-800">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#1E3A8A]" aria-hidden="true" />
        <p className="font-medium">{UI_COPY.results.guidanceNotice[lang]}</p>
      </div>

      {/* Printable Sheet Container */}
      <div className="rounded-xl border border-stone-200 bg-white p-6 sm:p-8 space-y-8">
        <div className="border-b border-stone-200 pb-5">
          <p className="text-xs font-semibold text-[#1E3A8A]">{UI_COPY.brandName[lang]}</p>
          <h1
            id="printable-plan-heading"
            className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-stone-900"
          >
            {UI_COPY.printPlan.heading[lang]}
          </h1>
          {aiBatch?.overallSummary && (
            <p className="mt-2.5 text-sm leading-relaxed text-stone-700">
              {aiBatch.overallSummary}
            </p>
          )}
        </div>

        {/* 1. Student Profile Summary */}
        <div className="print-break-inside-avoid">
          <h2 className="text-base sm:text-lg font-bold text-stone-900">
            {UI_COPY.printPlan.studentSummaryTitle[lang]}
          </h2>
          <dl className="mt-3 grid grid-cols-1 gap-x-6 gap-y-3 border-t border-stone-200 pt-4 sm:grid-cols-2 text-sm">
            {PROFILE_FIELD_KEYS.map((key) => (
              <div key={key} className="border-b border-stone-100 pb-2.5">
                <dt className="text-xs text-stone-500">{FIELD_LABELS[key][lang]}</dt>
                <dd className="mt-0.5 font-semibold text-stone-900 font-mono-tabular">
                  {formatFieldValue(key, profile[key], lang)}
                </dd>
                <dd className="mt-0.5 text-xs text-stone-500">
                  {UI_COPY.review.fromDocs[lang]}: {formatProvenanceLabel(provenance[key])[lang]}
                </dd>
              </div>
            ))}
          </dl>
        </div>

        {actionableByDeadline.length === 0 ? (
          <div className="rounded-lg border border-stone-200 bg-stone-50 p-6 text-sm text-stone-700">
            {UI_COPY.printPlan.noActionableSchemes[lang]}
          </div>
        ) : (
          <>
            {/* 2. Upcoming Deadlines (Sorted Soonest First) */}
            <div className="print-break-inside-avoid">
              <h2 className="text-base sm:text-lg font-bold text-stone-900">
                {UI_COPY.printPlan.deadlinesTitle[lang]}
              </h2>
              <div className="mt-3 divide-y divide-stone-200 border-t border-stone-200">
                {actionableByDeadline.map(({ scheme, verdict }) => (
                  <div
                    key={scheme.id}
                    className="flex flex-col gap-1.5 py-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-stone-900">
                        <time
                          dateTime={scheme.application_deadline}
                          className="font-mono-tabular text-[#1E3A8A]"
                        >
                          {formatVerifiedDate(scheme.application_deadline, lang)}
                        </time>
                        <span aria-hidden="true" className="text-stone-400">
                          ·
                        </span>
                        <span>{scheme.name[lang]}</span>
                      </div>
                      <p className="text-xs text-stone-600">
                        {UI_COPY.results.verdicts[verdict][lang]} · {scheme.benefit[lang]}
                      </p>
                    </div>

                    <a
                      href={scheme.source_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[36px] items-center gap-1 text-xs font-semibold text-[#1E3A8A] underline underline-offset-4 shrink-0"
                    >
                      <span>{scheme.source_url}</span>
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    </a>
                  </div>
                ))}
              </div>
            </div>

            {/* 3. Required Documents Checklist */}
            <div className="print-break-inside-avoid">
              <h2 className="text-base sm:text-lg font-bold text-stone-900">
                {UI_COPY.printPlan.checklistTitle[lang]}
              </h2>
              <ul className="mt-3 divide-y divide-stone-200 border-t border-stone-200">
                {uniqueDocuments.map(({ docName, schemeRefs, schemeNames, isChecked }, idx) => {
                  const checkboxId = `checklist-doc-${idx}`;
                  return (
                    <li key={docName} className="py-3">
                      <label
                        htmlFor={checkboxId}
                        className="flex min-h-[44px] cursor-pointer items-start gap-3 text-sm"
                      >
                        <input
                          id={checkboxId}
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => toggleDoc(schemeRefs)}
                          className="mt-1 h-4 w-4 shrink-0 rounded border-stone-300 text-[#1E3A8A] focus:ring-[#1E3A8A]"
                        />
                        <span className="min-w-0 flex-1">
                          <span
                            className={`font-medium ${
                              isChecked ? 'line-through text-stone-400' : 'text-stone-900'
                            }`}
                          >
                            {docName}
                          </span>
                          <span className="mt-0.5 block text-xs text-stone-500">
                            {schemeNames.join(' · ')}
                          </span>
                        </span>
                      </label>
                    </li>
                  );
                })}
              </ul>
            </div>

            {/* 4. Detailed Eligible & Possibly Eligible Schemes */}
            <div>
              <h2 className="text-base sm:text-lg font-bold text-stone-900">
                {UI_COPY.printPlan.schemesTitle[lang]}
              </h2>
              <div className="mt-3 divide-y divide-stone-200 border-t border-stone-200">
                {actionableByDeadline.map(({ scheme, verdict, checks }) => {
                  const aiPlan = aiBatch?.schemes[scheme.id];
                  const linkState = linkStatuses[scheme.id];
                  const unknownChecks = checks.filter((c) => c.status === 'unknown');

                  return (
                    <div key={scheme.id} className="py-5 print-break-inside-avoid">
                      <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                        {verdict === 'eligible' ? (
                          <>
                            <CheckCircle2
                              className="h-4 w-4 text-emerald-700"
                              aria-hidden="true"
                            />
                            <span className="text-emerald-800">
                              {UI_COPY.results.verdicts.eligible[lang]}
                            </span>
                          </>
                        ) : (
                          <>
                            <HelpCircle className="h-4 w-4 text-amber-700" aria-hidden="true" />
                            <span className="text-amber-800">
                              {UI_COPY.results.verdicts.possibly_eligible[lang]}
                            </span>
                          </>
                        )}
                        <span aria-hidden="true" className="text-stone-400">
                          ·
                        </span>
                        <span className="text-[#1E3A8A] font-mono-tabular">
                          {scheme.benefit[lang]}
                        </span>
                      </div>

                      <h3 className="mt-1 text-base sm:text-lg font-bold text-stone-900">
                        {scheme.name[lang]}
                      </h3>

                      <p className="mt-1 text-xs text-stone-500">
                        {scheme.ministry[lang]} · {UI_COPY.results.deadlinePrefix[lang]}{' '}
                        <span className="font-mono-tabular font-semibold text-stone-700">
                          {formatVerifiedDate(scheme.application_deadline, lang)}
                        </span>{' '}
                        · {UI_COPY.results.lastVerifiedPrefix[lang]}{' '}
                        <span className="font-mono-tabular">
                          {formatVerifiedDate(scheme.last_verified, lang)}
                        </span>
                      </p>

                      {unknownChecks.length > 0 && (
                        <p className="mt-2 text-xs font-medium text-amber-900">
                          {unknownChecks.map((u) => u.summaryText[lang]).join(' · ')}
                        </p>
                      )}

                      {aiPlan && (
                        <div className="mt-2.5 text-sm text-stone-700">
                          <p>{aiPlan.explanation}</p>
                          {aiPlan.nextSteps.length > 0 && (
                            <ol className="mt-2 list-decimal space-y-1 pl-5 text-xs sm:text-sm">
                              {aiPlan.nextSteps.map((stepText, idx) => (
                                <li key={idx}>{stepText}</li>
                              ))}
                            </ol>
                          )}
                        </div>
                      )}

                      <div className="mt-3 flex flex-wrap items-center gap-3 text-xs">
                        <a
                          href={scheme.source_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-semibold text-[#1E3A8A] underline underline-offset-4"
                        >
                          <span>
                            {UI_COPY.results.officialLink[lang]}: {scheme.source_url}
                          </span>
                          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                        </a>

                        {linkState === 'unavailable' && (
                          <span
                            role="status"
                            className="inline-flex items-center gap-1.5 rounded-md border border-stone-200 bg-stone-50 px-2 py-1 font-medium text-stone-600"
                          >
                            <Info className="h-3.5 w-3.5 shrink-0 text-stone-500" aria-hidden="true" />
                            <span>{UI_COPY.results.linkUnavailableNote[lang]}</span>
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
