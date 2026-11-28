import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Camera,
  CheckCircle2,
  FileText,
  FileWarning,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  DocumentAnalysisResult,
  FileProcessStatus,
  Language,
  SampleStudentId,
  TrilingualText,
} from '../shared/types.ts';
import {
  FILE_STATUS_TEXT,
  SAMPLE_STUDENTS_META,
  UI_COPY,
} from '../i18n/translations.ts';

export interface QueuedUploadItem {
  id: string;
  file: File;
  safeName: string;
  status: FileProcessStatus;
  result?: DocumentAnalysisResult;
}

interface UploadStepProps {
  lang: Language;
  items: QueuedUploadItem[];
  isAnalyzing: boolean;
  activeSampleStudent: SampleStudentId | null;
  uploadError: TrilingualText | null;
  onAddFiles: (files: FileList | File[]) => Promise<void>;
  onRemoveFile: (id: string) => void;
  onClearAll: () => void;
  onAnalyzeAll: () => Promise<void>;
  onRetrySingleFile: (id: string) => Promise<void>;
  onLoadSampleStudent: (studentId: SampleStudentId) => Promise<void>;
  onSkipToManual: () => void;
  onContinueToReview: () => void;
  hasAnalyzedAtLeastOne: boolean;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function UploadStep({
  lang,
  items,
  isAnalyzing,
  activeSampleStudent,
  uploadError,
  onAddFiles,
  onRemoveFile,
  onClearAll,
  onAnalyzeAll,
  onRetrySingleFile,
  onLoadSampleStudent,
  onSkipToManual,
  onContinueToReview,
  hasAnalyzedAtLeastOne,
}: UploadStepProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [loadingSampleId, setLoadingSampleId] = useState<SampleStudentId | null>(null);

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isAnalyzing) setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (isAnalyzing) return;
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      await onAddFiles(e.dataTransfer.files);
    }
  };

  const handlePickSample = async (studentId: SampleStudentId) => {
    setLoadingSampleId(studentId);
    try {
      await onLoadSampleStudent(studentId);
    } finally {
      setLoadingSampleId(null);
    }
  };

  const needsAnalysis = items.some((i) => i.status === 'queued');

  return (
    <section
      aria-labelledby="upload-step-heading"
      className="mx-auto max-w-4xl px-4 py-8 sm:px-8 sm:py-12"
    >
      {/* Editorial Intro */}
      <div className="max-w-2xl">
        <h1
          id="upload-step-heading"
          className="text-2xl font-bold tracking-tight text-stone-900 sm:text-4xl [text-wrap:balance]"
        >
          {UI_COPY.upload.heading[lang]}
        </h1>
        <p className="mt-3 text-base leading-relaxed text-stone-600">
          {UI_COPY.upload.subheading[lang]}
        </p>
      </div>

      {/* Pre-Upload Privacy Notice + 3-Student Sample Picker */}
      <div
        role="region"
        aria-label={UI_COPY.upload.privacyTitle[lang]}
        className="mt-6 rounded-xl border border-stone-200 bg-white p-5 sm:p-6"
      >
        <div className="flex items-start gap-3.5">
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#1E3A8A]" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <h2 className="text-sm font-semibold text-stone-900">
              {UI_COPY.upload.privacyTitle[lang]}
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-stone-600">
              {UI_COPY.upload.privacyBody[lang]}
            </p>
          </div>
        </div>

        {/* Load Sample Student Picker (SYNTHETIC SAMPLE DATA) */}
        <div className="mt-5 border-t border-stone-200 pt-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="text-sm font-semibold text-stone-900">
              {UI_COPY.upload.samplePickerHeading[lang]}
            </h3>
            <button
              type="button"
              disabled={isAnalyzing}
              onClick={onSkipToManual}
              className="inline-flex min-h-[44px] items-center gap-1.5 px-2 py-1 text-sm font-semibold text-[#1E3A8A] underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A] disabled:opacity-50 whitespace-nowrap"
            >
              <span>{UI_COPY.upload.manualEntry[lang]}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
          <p className="mt-1 text-xs sm:text-sm text-stone-500">
            {UI_COPY.upload.samplePickerHint[lang]}
          </p>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
            {SAMPLE_STUDENTS_META.map((sample) => {
              const isSelected = activeSampleStudent === sample.id;
              const isBusy = loadingSampleId === sample.id;
              return (
                <button
                  key={sample.id}
                  type="button"
                  disabled={isAnalyzing || loadingSampleId !== null}
                  onClick={() => handlePickSample(sample.id)}
                  className={`flex min-h-[96px] flex-col items-start justify-between rounded-lg border p-3.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A] disabled:opacity-60 ${
                    isSelected
                      ? 'border-[#1E3A8A] bg-blue-50/40'
                      : 'border-stone-200 bg-stone-50/60 hover:border-stone-300 hover:bg-stone-100/70'
                  }`}
                >
                  <div className="w-full">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#1E3A8A]">
                        SYNTHETIC SAMPLE DATA
                      </span>
                      {isBusy && (
                        <Loader2
                          className="h-3.5 w-3.5 shrink-0 animate-spin text-[#1E3A8A]"
                          aria-hidden="true"
                        />
                      )}
                    </div>
                    <p className="mt-1 text-sm font-bold text-stone-900">
                      {sample.title[lang]}
                    </p>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-stone-600">
                    {sample.subtitle[lang]}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Plain-Language Error Banner (duplicate, magic-byte, oversized, rate-limit, etc.) */}
      {uploadError && (
        <div
          role="alert"
          className="mt-6 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50/80 p-4 text-red-900"
        >
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-700" aria-hidden="true" />
          <p className="text-sm font-medium leading-relaxed">{uploadError[lang]}</p>
        </div>
      )}

      {/* Drag-and-Drop + File & Mobile Camera Controls */}
      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`mt-6 rounded-xl border-2 border-dashed p-6 sm:p-10 text-center transition-colors ${
          isDragging
            ? 'border-[#1E3A8A] bg-blue-50/50'
            : 'border-stone-300 bg-white hover:border-stone-400'
        }`}
      >
        <input
          ref={fileInputRef}
          id="document-file-input"
          type="file"
          multiple
          tabIndex={-1}
          aria-hidden="true"
          accept="image/png,image/jpeg,application/pdf"
          className="sr-only"
          onChange={async (e) => {
            if (e.target.files && e.target.files.length > 0) {
              await onAddFiles(e.target.files);
              e.target.value = '';
            }
          }}
        />
        <input
          ref={cameraInputRef}
          id="camera-capture-input"
          type="file"
          tabIndex={-1}
          aria-hidden="true"
          accept="image/jpeg,image/png"
          capture="environment"
          className="sr-only"
          onChange={async (e) => {
            if (e.target.files && e.target.files.length > 0) {
              await onAddFiles(e.target.files);
              e.target.value = '';
            }
          }}
        />

        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-stone-100 text-stone-700">
          <Upload className="h-6 w-6" aria-hidden="true" />
        </div>

        <h2 className="mt-4 text-lg font-semibold text-stone-900">
          {UI_COPY.upload.dropTitle[lang]}
        </h2>
        <p className="mt-1.5 text-xs sm:text-sm text-stone-500">
          {UI_COPY.upload.dropFormats[lang]}
        </p>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            disabled={isAnalyzing || items.length >= 5}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex min-h-[48px] items-center gap-2 rounded-lg bg-[#1E3A8A] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#172E6E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A] disabled:opacity-50 whitespace-nowrap"
          >
            <Upload className="h-4 w-4" aria-hidden="true" />
            <span>{UI_COPY.upload.chooseFiles[lang]}</span>
          </button>

          <button
            type="button"
            disabled={isAnalyzing || items.length >= 5}
            onClick={() => cameraInputRef.current?.click()}
            className="inline-flex min-h-[48px] items-center gap-2 rounded-lg border border-stone-300 bg-white px-5 py-2.5 text-sm font-semibold text-stone-800 transition-colors hover:bg-stone-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A] disabled:opacity-50 whitespace-nowrap"
          >
            <Camera className="h-4 w-4 text-stone-700" aria-hidden="true" />
            <span>{UI_COPY.upload.takePhoto[lang]}</span>
          </button>
        </div>
      </div>

      {/* Per-File Status Queue (Waiting / Reading / Done / Could not read / Wrong type / Specific Error + Retry) */}
      {items.length > 0 && (
        <div className="mt-8 rounded-xl border border-stone-200 bg-white p-5 sm:p-6">
          <div className="flex items-center justify-between gap-4 border-b border-stone-200 pb-4">
            <h3 className="text-base font-semibold text-stone-900">
              {UI_COPY.upload.selectedFilesHeading[lang]}{' '}
              <span className="font-mono-tabular text-sm font-normal text-stone-500">
                ({items.length}/5)
              </span>
            </h3>

            <button
              type="button"
              disabled={isAnalyzing}
              onClick={onClearAll}
              className="min-h-[44px] px-3 text-sm font-medium text-stone-600 transition-colors hover:text-red-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A] disabled:opacity-50 whitespace-nowrap"
            >
              {UI_COPY.upload.clearAll[lang]}
            </button>
          </div>

          <ul aria-live="polite" className="divide-y divide-stone-200">
            {items.map((item) => {
              const statusLabel = FILE_STATUS_TEXT[item.status][lang];
              const canRetry =
                !isAnalyzing &&
                (item.status === 'could_not_read' || item.status === 'error');

              return (
                <li key={item.id} className="py-4 first:pt-4 last:pb-0">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 text-sm">
                        <span className="font-semibold text-stone-900 truncate max-w-[260px] sm:max-w-sm">
                          {item.safeName}
                        </span>
                        <span aria-hidden="true" className="text-stone-400">
                          ·
                        </span>
                        <span className="font-mono-tabular text-xs text-stone-500">
                          {formatBytes(item.file.size)}
                        </span>
                        {item.result?.documentTypeLabel && (
                          <>
                            <span aria-hidden="true" className="text-stone-400">
                              ·
                            </span>
                            <span className="text-xs text-stone-600">
                              {item.result.documentTypeLabel[lang]}
                            </span>
                          </>
                        )}
                      </div>

                      {/* Accessible semantic status + specific error message */}
                      <div className="mt-1.5 flex items-start gap-2 text-xs sm:text-sm">
                        {item.status === 'reading' && (
                          <Loader2
                            className="mt-0.5 h-4 w-4 shrink-0 animate-spin text-[#1E3A8A]"
                            aria-hidden="true"
                          />
                        )}
                        {item.status === 'done' && (
                          <CheckCircle2
                            className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700"
                            aria-hidden="true"
                          />
                        )}
                        {(item.status === 'could_not_read' ||
                          item.status === 'wrong_type') && (
                          <FileWarning
                            className="mt-0.5 h-4 w-4 shrink-0 text-amber-700"
                            aria-hidden="true"
                          />
                        )}
                        {item.status === 'error' && (
                          <AlertCircle
                            className="mt-0.5 h-4 w-4 shrink-0 text-red-700"
                            aria-hidden="true"
                          />
                        )}
                        {item.status === 'queued' && (
                          <FileText
                            className="mt-0.5 h-4 w-4 shrink-0 text-stone-500"
                            aria-hidden="true"
                          />
                        )}

                        <div className="min-w-0 flex-1">
                          <span
                            className={`font-semibold ${
                              item.status === 'done'
                                ? 'text-emerald-800'
                                : item.status === 'reading'
                                  ? 'text-[#1E3A8A]'
                                  : item.status === 'queued'
                                    ? 'text-stone-600'
                                    : item.status === 'error'
                                      ? 'text-red-800'
                                      : 'text-amber-800'
                            }`}
                          >
                            {statusLabel}
                          </span>

                          {item.result?.message && (
                            <span className="text-stone-700">
                              {' — '}
                              {item.result.message[lang]}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {canRetry && (
                        <button
                          type="button"
                          onClick={() => onRetrySingleFile(item.id)}
                          aria-label={`${UI_COPY.upload.retryFile[lang]} ${item.safeName}`}
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-stone-300 bg-stone-50 px-3.5 py-2 text-xs font-semibold text-stone-800 transition-colors hover:bg-stone-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A] whitespace-nowrap"
                        >
                          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{UI_COPY.upload.retryFile[lang]}</span>
                        </button>
                      )}

                      <button
                        type="button"
                        disabled={isAnalyzing}
                        onClick={() => onRemoveFile(item.id)}
                        aria-label={`${UI_COPY.upload.removeFile[lang]} ${item.safeName}`}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-stone-200 px-3 py-2 text-xs font-medium text-stone-600 transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A] disabled:opacity-50 whitespace-nowrap"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                        <span>{UI_COPY.upload.removeFile[lang]}</span>
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>

          {/* Primary Action Bar */}
          <div className="mt-6 flex flex-wrap items-center justify-end gap-3 border-t border-stone-200 pt-5">
            {needsAnalysis || isAnalyzing ? (
              <button
                type="button"
                disabled={isAnalyzing}
                onClick={onAnalyzeAll}
                className="inline-flex min-h-[48px] w-full sm:w-auto items-center justify-center gap-2 rounded-lg bg-[#1E3A8A] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#172E6E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A] disabled:opacity-60 whitespace-nowrap"
              >
                {isAnalyzing ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>{UI_COPY.upload.analyzingButton[lang]}</span>
                  </>
                ) : (
                  <>
                    <span>{UI_COPY.upload.analyzeButton[lang]}</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </>
                )}
              </button>
            ) : hasAnalyzedAtLeastOne ? (
              <button
                type="button"
                onClick={onContinueToReview}
                className="inline-flex min-h-[48px] w-full sm:w-auto items-center justify-center gap-2 rounded-lg bg-[#1E3A8A] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#172E6E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A] whitespace-nowrap"
              >
                <span>{UI_COPY.upload.continueToReview[lang]}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            ) : (
              <button
                type="button"
                disabled={isAnalyzing}
                onClick={onAnalyzeAll}
                className="inline-flex min-h-[48px] w-full sm:w-auto items-center justify-center gap-2 rounded-lg bg-[#1E3A8A] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#172E6E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A] disabled:opacity-60 whitespace-nowrap"
              >
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                <span>{UI_COPY.upload.analyzeButton[lang]}</span>
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
