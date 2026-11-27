import React, { useState } from 'react';
import {
  AlertCircle,
  ExternalLink,
  Info,
  Loader2,
  MessageSquare,
  RefreshCw,
  Send,
} from 'lucide-react';
import type {
  GroundedChatMessage,
  Language,
  ProfileProvenanceMap,
  StudentProfile,
  TrilingualText,
} from '../shared/types.ts';
import { UI_COPY } from '../i18n/translations.ts';
import { sendGroundedChatQuestion, TrilingualApiError } from '../utils/apiClient.ts';

interface GroundedChatPanelProps {
  lang: Language;
  profile: StudentProfile;
  provenance: ProfileProvenanceMap;
}

export function GroundedChatPanel({ lang, profile, provenance }: GroundedChatPanelProps) {
  const [messages, setMessages] = useState<GroundedChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<TrilingualText | null>(null);
  const [lastFailedQuestion, setLastFailedQuestion] = useState<string | null>(null);

  const askQuestion = async (rawQuestion: string) => {
    const trimmed = rawQuestion.trim();
    if (!trimmed || isSending) return;

    setError(null);
    setLastFailedQuestion(null);

    const userMsg: GroundedChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: trimmed,
    };

    const historyForApi = messages.map((m) => ({ role: m.role, text: m.text }));
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setIsSending(true);

    try {
      const resp = await sendGroundedChatQuestion({
        lang,
        question: trimmed,
        history: historyForApi,
        profile,
        provenance,
      });

      const assistantMsg: GroundedChatMessage = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        text: resp.answer,
        officialLinks: resp.officialLinks,
        isOutOfScope: resp.isOutOfScope,
        modelUsed: resp.modelUsed,
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err: unknown) {
      const msg: TrilingualText =
        err instanceof TrilingualApiError
          ? err.trilingual
          : {
              en: 'Could not answer your question right now. Please click Retry.',
              hi: 'अभी आपके प्रश्न का उत्तर नहीं दिया जा सका। कृपया पुनः प्रयास करें।',
              kn: 'ಈಗ ನಿಮ್ಮ ಪ್ರಶ್ನೆಗೆ ಉತ್ತರಿಸಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ. ದಯವಿಟ್ಟು ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.',
            };
      setError(msg);
      setLastFailedQuestion(trimmed);
    } finally {
      setIsSending(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await askQuestion(input);
  };

  const handleRetry = async () => {
    if (!lastFailedQuestion || isSending) return;
    const questionToRetry = lastFailedQuestion;
    // Remove the trailing unanswered user message so we don't duplicate it
    setMessages((prev) =>
      prev.length > 0 && prev[prev.length - 1].role === 'user' ? prev.slice(0, -1) : prev
    );
    await askQuestion(questionToRetry);
  };

  return (
    <section
      aria-labelledby="grounded-chat-heading"
      className="mt-10 rounded-xl border border-stone-200 bg-white p-5 sm:p-7"
    >
      <div className="flex items-start gap-3">
        <MessageSquare className="mt-1 h-5 w-5 shrink-0 text-[#1E3A8A]" aria-hidden="true" />
        <div>
          <h2 id="grounded-chat-heading" className="text-lg sm:text-xl font-bold text-stone-900">
            {UI_COPY.chat.heading[lang]}
          </h2>
          <p className="mt-1 text-xs sm:text-sm leading-relaxed text-stone-600">
            {UI_COPY.chat.subheading[lang]}
          </p>
        </div>
      </div>

      {/* Starter Questions */}
      <div className="mt-4 flex flex-wrap gap-2">
        {UI_COPY.chat.starters.map((starter, idx) => (
          <button
            key={idx}
            type="button"
            disabled={isSending}
            onClick={() => askQuestion(starter[lang])}
            className="min-h-[40px] rounded-lg border border-stone-200 bg-stone-50 px-3.5 py-2 text-left text-xs sm:text-sm font-medium text-stone-800 transition-colors hover:border-stone-300 hover:bg-stone-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A] disabled:opacity-50"
          >
            {starter[lang]}
          </button>
        ))}
      </div>

      {/* Conversation Thread */}
      {messages.length > 0 && (
        <div
          aria-live="polite"
          className="mt-5 space-y-4 border-t border-stone-200 pt-5"
        >
          {messages.map((m) => (
            <div
              key={m.id}
              className={`rounded-lg p-4 text-sm leading-relaxed ${
                m.role === 'user'
                  ? 'bg-stone-100 text-stone-900 sm:ml-8'
                  : 'border border-stone-200 bg-[#FAF8F5] text-stone-800 sm:mr-8'
              }`}
            >
              <div className="mb-1 flex items-center justify-between gap-2 text-xs font-semibold text-stone-500">
                <span>
                  {m.role === 'user'
                    ? lang === 'hi'
                      ? 'आपका प्रश्न'
                      : lang === 'kn'
                        ? 'ನಿಮ್ಮ ಪ್ರಶ್ನೆ'
                        : 'You'
                    : UI_COPY.brandName[lang]}
                </span>
                {m.modelUsed && (
                  <span className="font-mono-tabular text-[11px] font-normal text-stone-400">
                    {m.modelUsed}
                  </span>
                )}
              </div>

              {m.isOutOfScope && (
                <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-amber-800">
                  <Info className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    {lang === 'hi'
                      ? 'सत्यापित डेटा से बाहर का विषय — आधिकारिक पोर्टल देखें'
                      : lang === 'kn'
                        ? 'ಪರಿಶೀಲಿಸಿದ ಡೇಟಾದ ಹೊರಗಿನ ಮಾಹಿತಿ — ಅಧಿಕೃತ ಪೋರ್ಟಲ್ ನೋಡಿ'
                        : 'Outside verified Scheme Saathi dataset — refer to official portal'}
                  </span>
                </div>
              )}

              <p className="whitespace-pre-line">{m.text}</p>

              {m.officialLinks && m.officialLinks.length > 0 && (
                <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-stone-200/80 pt-2.5">
                  {m.officialLinks.map((url) => (
                    <a
                      key={url}
                      href={url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[36px] items-center gap-1.5 text-xs font-semibold text-[#1E3A8A] underline underline-offset-4 hover:text-[#172E6E]"
                    >
                      <span>{url}</span>
                      <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    </a>
                  ))}
                </div>
              )}
            </div>
          ))}

          {isSending && (
            <div className="flex items-center gap-2 text-xs sm:text-sm text-stone-600">
              <Loader2 className="h-4 w-4 animate-spin text-[#1E3A8A]" aria-hidden="true" />
              <span>
                {lang === 'hi'
                  ? 'आपके परिणामों के आधार पर उत्तर तैयार किया जा रहा है…'
                  : lang === 'kn'
                    ? 'ನಿಮ್ಮ ಫಲಿತಾಂಶಗಳ ಆಧಾರದ ಮೇಲೆ ಉತ್ತರ ಸಿದ್ಧಪಡಿಸಲಾಗುತ್ತಿದೆ…'
                    : 'Checking your grounded profile and scheme rules…'}
              </span>
            </div>
          )}
        </div>
      )}

      {/* Error + Retry */}
      {error && (
        <div
          role="alert"
          className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50/80 p-3.5 text-xs sm:text-sm text-red-900"
        >
          <div className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" aria-hidden="true" />
            <span>{error[lang]}</span>
          </div>
          {lastFailedQuestion && (
            <button
              type="button"
              onClick={handleRetry}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md border border-red-300 bg-white px-3 py-1.5 text-xs font-semibold text-red-800 hover:bg-red-50 whitespace-nowrap"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{UI_COPY.upload.retryFile[lang]}</span>
            </button>
          )}
        </div>
      )}

      {/* Input Form */}
      <form onSubmit={handleSubmit} className="mt-5 flex flex-col gap-2.5 sm:flex-row">
        <label htmlFor="grounded-chat-input" className="sr-only">
          {UI_COPY.chat.heading[lang]}
        </label>
        <input
          id="grounded-chat-input"
          type="text"
          maxLength={500}
          value={input}
          disabled={isSending}
          onChange={(e) => setInput(e.target.value)}
          placeholder={UI_COPY.chat.placeholder[lang]}
          className="min-h-[48px] flex-1 rounded-lg border border-stone-300 bg-white px-4 py-2.5 text-sm sm:text-base text-stone-900 focus:border-[#1E3A8A] focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/20 disabled:opacity-60"
        />
        <button
          type="submit"
          disabled={isSending || input.trim().length === 0}
          className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-lg bg-[#1E3A8A] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#172E6E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A] disabled:opacity-50 whitespace-nowrap shrink-0"
        >
          {isSending ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <Send className="h-4 w-4" aria-hidden="true" />
          )}
          <span>{UI_COPY.chat.sendBtn[lang]}</span>
        </button>
      </form>
    </section>
  );
}
