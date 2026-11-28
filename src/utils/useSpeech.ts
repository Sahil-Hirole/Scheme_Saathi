import { useCallback, useEffect, useRef, useState } from 'react';
import type { Language, TrilingualText } from '../shared/types.ts';
import { transcribeAudioClip, TrilingualApiError } from './apiClient.ts';

export const SPEECH_LOCALE: Record<Language, string> = {
  en: 'en-IN',
  hi: 'hi-IN',
  kn: 'kn-IN',
};

/**
 * Pure helper: appends new recognized speech onto any existing typed prefix
 * without clobbering words already entered by the student.
 */
export function mergeSpeechTranscriptWithPrefix(
  prefix: string,
  spoken: string,
  maxLength = 500
): string {
  const cleanPrefix = prefix.trim();
  const cleanSpoken = spoken.trim();
  if (!cleanSpoken) return cleanPrefix.slice(0, maxLength);
  if (!cleanPrefix) return cleanSpoken.slice(0, maxLength);
  return `${cleanPrefix} ${cleanSpoken}`.slice(0, maxLength);
}

/**
 * Pure helper: composes a deterministic spoken explanation when AI explanations
 * are unavailable or not yet loaded, so Read Aloud always works on Results.
 */
export function buildDeterministicSchemeReadAloudText(params: {
  schemeName: string;
  verdictLabel: string;
  description: string;
  ruleSummaries: string[];
}): string {
  const parts = [params.schemeName, params.verdictLabel, params.description, ...params.ruleSummaries]
    .map((s) => s.trim().replace(/\.+$/, ''))
    .filter(Boolean);
  return parts.join('. ');
}

interface BrowserSpeechRecognitionAlternative {
  transcript: string;
  confidence: number;
}

interface BrowserSpeechRecognitionResult {
  isFinal: boolean;
  length: number;
  [index: number]: BrowserSpeechRecognitionAlternative;
}

interface BrowserSpeechRecognitionResultList {
  length: number;
  [index: number]: BrowserSpeechRecognitionResult;
}

interface BrowserSpeechRecognitionEvent extends Event {
  results: BrowserSpeechRecognitionResultList;
}

interface BrowserSpeechRecognitionErrorEvent extends Event {
  error: string;
}

interface BrowserSpeechRecognition extends EventTarget {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onresult: ((ev: BrowserSpeechRecognitionEvent) => void) | null;
  onerror: ((ev: BrowserSpeechRecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => BrowserSpeechRecognition;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

export function getSpeechRecognitionUnsupportedReason(lang: Language): TrilingualText {
  return {
    en:
      lang === 'en'
        ? 'Voice input (Web Speech API) is not supported in this browser. Please type your text instead.'
        : 'Voice input is not supported in this browser. Please type your text instead.',
    hi: 'इस ब्राउज़र में वॉइस इनपुट (Web Speech API) समर्थित नहीं है। कृपया टाइप करके दर्ज करें।',
    kn: 'ಈ ಬ್ರೌಸರ್‌ನಲ್ಲಿ ಧ್ವನಿ ಇನ್‌ಪುಟ್ (Web Speech API) ಬೆಂಬಲಿತವಾಗಿಲ್ಲ. ದಯವಿಟ್ಟು ಟೈಪ್ ಮಾಡಿ.',
  };
}

function mapSpeechRecognitionError(code: string): TrilingualText {
  if (code === 'not-allowed' || code === 'service-not-allowed') {
    return {
      en: 'Microphone permission was denied. Please allow mic access in your browser settings or type instead.',
      hi: 'माइक्रोफ़ोन की अनुमति अस्वीकार की गई। कृपया ब्राउज़र सेटिंग में अनुमति दें या टाइप करें।',
      kn: 'ಮೈಕ್ರೋಫೋನ್ ಅನುಮತಿಯನ್ನು ನಿರಾಕರಿಸಲಾಗಿದೆ. ದಯವಿಟ್ಟು ಬ್ರೌಸರ್ ಸೆಟ್ಟಿಂಗ್‌ಗಳಲ್ಲಿ ಅನುಮತಿ ನೀಡಿ ಅಥವಾ ಟೈಪ್ ಮಾಡಿ.',
    };
  }
  if (code === 'no-speech') {
    return {
      en: 'No speech was detected. Please try again and speak clearly near the microphone.',
      hi: 'कोई आवाज़ नहीं सुनाई दी। कृपया पुनः प्रयास करें और माइक्रोफ़ोन के पास स्पष्ट बोलें।',
      kn: 'ಯಾವುದೇ ಧ್ವನಿ ಕೇಳಿಸಲಿಲ್ಲ. ದಯವಿಟ್ಟು ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ ಮತ್ತು ಸ್ಪಷ್ಟವಾಗಿ ಮಾತನಾಡಿ.',
    };
  }
  if (code === 'language-not-supported') {
    return {
      en: 'Speech recognition is unavailable for the selected language in this browser. Please type instead.',
      hi: 'इस ब्राउज़र में चुनी गई भाषा के लिए वॉइस पहचान उपलब्ध नहीं है। कृपया टाइप करें।',
      kn: 'ಈ ಬ್ರೌಸರ್‌ನಲ್ಲಿ ಆಯ್ಕೆ ಮಾಡಿದ ಭಾಷೆಗೆ ಧ್ವನಿ ಗುರುತಿಸುವಿಕೆ ಲಭ್ಯವಿಲ್ಲ. ದಯವಿಟ್ಟು ಟೈಪ್ ಮಾಡಿ.',
    };
  }
  if (code === 'audio-capture') {
    return {
      en: 'No microphone was found on this device. Please connect a microphone or type instead.',
      hi: 'इस डिवाइस पर कोई माइक्रोफ़ोन नहीं मिला। कृपया टाइप करके दर्ज करें।',
      kn: 'ಈ ಸಾಧನದಲ್ಲಿ ಮೈಕ್ರೋಫೋನ್ ಕಂಡುಬಂದಿಲ್ಲ. ದಯವಿಟ್ಟು ಟೈಪ್ ಮಾಡಿ.',
    };
  }
  return {
    en: 'Voice recognition stopped unexpectedly. Please try again or type your text.',
    hi: 'वॉइस पहचान अचानक रुक गई। कृपया पुनः प्रयास करें या टाइप करें।',
    kn: 'ಧ್ವನಿ ಗುರುತಿಸುವಿಕೆ ಅನಿರೀಕ್ಷಿತವಾಗಿ ನಿಂತಿದೆ. ದಯವಿಟ್ಟು ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ ಅಥವಾ ಟೈಪ್ ಮಾಡಿ.',
  };
}

/**
 * Browser-only Web Speech API recognition hook.
 * Never sends audio to any server and never stores audio.
 */
export function useSpeechRecognition(lang: Language, onTranscriptUpdate: (text: string) => void) {
  const [supported] = useState<boolean>(() => getSpeechRecognitionCtor() !== null);
  const [languageUnavailable, setLanguageUnavailable] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [hasDictatedDraft, setHasDictatedDraft] = useState(false);
  const [error, setError] = useState<TrilingualText | null>(null);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const basePrefixRef = useRef<string>('');
  const callbackRef = useRef(onTranscriptUpdate);
  callbackRef.current = onTranscriptUpdate;

  const stopListening = useCallback(() => {
    try {
      recognitionRef.current?.stop();
    } catch {
      // Ignore already stopped
    }
    setIsListening(false);
  }, []);

  useEffect(() => {
    setLanguageUnavailable(false);
    setError(null);
    setIsListening(false);
    return () => {
      try {
        recognitionRef.current?.abort();
      } catch {
        // Ignore cleanup errors
      }
    };
  }, [lang]);

  const startListening = useCallback(
    (existingPrefix = '') => {
      const Ctor = getSpeechRecognitionCtor();
      if (!Ctor) {
        setError(getSpeechRecognitionUnsupportedReason(lang));
        return;
      }

      try {
        recognitionRef.current?.abort();
      } catch {
        // Ignore
      }

      basePrefixRef.current = existingPrefix.trim();
      setError(null);
      const recognition = new Ctor();
      recognition.lang = SPEECH_LOCALE[lang];
      recognition.interimResults = true;
      recognition.continuous = false;
      recognition.maxAlternatives = 1;

      recognition.onstart = () => {
        setIsListening(true);
      };

      recognition.onresult = (event) => {
        let combined = '';
        for (let i = 0; i < event.results.length; i++) {
          combined += event.results[i][0]?.transcript ?? '';
        }
        const trimmedSpoken = combined.trim();
        if (trimmedSpoken) {
          setHasDictatedDraft(true);
        }
        callbackRef.current(mergeSpeechTranscriptWithPrefix(basePrefixRef.current, trimmedSpoken));
      };

      recognition.onerror = (event) => {
        if (event.error === 'language-not-supported') {
          setLanguageUnavailable(true);
        }
        if (event.error !== 'aborted') {
          setError(mapSpeechRecognitionError(event.error));
        }
        setIsListening(false);
      };

      recognition.onend = () => {
        setIsListening(false);
      };

      recognitionRef.current = recognition;
      try {
        recognition.start();
      } catch {
        setIsListening(false);
        setError(mapSpeechRecognitionError('start_failed'));
      }
    },
    [lang]
  );

  const canUseMic = supported && !languageUnavailable;

  return {
    supported,
    languageUnavailable,
    canUseMic,
    isListening,
    hasDictatedDraft,
    clearDictatedDraft: () => setHasDictatedDraft(false),
    error,
    clearError: () => setError(null),
    startListening,
    stopListening,
  };
}

export type TtsPlaybackStatus = 'idle' | 'playing' | 'paused';

/**
 * Browser-only speechSynthesis controller with play/pause/resume/stop,
 * monotonic playback tokens (prevents stale cancel errors from clobbering new speech),
 * and missing-voice detection.
 */
export function useSpeechSynthesis(lang: Language) {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [voicesLoaded, setVoicesLoaded] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [status, setStatus] = useState<TtsPlaybackStatus>('idle');
  const [unavailableNoticeForId, setUnavailableNoticeForId] = useState<string | null>(null);
  const playbackTokenRef = useRef(0);

  const synthSupported =
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof SpeechSynthesisUtterance !== 'undefined';

  useEffect(() => {
    if (!synthSupported) return;
    const loadVoices = () => {
      const list = window.speechSynthesis.getVoices();
      if (list.length > 0) {
        setVoices(list);
        setVoicesLoaded(true);
      }
    };
    loadVoices();
    window.speechSynthesis.addEventListener?.('voiceschanged', loadVoices);
    return () => {
      window.speechSynthesis.removeEventListener?.('voiceschanged', loadVoices);
    };
  }, [synthSupported]);

  const stop = useCallback(() => {
    playbackTokenRef.current += 1;
    if (synthSupported) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore browser speechSynthesis errors
      }
    }
    setStatus('idle');
    setActiveId(null);
  }, [synthSupported]);

  useEffect(() => {
    stop();
    setUnavailableNoticeForId(null);
  }, [lang, stop]);

  useEffect(() => {
    return () => {
      playbackTokenRef.current += 1;
      if (synthSupported) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // Ignore cleanup errors
        }
      }
    };
  }, [synthSupported]);

  const matchingVoice = voices.find((v) => {
    const vLang = v.lang.toLowerCase();
    return vLang === SPEECH_LOCALE[lang].toLowerCase() || vLang.startsWith(`${lang}-`) || vLang === lang;
  });

  const play = useCallback(
    (id: string, text: string) => {
      setUnavailableNoticeForId(null);
      if (!synthSupported) {
        setUnavailableNoticeForId(id);
        return;
      }

      const trimmedText = text.trim();
      if (!trimmedText) return;

      const currentVoices = voices.length > 0 ? voices : window.speechSynthesis.getVoices();
      const loaded = voicesLoaded || currentVoices.length > 0;
      const matched = currentVoices.find((v) => {
        const vLang = v.lang.toLowerCase();
        return (
          vLang === SPEECH_LOCALE[lang].toLowerCase() ||
          vLang.startsWith(`${lang}-`) ||
          vLang === lang
        );
      });

      if (loaded && !matched) {
        playbackTokenRef.current += 1;
        try {
          window.speechSynthesis.cancel();
        } catch {
          // Ignore
        }
        setActiveId(null);
        setStatus('idle');
        setUnavailableNoticeForId(id);
        return;
      }

      const token = playbackTokenRef.current + 1;
      playbackTokenRef.current = token;
      try {
        window.speechSynthesis.cancel();

        const utterance = new SpeechSynthesisUtterance(trimmedText);
        utterance.lang = SPEECH_LOCALE[lang];
        if (matched) {
          utterance.voice = matched;
        }
        utterance.onstart = () => {
          if (playbackTokenRef.current !== token) return;
          setActiveId(id);
          setStatus('playing');
        };
        utterance.onpause = () => {
          if (playbackTokenRef.current !== token) return;
          setStatus('paused');
        };
        utterance.onresume = () => {
          if (playbackTokenRef.current !== token) return;
          setStatus('playing');
        };
        utterance.onend = () => {
          if (playbackTokenRef.current !== token) return;
          setActiveId(null);
          setStatus('idle');
        };
        utterance.onerror = (ev) => {
          if (playbackTokenRef.current !== token) return;
          const errCode = (ev as unknown as { error?: string })?.error;
          if (errCode === 'canceled' || errCode === 'interrupted') {
            setActiveId(null);
            setStatus('idle');
            return;
          }
          setActiveId(null);
          setStatus('idle');
          setUnavailableNoticeForId(id);
        };

        setActiveId(id);
        setStatus('playing');
        window.speechSynthesis.speak(utterance);
      } catch {
        setActiveId(null);
        setStatus('idle');
        setUnavailableNoticeForId(id);
      }
    },
    [lang, synthSupported, voices, voicesLoaded]
  );

  const pause = useCallback(() => {
    if (!synthSupported || status !== 'playing') return;
    try {
      window.speechSynthesis.pause();
      setStatus('paused');
    } catch {
      setUnavailableNoticeForId(activeId);
    }
  }, [activeId, status, synthSupported]);

  const resume = useCallback(() => {
    if (!synthSupported || status !== 'paused') return;
    try {
      window.speechSynthesis.resume();
      setStatus('playing');
    } catch {
      setUnavailableNoticeForId(activeId);
    }
  }, [activeId, status, synthSupported]);

  return {
    synthSupported,
    hasVoiceForLanguage: synthSupported && (!voicesLoaded || Boolean(matchingVoice)),
    activeId,
    status,
    unavailableNoticeForId,
    play,
    pause,
    resume,
    stop,
  };
}

const MAX_RECORDING_SECONDS = 60;

function pickPreferredRecordingMime(): string | undefined {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return undefined;
  }
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/ogg;codecs=opus',
    'audio/mp4',
  ];
  return candidates.find((c) => MediaRecorder.isTypeSupported(c));
}

export function getAudioRecorderUnsupportedReason(): TrilingualText {
  return {
    en: 'Audio recording (MediaRecorder) is unavailable in this browser or context. Please type or use browser dictation.',
    hi: 'इस ब्राउज़र में ऑडियो रिकॉर्डिंग (MediaRecorder) उपलब्ध नहीं है। कृपया टाइप करें।',
    kn: 'ಈ ಬ್ರೌಸರ್‌ನಲ್ಲಿ ಆಡಿಯೋ ರೆಕಾರ್ಡಿಂಗ್ (MediaRecorder) ಲಭ್ಯವಿಲ್ಲ. ದಯವಿಟ್ಟು ಟೈಪ್ ಮಾಡಿ.',
  };
}

/**
 * Records microphone audio in memory via MediaRecorder (max 60s) and sends it
 * to /api/audio/transcribe (gemini-3.5-transcribe). Transcript is placed into
 * editable text for student confirmation and never auto-submitted.
 */
export function useAudioRecorder(lang: Language, onTranscriptReady: (mergedText: string) => void) {
  const [supported] = useState<boolean>(
    () =>
      typeof window !== 'undefined' &&
      typeof navigator !== 'undefined' &&
      Boolean(navigator.mediaDevices?.getUserMedia) &&
      typeof MediaRecorder !== 'undefined'
  );
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [hasRecordedDraft, setHasRecordedDraft] = useState(false);
  const [error, setError] = useState<TrilingualText | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const prefixRef = useRef<string>('');
  const cancelledRef = useRef<boolean>(false);
  const callbackRef = useRef(onTranscriptReady);
  callbackRef.current = onTranscriptReady;

  const stopTracksAndTimer = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {
          // Ignore track stop errors
        }
      });
      streamRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      cancelledRef.current = true;
      try {
        if (recorderRef.current && recorderRef.current.state !== 'inactive') {
          recorderRef.current.stop();
        }
      } catch {
        // Ignore cleanup stop errors
      }
      stopTracksAndTimer();
    };
  }, [stopTracksAndTimer]);

  const stopRecording = useCallback(() => {
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      try {
        recorderRef.current.stop();
      } catch {
        setIsRecording(false);
        stopTracksAndTimer();
      }
    } else {
      setIsRecording(false);
      stopTracksAndTimer();
    }
  }, [stopTracksAndTimer]);

  const startRecording = useCallback(
    async (existingPrefix = '') => {
      if (!supported || isRecording || isTranscribing) {
        if (!supported) setError(getAudioRecorderUnsupportedReason());
        return;
      }

      setError(null);
      cancelledRef.current = false;
      prefixRef.current = existingPrefix.trim();
      chunksRef.current = [];
      setRecordingSeconds(0);

      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        streamRef.current = stream;

        const mimeType = pickPreferredRecordingMime();
        const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
        recorderRef.current = recorder;

        recorder.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) {
            chunksRef.current.push(ev.data);
          }
        };

        recorder.onerror = () => {
          stopTracksAndTimer();
          setIsRecording(false);
          setError({
            en: 'Audio recording stopped unexpectedly. Please try again or type instead.',
            hi: 'ऑडियो रिकॉर्डिंग अचानक रुक गई। कृपया पुनः प्रयास करें या टाइप करें।',
            kn: 'ಆಡಿಯೋ ರೆಕಾರ್ಡಿಂಗ್ ಅನಿರೀಕ್ಷಿತವಾಗಿ ನಿಂತಿದೆ. ದಯವಿಟ್ಟು ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ ಅಥವಾ ಟೈಪ್ ಮಾಡಿ.',
          });
        };

        recorder.onstop = async () => {
          stopTracksAndTimer();
          setIsRecording(false);
          const capturedChunks = chunksRef.current;
          chunksRef.current = [];

          if (cancelledRef.current || capturedChunks.length === 0) return;

          const rawType = (recorder.mimeType || mimeType || 'audio/webm').split(';')[0].trim();
          const blob = new Blob(capturedChunks, { type: rawType });
          if (blob.size === 0) return;

          setIsTranscribing(true);
          try {
            const resp = await transcribeAudioClip(blob, lang);
            if (resp.transcript.trim()) {
              setHasRecordedDraft(true);
            }
            callbackRef.current(mergeSpeechTranscriptWithPrefix(prefixRef.current, resp.transcript));
          } catch (err: unknown) {
            setError(
              err instanceof TrilingualApiError
                ? err.trilingual
                : {
                    en: 'Could not transcribe audio right now. Please type your text or retry.',
                    hi: 'अभी ऑडियो ट्रांसक्राइब नहीं हो सका। कृपया टाइप करें या पुनः प्रयास करें।',
                    kn: 'ಈಗ ಆಡಿಯೋ ಪಠ್ಯವಾಗಿಸಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ. ದಯವಿಟ್ಟು ಟೈಪ್ ಮಾಡಿ ಅಥವಾ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.',
                  }
            );
          } finally {
            setIsTranscribing(false);
          }
        };

        recorder.start(250);
        setIsRecording(true);
        timerRef.current = setInterval(() => {
          setRecordingSeconds((prev) => {
            const next = prev + 1;
            if (next >= MAX_RECORDING_SECONDS) {
              stopRecording();
            }
            return next;
          });
        }, 1000);
      } catch (err: unknown) {
        stopTracksAndTimer();
        setIsRecording(false);
        const name = (err as { name?: string })?.name ?? '';
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          setError({
            en: 'Microphone permission was denied. Please allow microphone access or type instead.',
            hi: 'माइक्रोफ़ोन अनुमति अस्वीकार की गई। कृपया ब्राउज़र में अनुमति दें या टाइप करें।',
            kn: 'ಮೈಕ್ರೋಫೋನ್ ಅನುಮತಿಯನ್ನು ನಿರಾಕರಿಸಲಾಗಿದೆ. ದಯವಿಟ್ಟು ಅನುಮತಿ ನೀಡಿ ಅಥವಾ ಟೈಪ್ ಮಾಡಿ.',
          });
        } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
          setError({
            en: 'No microphone was found on this device. Please connect one or type instead.',
            hi: 'इस डिवाइस पर कोई माइक्रोफ़ोन नहीं मिला। कृपया टाइप करके दर्ज करें।',
            kn: 'ಈ ಸಾಧನದಲ್ಲಿ ಮೈಕ್ರೋಫೋನ್ ಕಂಡುಬಂದಿಲ್ಲ. ದಯವಿಟ್ಟು ಟೈಪ್ ಮಾಡಿ.',
          });
        } else {
          setError({
            en: 'Could not start microphone recording. Please type your text instead.',
            hi: 'माइक्रोफ़ोन रिकॉर्डिंग शुरू नहीं हो सकी। कृपया टाइप करें।',
            kn: 'ಮೈಕ್ರೋಫೋನ್ ರೆಕಾರ್ಡಿಂಗ್ ಪ್ರಾರಂಭಿಸಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ. ದಯವಿಟ್ಟು ಟೈಪ್ ಮಾಡಿ.',
          });
        }
      }
    },
    [isRecording, isTranscribing, lang, stopRecording, stopTracksAndTimer, supported]
  );

  return {
    supported,
    isRecording,
    isTranscribing,
    recordingSeconds,
    hasRecordedDraft,
    clearRecordedDraft: () => setHasRecordedDraft(false),
    error,
    clearError: () => setError(null),
    startRecording,
    stopRecording,
  };
}
