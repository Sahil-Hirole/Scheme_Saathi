import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AudioLines,
  ExternalLink,
  Globe,
  HelpCircle,
  Info,
  Loader2,
  MessageSquare,
  Mic,
  MicOff,
  RefreshCw,
  Send,
  Square,
  X,
} from 'lucide-react';
import type {
  ChatMode,
  ChatTaskType,
  GroundedChatMessage,
  Language,
  ProfileProvenanceMap,
  StudentProfile,
  TrilingualText,
} from '../shared/types.ts';
import {
  buildAllowedUrlSet,
  matchAllowedSchemeUrl,
  parseChatResponseBlocks,
} from '../shared/chatFormatting.ts';
import { UI_COPY } from '../i18n/translations.ts';
import { sendGroundedChatQuestion, TrilingualApiError } from '../utils/apiClient.ts';
import {
  getSpeechRecognitionUnsupportedReason,
  useAudioRecorder,
  useSpeechRecognition,
  useSpeechSynthesis,
} from '../utils/useSpeech.ts';
import { ReadAloudControls } from './ReadAloudControls.tsx';

interface GroundedChatPanelProps {
  lang: Language;
  profile: StudentProfile;
  provenance: ProfileProvenanceMap;
  schemeUrls: string[];
  messages?: GroundedChatMessage[];
  onMessagesChange?: React.Dispatch<React.SetStateAction<GroundedChatMessage[]>>;
  hasConfirmedProfile?: boolean;
  variant?: 'inline' | 'drawer';
}

const CHAT_TASK_OPTIONS: ChatTaskType[] = [
  'general',
  'fast',
  'complex',
  'deep_reasoning',
  'web_search',
];

function renderTextWithAllowedSeparateLinks(
  text: string,
  allowedMap: Map<string, string>
): React.ReactNode {
  const urlRegex = /(https?:\/\/[^\s<>()"']+)/gi;
  const parts = text.split(urlRegex);

  return parts.map((part, idx) => {
    if (/^https?:\/\//i.test(part)) {
      const canonical = matchAllowedSchemeUrl(part, allowedMap);
      if (canonical) {
        return (
          <span key={idx} className="mt-1.5 block">
            <a
              href={canonical}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-semibold text-[#1E3A8A] underline underline-offset-4 hover:text-[#172E6E] break-all"
            >
              <span>{canonical}</span>
              <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            </a>
          </span>
        );
      }
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

export function GroundedChatPanel({
  lang,
  profile,
  provenance,
  schemeUrls,
  messages: externalMessages,
  onMessagesChange,
  hasConfirmedProfile = true,
  variant = 'inline',
}: GroundedChatPanelProps) {
  const [localMessages, setLocalMessages] = useState<GroundedChatMessage[]>([]);
  const messages = externalMessages ?? localMessages;
  const setMessages = onMessagesChange ?? setLocalMessages;

  const [input, setInput] = useState('');
  const [chatMode, setChatMode] = useState<ChatMode>('standard');
  const [taskType, setTaskType] = useState<ChatTaskType>('general');
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<TrilingualText | null>(null);
  const [lastFailedQuestion, setLastFailedQuestion] = useState<{
    question: string;
    mode: ChatMode;
    taskType: ChatTaskType;
  } | null>(null);

  const inputRef = useRef<HTMLInputElement>(null);
  const threadScrollRef = useRef<HTMLDivElement>(null);
  const isDrawer = variant === 'drawer';
  const allowedUrlMap = useMemo(() => buildAllowedUrlSet(schemeUrls), [schemeUrls]);

  const speech = useSpeechRecognition(lang, (spokenText) => {
    setInput(spokenText.slice(0, 500));
  });
  const audioRecorder = useAudioRecorder(lang, (transcribedText) => {
    setInput(transcribedText.slice(0, 500));
  });
  const tts = useSpeechSynthesis(lang);

  useEffect(() => {
    if (threadScrollRef.current) {
      threadScrollRef.current.scrollTop = threadScrollRef.current.scrollHeight;
    }
  }, [messages.length, isSending]);

  const askQuestion = async (
    rawQuestion: string,
    modeOverride?: ChatMode,
    taskOverride?: ChatTaskType
  ) => {
    const trimmed = rawQuestion.trim().slice(0, 500);
    if (!trimmed || isSending) return;

    const effectiveMode = modeOverride ?? chatMode;
    const effectiveTask = taskOverride ?? taskType;
    setError(null);
    setLastFailedQuestion(null);

    const userMsg: GroundedChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: trimmed,
    };

    // Keep last 10 turns in memory only for follow-up context
    const historyForApi = messages
      .slice(-10)
      .map((m) => ({ role: m.role, text: m.text }));

    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    speech.clearDictatedDraft();
    audioRecorder.clearRecordedDraft();
    setIsSending(true);

    try {
      const resp = await sendGroundedChatQuestion({
        lang,
        question: trimmed,
        history: historyForApi,
        profile,
        provenance,
        mode: effectiveMode,
        taskType: effectiveTask,
        hasConfirmedProfile,
      });

      const assistantMsg: GroundedChatMessage = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        text: resp.answer,
        officialLinks: resp.officialLinks,
        groundingSources: resp.groundingSources,
        suggestedFollowUps: resp.suggestedFollowUps,
        isOutOfScope: resp.isOutOfScope,
        modelUsed: resp.modelUsed,
        taskUsed: resp.taskUsed ?? effectiveTask,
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
      setLastFailedQuestion({
        question: trimmed,
        mode: effectiveMode,
        taskType: effectiveTask,
      });
    } finally {
      setIsSending(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await askQuestion(input, chatMode, taskType);
  };

  const handleRetry = async () => {
    if (!lastFailedQuestion || isSending) return;
    const { question, mode, taskType: failedTask } = lastFailedQuestion;
    setMessages((prev) =>
      prev.length > 0 && prev[prev.length - 1].role === 'user' ? prev.slice(0, -1) : prev
    );
    await askQuestion(question, mode, failedTask);
  };

  const handleQuickChipClick = (chip: (typeof UI_COPY.chat.quickModes)[number]) => {
    if (chip.mode === 'stuck') {
      setChatMode('stuck');
      setTaskType('complex');
      setTimeout(() => inputRef.current?.focus(), 0);
      return;
    }
    setChatMode('standard');
    const nextTask: ChatTaskType = taskType === 'web_search' ? 'general' : taskType;
    setTaskType(nextTask);
    void askQuestion(chip.question[lang], 'standard', nextTask);
  };

  const handleWebSearchChipClick = () => {
    setChatMode('standard');
    setTaskType('web_search');
    void askQuestion(UI_COPY.chat.webSearchQuickChip.question[lang], 'standard', 'web_search');
  };

  const visibleQuickModes = hasConfirmedProfile
    ? UI_COPY.chat.quickModes
    : UI_COPY.chat.quickModes.filter((chip) => chip.id !== 'rejected');

  const latestAssistantId = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i].role === 'assistant') return messages[i].id;
    }
    return null;
  }, [messages]);

  const inputId = isDrawer ? 'drawer-chat-input' : 'grounded-chat-input';
  const taskSelectId = isDrawer ? 'drawer-chat-task-select' : 'grounded-chat-task-select';

  return (
    <section
      aria-labelledby={isDrawer ? undefined : 'grounded-chat-heading'}
      className={
        isDrawer
          ? 'flex flex-col'
          : 'mt-10 rounded-xl border border-stone-200 bg-white p-5 sm:p-7'
      }
    >
      {!isDrawer ? (
        <div className="flex items-start gap-3">
          <MessageSquare className="mt-1 h-5 w-5 shrink-0 text-[#1E3A8A]" aria-hidden="true" />
          <div>
            <h2 id="grounded-chat-heading" className="text-lg sm:text-xl font-bold text-stone-900">
              {UI_COPY.chat.heading[lang]}
            </h2>
            <p className="mt-1 text-xs sm:text-sm leading-relaxed text-stone-600">
              {hasConfirmedProfile
                ? UI_COPY.chat.subheading[lang]
                : UI_COPY.chat.subheadingNoProfile[lang]}
            </p>
          </div>
        </div>
      ) : (
        <p className="text-xs leading-relaxed text-stone-600">
          {UI_COPY.chat.subheadingNoProfile[lang]}
        </p>
      )}

      {/* Assistant Role & Model Routing Selector */}
      <div className="mt-4 flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between">
        <label htmlFor={taskSelectId} className="text-xs font-semibold text-stone-700 shrink-0">
          {UI_COPY.chat.taskRoleLabel[lang]}
        </label>
        <select
          id={taskSelectId}
          value={taskType}
          disabled={isSending}
          onChange={(e) => setTaskType(e.target.value as ChatTaskType)}
          className="min-h-[40px] w-full sm:w-auto max-w-full rounded-lg border border-stone-300 bg-stone-50 px-3 py-1.5 text-xs font-semibold text-stone-800 focus:border-[#1E3A8A] focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/20 disabled:opacity-60"
        >
          {CHAT_TASK_OPTIONS.map((opt) => (
            <option key={opt} value={opt}>
              {UI_COPY.chat.taskRoles[opt][lang]}
            </option>
          ))}
        </select>
      </div>

      {/* Quick-Mode Chips + Google Search Chip */}
      <div className="mt-3 flex flex-wrap gap-2">
        {visibleQuickModes.map((chip) => {
          const isStuckActive = chip.mode === 'stuck' && chatMode === 'stuck';
          return (
            <button
              key={chip.id}
              type="button"
              disabled={isSending}
              aria-pressed={chip.mode === 'stuck' ? isStuckActive : undefined}
              onClick={() => handleQuickChipClick(chip)}
              className={`min-h-[44px] rounded-lg border px-3.5 py-2 text-left text-xs sm:text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A] disabled:opacity-50 ${
                isStuckActive
                  ? 'border-[#1E3A8A] bg-blue-50 text-[#1E3A8A]'
                  : 'border-stone-200 bg-stone-50 text-stone-800 hover:border-stone-300 hover:bg-stone-100'
              }`}
            >
              {chip.label[lang]}
            </button>
          );
        })}

        <button
          type="button"
          disabled={isSending}
          aria-pressed={taskType === 'web_search'}
          onClick={handleWebSearchChipClick}
          className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border px-3.5 py-2 text-left text-xs sm:text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A] disabled:opacity-50 ${
            taskType === 'web_search'
              ? 'border-[#1E3A8A] bg-blue-50 text-[#1E3A8A]'
              : 'border-stone-200 bg-stone-50 text-stone-800 hover:border-stone-300 hover:bg-stone-100'
          }`}
        >
          <Globe className="h-4 w-4 shrink-0 text-[#1E3A8A]" aria-hidden="true" />
          <span>{UI_COPY.chat.webSearchQuickChip.label[lang]}</span>
        </button>
      </div>

      {/* "I'm stuck" Guided Helper Banner */}
      {chatMode === 'stuck' && (
        <div className="mt-4 rounded-lg border border-blue-200 bg-blue-50/60 p-4 text-xs sm:text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-semibold text-[#1E3A8A]">
              <HelpCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{UI_COPY.chat.stuckModeTitle[lang]}</span>
            </span>
            <button
              type="button"
              onClick={() => {
                setChatMode('standard');
                if (taskType === 'complex') setTaskType('general');
              }}
              className="inline-flex min-h-[36px] items-center gap-1 text-xs font-semibold text-stone-600 hover:text-stone-900"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{UI_COPY.chat.stuckModeCancel[lang]}</span>
            </button>
          </div>
          <div className="mt-2.5 flex flex-wrap gap-2">
            {UI_COPY.chat.stuckExamples.map((ex, idx) => (
              <button
                key={idx}
                type="button"
                disabled={isSending}
                onClick={() => void askQuestion(ex[lang], 'stuck', 'complex')}
                className="min-h-[40px] rounded-md border border-blue-200 bg-white px-3 py-1.5 text-left text-xs font-medium text-stone-800 hover:bg-blue-50/40"
              >
                {ex[lang]}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Scrollable Multi-Turn Conversation Thread */}
      {messages.length > 0 && (
        <div
          ref={threadScrollRef}
          aria-live="polite"
          className={`mt-5 space-y-4 overflow-y-auto border-t border-stone-200 pt-4 pr-1 ${
            isDrawer ? 'max-h-[220px] sm:max-h-[300px]' : 'max-h-[440px]'
          }`}
        >
          {messages.map((m) => {
            const parsed =
              m.role === 'assistant'
                ? parseChatResponseBlocks(m.text, schemeUrls, m.officialLinks ?? [])
                : null;
            const isLatestAssistant = m.id === latestAssistantId;

            return (
              <div
                key={m.id}
                className={`rounded-lg p-4 text-sm leading-relaxed ${
                  m.role === 'user'
                    ? 'bg-stone-100 text-stone-900 sm:ml-8'
                    : 'border border-stone-200 bg-[#FAF8F5] text-stone-800 sm:mr-8'
                }`}
              >
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-stone-500">
                  <span>
                    {m.role === 'user'
                      ? lang === 'hi'
                        ? 'आपका प्रश्न'
                        : lang === 'kn'
                          ? 'ನಿಮ್ಮ ಪ್ರಶ್ನೆ'
                          : 'You'
                      : UI_COPY.brandName[lang]}
                  </span>

                  <div className="flex flex-wrap items-center gap-2">
                    {m.modelUsed && (
                      <span className="font-mono-tabular text-[11px] font-normal text-stone-500">
                        {m.modelUsed}
                        {m.taskUsed === 'web_search' ? ' · Google Search' : ''}
                      </span>
                    )}

                    {m.role === 'assistant' && (
                      <ReadAloudControls
                        id={m.id}
                        text={m.text}
                        lang={lang}
                        activeId={tts.activeId}
                        status={tts.status}
                        onPlay={tts.play}
                        onPause={tts.pause}
                        onResume={tts.resume}
                        onStop={tts.stop}
                      />
                    )}
                  </div>
                </div>

                {m.role === 'assistant' && m.isOutOfScope && (
                  <div className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold text-stone-700">
                    <Info className="h-3.5 w-3.5 shrink-0 text-[#1E3A8A]" aria-hidden="true" />
                    <span>{UI_COPY.chat.generalGuidanceBadge[lang]}</span>
                  </div>
                )}

                {m.role === 'user' || !parsed ? (
                  <p className="whitespace-pre-line">{m.text}</p>
                ) : (
                  <div className="space-y-2.5">
                    {parsed.blocks.map((block, blockIdx) => {
                      if (block.type === 'ordered_list') {
                        return (
                          <ol
                            key={blockIdx}
                            className="list-decimal space-y-1.5 pl-5 text-stone-800"
                          >
                            {block.items.map((item, itemIdx) => (
                              <li key={itemIdx}>
                                {renderTextWithAllowedSeparateLinks(item, allowedUrlMap)}
                              </li>
                            ))}
                          </ol>
                        );
                      }
                      if (block.type === 'unordered_list') {
                        return (
                          <ul
                            key={blockIdx}
                            className="list-disc space-y-1.5 pl-5 text-stone-800"
                          >
                            {block.items.map((item, itemIdx) => (
                              <li key={itemIdx}>
                                {renderTextWithAllowedSeparateLinks(item, allowedUrlMap)}
                              </li>
                            ))}
                          </ul>
                        );
                      }
                      return (
                        <p key={blockIdx} className="leading-relaxed text-stone-800">
                          {block.lines.map((line, lineIdx) => (
                            <React.Fragment key={lineIdx}>
                              {lineIdx > 0 && <br />}
                              {renderTextWithAllowedSeparateLinks(line, allowedUrlMap)}
                            </React.Fragment>
                          ))}
                        </p>
                      );
                    })}
                  </div>
                )}

                {tts.unavailableNoticeForId === m.id && (
                  <p className="mt-2 text-xs font-medium text-stone-600">
                    {UI_COPY.results.ttsUnavailableNote[lang]}
                  </p>
                )}

                {/* Official Links from schemes.json rendered on separate lines */}
                {parsed && parsed.allowedLinks.length > 0 && (
                  <div className="mt-3 space-y-1.5 border-t border-stone-200/80 pt-2.5">
                    {parsed.allowedLinks.map((url) => (
                      <div key={url}>
                        <a
                          href={url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-[36px] items-center gap-1.5 text-xs font-semibold text-[#1E3A8A] underline underline-offset-4 hover:text-[#172E6E] break-all"
                        >
                          <span>{url}</span>
                          <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        </a>
                      </div>
                    ))}
                  </div>
                )}

                {/* Google Search Grounding Sources (when Google Search tool returned groundingChunks) */}
                {m.role === 'assistant' && m.groundingSources && m.groundingSources.length > 0 && (
                  <div className="mt-3 border-t border-stone-200/80 pt-2.5">
                    <p className="text-xs font-semibold text-stone-700">
                      {UI_COPY.chat.webSearchSourcesHeading[lang]}:
                    </p>
                    <ul className="mt-1.5 space-y-1">
                      {m.groundingSources.map((src) => (
                        <li key={src.uri}>
                          <a
                            href={src.uri}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex min-h-[32px] items-center gap-1.5 text-xs font-semibold text-[#1E3A8A] underline underline-offset-4 hover:text-[#172E6E] break-all"
                          >
                            <span>{src.title}</span>
                            <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          </a>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Up to 3 Suggested Follow-Up Chips on the latest assistant reply */}
                {isLatestAssistant &&
                  m.suggestedFollowUps &&
                  m.suggestedFollowUps.length > 0 && (
                    <div className="mt-3 border-t border-stone-200/80 pt-3">
                      <p className="text-xs font-semibold text-stone-600">
                        {UI_COPY.chat.followUpsLabel[lang]}
                      </p>
                      <div className="mt-2 flex flex-wrap gap-2">
                        {m.suggestedFollowUps.map((followUp, fIdx) => (
                          <button
                            key={fIdx}
                            type="button"
                            disabled={isSending}
                            onClick={() => void askQuestion(followUp, 'standard', taskType)}
                            className="min-h-[40px] rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-left text-xs font-medium text-stone-800 hover:bg-stone-100 disabled:opacity-50"
                          >
                            {followUp}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
              </div>
            );
          })}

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
              onClick={() => void handleRetry()}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md border border-red-300 bg-white px-3 py-1.5 text-xs font-semibold text-red-800 hover:bg-red-50 whitespace-nowrap"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{UI_COPY.upload.retryFile[lang]}</span>
            </button>
          )}
        </div>
      )}

      {/* Input Form + Browser Dictation + Gemini Audio Transcription (editable, never auto-submitted) */}
      <form onSubmit={handleSubmit} className="mt-5 space-y-2">
        <div className="flex flex-col gap-2.5 sm:flex-row">
          <label htmlFor={inputId} className="sr-only">
            {UI_COPY.chat.heading[lang]}
          </label>
          <input
            ref={inputRef}
            id={inputId}
            type="text"
            maxLength={500}
            value={input}
            disabled={isSending}
            onChange={(e) => setInput(e.target.value)}
            placeholder={
              chatMode === 'stuck'
                ? UI_COPY.chat.stuckPlaceholder[lang]
                : UI_COPY.chat.placeholder[lang]
            }
            className="min-h-[48px] flex-1 rounded-lg border border-stone-300 bg-white px-4 py-2.5 text-sm sm:text-base text-stone-900 focus:border-[#1E3A8A] focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/20 disabled:opacity-60"
          />

          <div className="flex items-center gap-2 shrink-0">
            {speech.canUseMic && (
              <button
                type="button"
                id={isDrawer ? 'drawer-chat-voice-mic-btn' : 'chat-voice-mic-btn'}
                disabled={isSending || audioRecorder.isRecording || audioRecorder.isTranscribing}
                aria-pressed={speech.isListening}
                onClick={() =>
                  speech.isListening ? speech.stopListening() : speech.startListening(input)
                }
                aria-label={
                  speech.isListening
                    ? UI_COPY.review.micStop[lang]
                    : UI_COPY.review.micStart[lang]
                }
                title={
                  speech.isListening
                    ? UI_COPY.review.micStop[lang]
                    : UI_COPY.review.micStart[lang]
                }
                className={`inline-flex min-h-[48px] min-w-[48px] items-center justify-center rounded-lg border px-3 py-2 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A] disabled:opacity-50 ${
                  speech.isListening
                    ? 'border-red-300 bg-red-50 text-red-800 hover:bg-red-100'
                    : 'border-stone-300 bg-stone-50 text-stone-800 hover:bg-stone-100'
                }`}
              >
                {speech.isListening ? (
                  <MicOff className="h-4 w-4 animate-pulse" aria-hidden="true" />
                ) : (
                  <Mic className="h-4 w-4 text-[#1E3A8A]" aria-hidden="true" />
                )}
              </button>
            )}

            {audioRecorder.supported && (
              <button
                type="button"
                id={isDrawer ? 'drawer-chat-audio-btn' : 'chat-audio-mic-btn'}
                disabled={isSending || speech.isListening || audioRecorder.isTranscribing}
                aria-pressed={audioRecorder.isRecording}
                onClick={() =>
                  audioRecorder.isRecording
                    ? audioRecorder.stopRecording()
                    : void audioRecorder.startRecording(input)
                }
                aria-label={
                  audioRecorder.isRecording
                    ? UI_COPY.review.stopAndTranscribeBtn[lang]
                    : UI_COPY.review.recordAudioBtn[lang]
                }
                title={
                  audioRecorder.isRecording
                    ? UI_COPY.review.stopAndTranscribeBtn[lang]
                    : UI_COPY.review.recordAudioBtn[lang]
                }
                className={`inline-flex min-h-[48px] min-w-[48px] items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A] disabled:opacity-50 ${
                  audioRecorder.isRecording
                    ? 'border-red-300 bg-red-50 text-red-800 hover:bg-red-100'
                    : 'border-stone-300 bg-stone-50 text-stone-800 hover:bg-stone-100'
                }`}
              >
                {audioRecorder.isTranscribing ? (
                  <Loader2 className="h-4 w-4 animate-spin text-[#1E3A8A]" aria-hidden="true" />
                ) : audioRecorder.isRecording ? (
                  <>
                    <Square className="h-3.5 w-3.5 fill-current animate-pulse" aria-hidden="true" />
                    <span className="font-mono-tabular">{audioRecorder.recordingSeconds}s</span>
                  </>
                ) : (
                  <AudioLines className="h-4 w-4 text-[#1E3A8A]" aria-hidden="true" />
                )}
              </button>
            )}

            <button
              type="submit"
              disabled={isSending || input.trim().length === 0}
              className="inline-flex min-h-[48px] flex-1 sm:flex-initial items-center justify-center gap-2 rounded-lg bg-[#1E3A8A] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#172E6E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A] disabled:opacity-50 whitespace-nowrap"
            >
              {isSending ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Send className="h-4 w-4" aria-hidden="true" />
              )}
              <span>{UI_COPY.chat.sendBtn[lang]}</span>
            </button>
          </div>
        </div>

        {speech.isListening && (
          <p
            aria-live="polite"
            className="rounded-lg border border-red-200 bg-red-50/70 px-3 py-2 text-xs font-medium text-red-900"
          >
            {UI_COPY.review.listeningNow[lang]}
          </p>
        )}

        {audioRecorder.isRecording && (
          <p
            aria-live="polite"
            className="rounded-lg border border-red-200 bg-red-50/70 px-3 py-2 text-xs font-medium text-red-900"
          >
            {UI_COPY.review.recordingNow[lang]} ({audioRecorder.recordingSeconds}s / 60s)
          </p>
        )}

        {audioRecorder.isTranscribing && (
          <p
            aria-live="polite"
            className="flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50/60 px-3 py-2 text-xs font-medium text-[#1E3A8A]"
          >
            <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" aria-hidden="true" />
            <span>{UI_COPY.review.transcribingAudio[lang]}</span>
          </p>
        )}

        {audioRecorder.error && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50/80 p-3 text-xs text-red-900"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" aria-hidden="true" />
            <span>{audioRecorder.error[lang]}</span>
          </div>
        )}

        {!speech.isListening &&
          !audioRecorder.isRecording &&
          !audioRecorder.isTranscribing &&
          (speech.hasDictatedDraft || audioRecorder.hasRecordedDraft) &&
          input.trim().length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-blue-200 bg-blue-50/60 px-3 py-2 text-xs text-[#1E3A8A]">
              <span className="font-medium">
                {audioRecorder.hasRecordedDraft
                  ? UI_COPY.review.audioRecordedConfirmNote[lang]
                  : UI_COPY.chat.dictatedConfirmNote[lang]}
              </span>
              <button
                type="button"
                onClick={() => {
                  setInput('');
                  speech.clearDictatedDraft();
                  audioRecorder.clearRecordedDraft();
                  inputRef.current?.focus();
                }}
                className="inline-flex items-center gap-1 font-semibold underline underline-offset-4 hover:text-[#172E6E]"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{UI_COPY.review.clearTranscriptBtn[lang]}</span>
              </button>
            </div>
          )}

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-stone-500">
          <span className="max-w-xl">
            {!speech.canUseMic
              ? speech.error
                ? speech.error[lang]
                : getSpeechRecognitionUnsupportedReason(lang)[lang]
              : speech.error
                ? speech.error[lang]
                : UI_COPY.review.voicePrivacyNote[lang]}{' '}
            {audioRecorder.supported ? UI_COPY.review.audioPrivacyNote[lang] : ''}
          </span>
          <span className="font-mono-tabular shrink-0">{input.length}/500</span>
        </div>
      </form>
    </section>
  );
}
