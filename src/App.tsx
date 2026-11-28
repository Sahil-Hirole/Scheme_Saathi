/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { MessageSquare, X } from 'lucide-react';
import schemesStatic from './data/schemes.json';
import type {
  BatchExplanationResponse,
  DocumentAnalysisResult,
  DocumentSourceRef,
  FieldConflict,
  FieldValidationFlag,
  GroundedChatMessage,
  Language,
  LinkReachability,
  ProfileFieldKey,
  ProfileProvenanceMap,
  SampleStudentId,
  SchemeDefinition,
  StudentProfile,
  TrilingualText,
} from './shared/types.ts';
import { isDuplicateFile, MAX_FILES_PER_REQUEST } from './shared/magicBytes.ts';
import {
  createInitialProvenance,
  mergeDocumentExtractions,
  sanitizeStudentProfile,
} from './shared/validation.ts';
import { evaluateAllSchemes } from './shared/eligibility.ts';
import { buildDeadlinesIcsContent } from './shared/icsGenerator.ts';
import { UI_COPY } from './i18n/translations.ts';
import {
  analyzeDocumentsBatch,
  fetchOfficialLinkStatuses,
  fetchSchemesCatalog,
  requestBatchExplanations,
  TrilingualApiError,
  validateClientFileBeforeQueue,
} from './utils/apiClient.ts';
import { generateSampleStudentFiles } from './utils/sampleDemoDocs.ts';
import { Header, type WizardStep } from './components/Header.tsx';
import { UploadStep, type QueuedUploadItem } from './components/UploadStep.tsx';
import { ReviewStep } from './components/ReviewStep.tsx';
import { ResultsStep } from './components/ResultsStep.tsx';
import { PrintableActionPlan } from './components/PrintableActionPlan.tsx';
import { GroundedChatPanel } from './components/GroundedChatPanel.tsx';

const INITIAL_PROFILE: StudentProfile = {
  income: 'unknown',
  category: 'unknown',
  course_level: 'unknown',
  gender: 'unknown',
  percentage: 'unknown',
  disability: 'unknown',
};

export default function App() {
  const [lang, setLang] = useState<Language>('en');
  const [textScale, setTextScale] = useState<'normal' | 'large'>('normal');
  const [step, setStep] = useState<WizardStep>('upload');
  const [showPrintablePlan, setShowPrintablePlan] = useState(false);
  const [schemes, setSchemes] = useState<SchemeDefinition[]>(
    schemesStatic as SchemeDefinition[]
  );
  const [checkedDocsByScheme, setCheckedDocsByScheme] = useState<
    Record<string, Record<string, boolean>>
  >({});

  // Upload state
  const [uploadItems, setUploadItems] = useState<QueuedUploadItem[]>([]);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [activeSampleStudent, setActiveSampleStudent] = useState<SampleStudentId | null>(null);
  const [uploadError, setUploadError] = useState<TrilingualText | null>(null);

  // Merged profile & provenance state
  const [profile, setProfile] = useState<StudentProfile>(INITIAL_PROFILE);
  const [provenance, setProvenance] = useState<ProfileProvenanceMap>(() =>
    createInitialProvenance('missing')
  );
  const [conflicts, setConflicts] = useState<FieldConflict[]>([]);
  const [resolvedConflictFields, setResolvedConflictFields] = useState<Set<ProfileFieldKey>>(
    new Set()
  );
  const [flaggedFields, setFlaggedFields] = useState<FieldValidationFlag[]>([]);
  const [hasVisitedReview, setHasVisitedReview] = useState(false);
  const [hasVisitedResults, setHasVisitedResults] = useState(false);

  // Official link reachability map (checked proactively before showing Results)
  const [linkStatuses, setLinkStatuses] = useState<Record<string, LinkReachability>>({});

  // Cached Gemini plain-language explanations keyed by `${lang}:${JSON.stringify(profile)}`
  const [aiExplanationsCache, setAiExplanationsCache] = useState<
    Record<string, BatchExplanationResponse>
  >({});
  const [aiBatchLoading, setAiBatchLoading] = useState(false);
  const [aiBatchError, setAiBatchError] = useState<TrilingualText | null>(null);

  // Persistent multi-turn chatbot history & drawer state on pre-results steps
  const [chatMessages, setChatMessages] = useState<GroundedChatMessage[]>([]);
  const [isChatDrawerOpen, setIsChatDrawerOpen] = useState(false);

  // Sync <html lang="..."> when user switches English / Hindi / Kannada
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  // Sync accessible large-text class on <html>
  useEffect(() => {
    document.documentElement.classList.toggle('text-scale-lg', textScale === 'large');
  }, [textScale]);

  // Reset scroll position when moving between screens and close floating drawer on Results
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
    if (step === 'results') {
      setIsChatDrawerOpen(false);
    }
  }, [step, showPrintablePlan]);

  // Load verified schemes catalog and check official links proactively on mount
  useEffect(() => {
    let activeSchemes: SchemeDefinition[] = schemesStatic as SchemeDefinition[];

    fetchSchemesCatalog()
      .then((loaded) => {
        if (loaded.length > 0) {
          activeSchemes = loaded;
          setSchemes(loaded);
        }
      })
      .catch(() => {
        // Static verified bundle already loaded
      });

    fetchOfficialLinkStatuses()
      .then((statuses) => {
        const normalized: Record<string, LinkReachability> = {};
        for (const s of activeSchemes) {
          normalized[s.id] = statuses[s.id] ?? 'unavailable';
        }
        setLinkStatuses({ ...statuses, ...normalized });
      })
      .catch(() => {
        const fallback: Record<string, LinkReachability> = {};
        for (const s of activeSchemes) {
          fallback[s.id] = 'unavailable';
        }
        setLinkStatuses(fallback);
      });
  }, []);

  const recomputeMergeFromItems = (nextItems: QueuedUploadItem[]) => {
    const allResults: DocumentAnalysisResult[] = nextItems
      .map((item) => item.result)
      .filter((r): r is DocumentAnalysisResult => Boolean(r));

    const merged = mergeDocumentExtractions(allResults);
    setProfile(merged.profile);
    setProvenance(merged.provenance);
    setConflicts(merged.conflicts);
    setResolvedConflictFields(new Set());
    setFlaggedFields(merged.flaggedFields);
    return merged;
  };

  const handleAddFiles = async (incoming: FileList | File[]) => {
    setUploadError(null);
    setActiveSampleStudent(null);
    const list = Array.from(incoming);

    if (uploadItems.length + list.length > MAX_FILES_PER_REQUEST) {
      setUploadError({
        en: `Maximum ${MAX_FILES_PER_REQUEST} files are allowed per upload. You currently have ${uploadItems.length} in the list.`,
        hi: `प्रति अपलोड अधिकतम ${MAX_FILES_PER_REQUEST} फ़ाइलों की अनुमति है। सूची में पहले से ${uploadItems.length} फ़ाइलें हैं।`,
        kn: `ಪ್ರತಿ ಅಪ್‌ಲೋಡ್‌ಗೆ ಗರಿಷ್ಠ ${MAX_FILES_PER_REQUEST} ಫೈಲ್‌ಗಳನ್ನು ಮಾತ್ರ ಅನುಮತಿಸಲಾಗಿದೆ. ಪಟ್ಟಿಯಲ್ಲಿ ಈಗಾಗಲೇ ${uploadItems.length} ಫೈಲ್‌ಗಳಿವೆ.`,
      });
      return;
    }

    const accepted: QueuedUploadItem[] = [];
    for (let i = 0; i < list.length; i++) {
      const file = list[i];
      const existingRefs = [
        ...uploadItems.map((u) => ({ name: u.safeName, size: u.file.size })),
        ...accepted.map((a) => ({ name: a.safeName, size: a.file.size })),
      ];
      const check = await validateClientFileBeforeQueue(file, existingRefs);
      if (!check.ok) {
        setUploadError(check.error);
        return;
      }
      accepted.push({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${i}`,
        file,
        safeName: check.safeName,
        status: 'queued',
      });
    }

    if (accepted.length > 0) {
      setUploadItems((prev) => [...prev, ...accepted]);
    }
  };

  const handleRemoveFile = (id: string) => {
    setUploadError(null);
    setUploadItems((prev) => {
      const next = prev.filter((item) => item.id !== id);
      recomputeMergeFromItems(next);
      return next;
    });
  };

  const handleClearAll = () => {
    setUploadError(null);
    setActiveSampleStudent(null);
    setUploadItems([]);
    setProfile(INITIAL_PROFILE);
    setProvenance(createInitialProvenance('missing'));
    setConflicts([]);
    setResolvedConflictFields(new Set());
    setFlaggedFields([]);
  };

  const runBatchOnTargets = async (
    baseList: QueuedUploadItem[],
    targetIds: Set<string>,
    autoAdvanceOnDone: boolean
  ) => {
    const targets = baseList.filter((item) => targetIds.has(item.id));
    if (targets.length === 0) return;

    setUploadError(null);
    setIsAnalyzing(true);

    let currentItems: QueuedUploadItem[] = baseList.map((item) =>
      targetIds.has(item.id) ? { ...item, status: 'reading', result: undefined } : item
    );
    setUploadItems(currentItems);

    try {
      await analyzeDocumentsBatch(
        targets.map((t) => ({ id: t.id, file: t.file })),
        (ev) => {
          if (ev.type === 'file_status') {
            currentItems = currentItems.map((item) =>
              item.id === ev.fileId ? { ...item, status: ev.status } : item
            );
            setUploadItems(currentItems);
          } else if (ev.type === 'file_result') {
            currentItems = currentItems.map((item) =>
              item.id === ev.result.fileId
                ? { ...item, status: ev.result.status, result: ev.result }
                : item
            );
            setUploadItems(currentItems);
          }
        }
      );

      const doneCount = currentItems.filter((i) => i.status === 'done').length;
      recomputeMergeFromItems(currentItems);
      if (autoAdvanceOnDone && doneCount > 0) {
        setHasVisitedReview(true);
        setStep('review');
      }
    } catch (err: unknown) {
      const friendly: TrilingualText =
        err instanceof TrilingualApiError
          ? err.trilingual
          : {
              en: 'Could not read documents right now. Please click Retry.',
              hi: 'अभी दस्तावेज़ पढ़े नहीं जा सके। कृपया पुनः प्रयास करें।',
              kn: 'ದಾಖಲೆಗಳನ್ನು ಈಗ ಓದಲಾಗಲಿಲ್ಲ. ದಯವಿಟ್ಟು ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.',
            };
      setUploadError(friendly);
      setUploadItems((prev) =>
        prev.map((item) =>
          targetIds.has(item.id) && item.status === 'reading'
            ? { ...item, status: 'error', result: { fileId: item.id, fileName: item.safeName, status: 'error', message: friendly } }
            : item
        )
      );
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleAnalyzeAll = async () => {
    const pending = uploadItems.filter(
      (i) => i.status === 'queued' || i.status === 'error' || i.status === 'could_not_read'
    );
    const ids = new Set((pending.length > 0 ? pending : uploadItems).map((i) => i.id));
    await runBatchOnTargets(uploadItems, ids, true);
  };

  const handleRetrySingleFile = async (id: string) => {
    await runBatchOnTargets(uploadItems, new Set([id]), false);
  };

  const handleLoadSampleStudent = async (studentId: SampleStudentId) => {
    setUploadError(null);
    const sampleFiles = await generateSampleStudentFiles(studentId);

    // Block duplicate sample files if already present in the upload list
    const currentRefs = uploadItems.map((u) => ({ name: u.safeName, size: u.file.size }));
    const duplicateFound = sampleFiles.find((sf) =>
      isDuplicateFile({ name: sf.name, size: sf.size }, currentRefs)
    );
    if (duplicateFound) {
      setUploadError({
        en: `Duplicate upload blocked: "${duplicateFound.name}" (same file name and size) is already in the upload list.`,
        hi: `डुप्लिकेट अपलोड रोका गया: "${duplicateFound.name}" (समान नाम और आकार) पहले से सूची में मौजूद है।`,
        kn: `ನಕಲಿ ಅಪ್‌ಲೋಡ್ ತಡೆಯಲಾಗಿದೆ: "${duplicateFound.name}" (ಒಂದೇ ಹೆಸರು ಮತ್ತು ಗಾತ್ರ) ಈಗಾಗಲೇ ಪಟ್ಟಿಯಲ್ಲಿದೆ.`,
      });
      return;
    }

    setActiveSampleStudent(studentId);
    const freshItems: QueuedUploadItem[] = sampleFiles.map((file, idx) => ({
      id: `sample-${studentId}-${Date.now()}-${idx}`,
      file,
      safeName: file.name,
      status: 'queued',
    }));

    setUploadItems(freshItems);
    const targetIds = new Set(freshItems.map((i) => i.id));
    // Immediately send synthetic sample PNGs through the real Gemini gate + extraction pipeline
    await runBatchOnTargets(freshItems, targetIds, true);
  };

  const handleSkipToManual = () => {
    setUploadError(null);
    if (uploadItems.length === 0) {
      setProvenance(createInitialProvenance('missing'));
    }
    setHasVisitedReview(true);
    setStep('review');
  };

  const handleUpdateFieldManual = <K extends ProfileFieldKey>(
    field: K,
    value: StudentProfile[K]
  ) => {
    setProfile((prev) => ({ ...prev, [field]: value }));
    setProvenance((prev) => ({
      ...prev,
      [field]: value === 'unknown' ? { kind: 'missing' } : { kind: 'manual' },
    }));
    if (value !== 'unknown') {
      setResolvedConflictFields((prev) => {
        const next = new Set(prev);
        next.add(field);
        return next;
      });
    }
  };

  const handleResolveConflictChoice = (
    field: ProfileFieldKey,
    value: string | number,
    sources: DocumentSourceRef[]
  ) => {
    setProfile((prev) => ({
      ...prev,
      [field]: value as StudentProfile[typeof field],
    }));
    setProvenance((prev) => ({
      ...prev,
      [field]: { kind: 'document', sources, confidence: 'high' },
    }));
    setResolvedConflictFields((prev) => {
      const next = new Set(prev);
      next.add(field);
      return next;
    });
  };

  const handleContinueToResults = () => {
    const { profile: cleanProfile } = sanitizeStudentProfile(
      profile as unknown as Record<string, unknown>
    );
    setProfile(cleanProfile);
    setShowPrintablePlan(false);
    setHasVisitedResults(true);
    setStep('results');
  };

  const handleToggleSchemeDoc = (schemeId: string, docName: string) => {
    setCheckedDocsByScheme((prev) => {
      const currentForScheme = prev[schemeId] ?? {};
      return {
        ...prev,
        [schemeId]: {
          ...currentForScheme,
          [docName]: !currentForScheme[docName],
        },
      };
    });
  };

  const handleStartOver = () => {
    handleClearAll();
    setCheckedDocsByScheme({});
    setChatMessages([]);
    setIsChatDrawerOpen(false);
    setShowPrintablePlan(false);
    setHasVisitedReview(false);
    setHasVisitedResults(false);
    setStep('upload');
  };

  const evaluations = useMemo(
    () => evaluateAllSchemes(profile, schemes, provenance),
    [profile, schemes, provenance]
  );

  const uploadedResults = useMemo(
    () =>
      uploadItems
        .map((i) => i.result)
        .filter((r): r is DocumentAnalysisResult => Boolean(r)),
    [uploadItems]
  );

  const cacheKey = `${lang}:${JSON.stringify(profile)}`;
  const activeAiBatch = aiExplanationsCache[cacheKey] ?? null;

  const loadAiExplanations = useCallback(async () => {
    if (aiExplanationsCache[cacheKey]) return;
    setAiBatchLoading(true);
    setAiBatchError(null);
    try {
      const resp = await requestBatchExplanations(lang, profile);
      setAiExplanationsCache((prev) => ({ ...prev, [cacheKey]: resp }));
    } catch (err: unknown) {
      const msg: TrilingualText =
        err instanceof TrilingualApiError
          ? err.trilingual
          : {
              en: 'Could not generate plain-language action plan right now. Please click Retry.',
              hi: 'अभी सरल व्याख्या तैयार नहीं हो सकी। कृपया पुनः प्रयास करें।',
              kn: 'ಈಗ ಸರಳ ವಿವರಣೆ ಸಿದ್ಧಪಡಿಸಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ. ದಯವಿಟ್ಟು ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.',
            };
      setAiBatchError(msg);
    } finally {
      setAiBatchLoading(false);
    }
  }, [aiExplanationsCache, cacheKey, lang, profile]);

  useEffect(() => {
    if (step === 'results' && !aiExplanationsCache[cacheKey]) {
      void loadAiExplanations();
    }
  }, [step, cacheKey, aiExplanationsCache, loadAiExplanations]);

  const handleDownloadIcs = () => {
    const icsText = buildDeadlinesIcsContent(evaluations, lang);
    const blob = new Blob([icsText], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'scheme-saathi-deadlines.ics';
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const hasAnalyzedAtLeastOne = uploadItems.some((i) => i.status === 'done');
  const unresolvedConflictCount = conflicts.filter(
    (c) => !resolvedConflictFields.has(c.field)
  ).length;

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF8F5] text-[#1C1917]">
      <Header
        lang={lang}
        onChangeLanguage={(nextLang) => setLang(nextLang)}
        textScale={textScale}
        onToggleTextScale={() =>
          setTextScale((prev) => (prev === 'normal' ? 'large' : 'normal'))
        }
        currentStep={step}
        canVisitReview={hasVisitedReview || hasAnalyzedAtLeastOne}
        canVisitResults={hasVisitedResults && unresolvedConflictCount === 0}
        onSelectStep={(target) => {
          setShowPrintablePlan(false);
          setStep(target);
        }}
      />

      <main className="flex-1">
        {step === 'upload' && (
          <UploadStep
            lang={lang}
            items={uploadItems}
            isAnalyzing={isAnalyzing}
            activeSampleStudent={activeSampleStudent}
            uploadError={uploadError}
            onAddFiles={handleAddFiles}
            onRemoveFile={handleRemoveFile}
            onClearAll={handleClearAll}
            onAnalyzeAll={handleAnalyzeAll}
            onRetrySingleFile={handleRetrySingleFile}
            onLoadSampleStudent={handleLoadSampleStudent}
            onSkipToManual={handleSkipToManual}
            onContinueToReview={() => {
              setHasVisitedReview(true);
              setStep('review');
            }}
            hasAnalyzedAtLeastOne={hasAnalyzedAtLeastOne}
          />
        )}

        {step === 'review' && (
          <ReviewStep
            lang={lang}
            profile={profile}
            provenance={provenance}
            conflicts={conflicts}
            resolvedConflictFields={resolvedConflictFields}
            flaggedFields={flaggedFields}
            onUpdateFieldManual={handleUpdateFieldManual}
            onResolveConflictChoice={handleResolveConflictChoice}
            onBackToUpload={() => setStep('upload')}
            onContinueToResults={handleContinueToResults}
          />
        )}

        {step === 'results' && !showPrintablePlan && (
          <ResultsStep
            lang={lang}
            profile={profile}
            provenance={provenance}
            schemes={schemes}
            uploadedResults={uploadedResults}
            evaluations={evaluations}
            linkStatuses={linkStatuses}
            checkedDocsByScheme={checkedDocsByScheme}
            onToggleSchemeDoc={handleToggleSchemeDoc}
            aiBatch={activeAiBatch}
            aiBatchLoading={aiBatchLoading}
            aiBatchError={aiBatchError}
            onRetryAiBatch={() => void loadAiExplanations()}
            onOpenPrintablePlan={() => setShowPrintablePlan(true)}
            onDownloadIcs={handleDownloadIcs}
            onEditProfile={() => setStep('review')}
            onStartOver={handleStartOver}
            chatMessages={chatMessages}
            onChatMessagesChange={setChatMessages}
          />
        )}

        {step === 'results' && showPrintablePlan && (
          <PrintableActionPlan
            lang={lang}
            profile={profile}
            provenance={provenance}
            evaluations={evaluations}
            aiBatch={activeAiBatch}
            linkStatuses={linkStatuses}
            checkedDocsByScheme={checkedDocsByScheme}
            onToggleSchemeDoc={handleToggleSchemeDoc}
            onDownloadIcs={handleDownloadIcs}
            onBackToResults={() => setShowPrintablePlan(false)}
          />
        )}
      </main>

      {/* Floating Multi-Turn Chatbot Launcher & Drawer on Upload / Review Steps */}
      {step !== 'results' && (
        <div className="no-print">
          {!isChatDrawerOpen && (
            <button
              type="button"
              id="floating-chat-launcher-btn"
              onClick={() => setIsChatDrawerOpen(true)}
              aria-haspopup="dialog"
              aria-expanded={isChatDrawerOpen}
              className="fixed right-4 bottom-4 z-40 inline-flex min-h-[48px] items-center gap-2 rounded-full bg-[#1E3A8A] px-4 py-3 text-sm font-semibold text-white shadow-lg transition-colors hover:bg-[#172E6E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A] sm:right-6 sm:bottom-6"
            >
              <MessageSquare className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{UI_COPY.chat.floatingBtn[lang]}</span>
            </button>
          )}

          {isChatDrawerOpen && (
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="assistant-drawer-title"
              className="fixed inset-0 z-50 flex items-end justify-end bg-stone-950/40 p-2 sm:p-5"
            >
              <div className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-xl border border-stone-200 bg-white shadow-2xl">
                <div className="flex items-center justify-between gap-3 border-b border-stone-200 bg-[#FAF8F5] px-4 py-3 sm:px-5">
                  <div className="flex items-center gap-2">
                    <MessageSquare className="h-5 w-5 text-[#1E3A8A]" aria-hidden="true" />
                    <h2
                      id="assistant-drawer-title"
                      className="text-base font-bold text-stone-900"
                    >
                      {UI_COPY.chat.drawerTitle[lang]}
                    </h2>
                  </div>
                  <button
                    type="button"
                    id="close-chat-drawer-btn"
                    onClick={() => setIsChatDrawerOpen(false)}
                    aria-label={UI_COPY.chat.closeDrawer[lang]}
                    className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-stone-200 bg-white text-stone-700 hover:bg-stone-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A]"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>

                <div className="overflow-y-auto p-4 sm:p-5">
                  <GroundedChatPanel
                    lang={lang}
                    profile={profile}
                    provenance={provenance}
                    schemeUrls={schemes.map((s) => s.source_url)}
                    messages={chatMessages}
                    onMessagesChange={setChatMessages}
                    hasConfirmedProfile={false}
                    variant="drawer"
                  />
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      <footer className="no-print border-t border-stone-200 bg-white py-5 text-center text-xs text-stone-500">
        <div className="mx-auto max-w-6xl px-4 sm:px-8">
          {lang === 'hi'
            ? 'स्कीम साथी · केवल मार्गदर्शन हेतु, कोई आधिकारिक प्राधिकरण नहीं · दस्तावेज़ केवल एक बार मेमोरी में पढ़े जाते हैं और कभी सहेजे नहीं जाते'
            : lang === 'kn'
              ? 'ಸ್ಕೀಮ್ ಸಾಥಿ · ಮಾರ್ಗದರ್ಶನಕ್ಕಾಗಿ ಮಾತ್ರ, ಅಧಿಕೃತ ಪ್ರಾಧಿಕಾರವಲ್ಲ · ದಾಖಲೆಗಳನ್ನು ಮೆಮೊರಿಯಲ್ಲಿ ಒಮ್ಮೆ ಮಾತ್ರ ಪ್ರಕ್ರಿಯೆಗೊಳಿಸಲಾಗುತ್ತದೆ ಮತ್ತು ಎಂದಿಗೂ ಸಂಗ್ರಹಿಸಲಾಗುವುದಿಲ್ಲ'
              : 'Scheme Saathi · Guidance only, not an official authority · Documents are processed once in memory and never stored'}
        </div>
      </footer>
    </div>
  );
}
