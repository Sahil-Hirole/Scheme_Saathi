import {
  isDuplicateFile,
  MAX_FILE_SIZE_BYTES,
  MAX_FILES_PER_REQUEST,
  sanitizeFileName,
  verifyFileMagicBytes,
} from '../shared/magicBytes.ts';
import type {
  AudioTranscriptionResponse,
  BatchExplanationResponse,
  ChatTaskType,
  DocumentAnalysisResult,
  FileProcessStatus,
  GroundingSource,
  Language,
  MergedProfileResult,
  ProfileProvenanceMap,
  SchemeDefinition,
  StudentProfile,
  SuggestedOfficialUpdate,
  TrilingualText,
} from '../shared/types.ts';

export type StreamAnalysisEvent =
  | {
      type: 'file_status';
      fileId: string;
      fileName: string;
      status: FileProcessStatus;
    }
  | {
      type: 'file_result';
      result: DocumentAnalysisResult;
    }
  | {
      type: 'complete';
      results: DocumentAnalysisResult[];
      merged: MergedProfileResult;
    };

export class TrilingualApiError extends Error {
  public readonly trilingual: TrilingualText;

  constructor(trilingual: TrilingualText) {
    super(trilingual.en);
    this.name = 'TrilingualApiError';
    this.trilingual = trilingual;
  }
}

export async function validateClientFileBeforeQueue(
  file: File,
  existingFiles: ReadonlyArray<{ name: string; size: number }>
): Promise<{ ok: true; safeName: string } | { ok: false; error: TrilingualText }> {
  if (existingFiles.length >= MAX_FILES_PER_REQUEST) {
    return {
      ok: false,
      error: {
        en: 'Maximum 5 files are allowed per check. Remove a file first to add another.',
        hi: 'प्रति जांच अधिकतम 5 फ़ाइलों की अनुमति है। नई फ़ाइल जोड़ने से पहले किसी एक को हटाएं।',
        kn: 'ಪ್ರತಿ ಪರಿಶೀಲನೆಗೆ ಗರಿಷ್ಠ 5 ಫೈಲ್‌ಗಳನ್ನು ಮಾತ್ರ ಅನುಮತಿಸಲಾಗಿದೆ. ಮೊದಲು ಒಂದನ್ನು ತೆಗೆದುಹಾಕಿ.',
      },
    };
  }

  const safeName = sanitizeFileName(file.name, existingFiles.length);

  if (isDuplicateFile({ name: safeName, size: file.size }, existingFiles)) {
    return {
      ok: false,
      error: {
        en: `Duplicate upload blocked: "${safeName}" (same file name and size) is already in the upload list.`,
        hi: `डुप्लिकेट अपलोड रोका गया: "${safeName}" (समान नाम और आकार) पहले से सूची में मौजूद है।`,
        kn: `ನಕಲಿ ಅಪ್‌ಲೋಡ್ ತಡೆಯಲಾಗಿದೆ: "${safeName}" (ಒಂದೇ ಹೆಸರು ಮತ್ತು ಗಾತ್ರ) ಈಗಾಗಲೇ ಪಟ್ಟಿಯಲ್ಲಿದೆ.`,
      },
    };
  }

  if (file.size === 0) {
    return {
      ok: false,
      error: {
        en: `"${safeName}" is empty. Please choose a valid PNG, JPEG, or PDF file.`,
        hi: `"${safeName}" खाली है। कृपया एक वैध PNG, JPEG या PDF फ़ाइल चुनें।`,
        kn: `"${safeName}" ಖಾಲಿಯಾಗಿದೆ. ದಯವಿಟ್ಟು ಮಾನ್ಯವಾದ PNG, JPEG ಅಥವಾ PDF ಫೈಲ್ ಆಯ್ಕೆಮಾಡಿ.`,
      },
    };
  }

  if (file.size > MAX_FILE_SIZE_BYTES) {
    return {
      ok: false,
      error: {
        en: `"${safeName}" is ${(file.size / (1024 * 1024)).toFixed(1)} MB, exceeding the 5 MB per-file limit.`,
        hi: `"${safeName}" का आकार ${(file.size / (1024 * 1024)).toFixed(1)} MB है, जो 5 MB सीमा से अधिक है।`,
        kn: `"${safeName}" ಗಾತ್ರ ${(file.size / (1024 * 1024)).toFixed(1)} MB ಆಗಿದ್ದು, 5 MB ಮಿತಿಯನ್ನು ಮೀರಿದೆ.`,
      },
    };
  }

  const headerSlice = new Uint8Array(await file.slice(0, 16).arrayBuffer());
  const sig = verifyFileMagicBytes(headerSlice, file.type);

  if (!sig.valid) {
    if (sig.reasonCode === 'mime_mismatch') {
      return {
        ok: false,
        error: {
          en: `"${safeName}" was rejected because its binary signature does not match its extension/MIME type. Only genuine PNG, JPEG, and PDF files are accepted.`,
          hi: `"${safeName}" अस्वीकार कर दी गई क्योंकि इसका बाइनरी सिग्नेचर एक्सटेंशन से मेल नहीं खाता। केवल वास्तविक PNG, JPEG और PDF स्वीकार्य हैं।`,
          kn: `"${safeName}" ತಿರಸ್ಕರಿಸಲಾಗಿದೆ ಏಕೆಂದರೆ ಅದರ ಬೈನರಿ ಸಿಗ್ನೇಚರ್ ಹೊಂದಿಕೆಯಾಗುತ್ತಿಲ್ಲ. ನಿಜವಾದ PNG, JPEG ಮತ್ತು PDF ಮಾತ್ರ ಅನುಮತಿಸಲಾಗಿದೆ.`,
        },
      };
    }
    return {
      ok: false,
      error: {
        en: `"${safeName}" was rejected: unsupported file type. Only PNG, JPEG, and PDF files (verified by magic bytes) are accepted.`,
        hi: `"${safeName}" अस्वीकार कर दी गई: अमान्य फ़ाइल प्रकार। केवल PNG, JPEG और PDF फ़ाइलें स्वीकार्य हैं।`,
        kn: `"${safeName}" ತಿರಸ್ಕರಿಸಲಾಗಿದೆ: ಬೆಂಬಲಿಸದ ಫೈಲ್ ಪ್ರಕಾರ. PNG, JPEG ಮತ್ತು PDF ಫೈಲ್‌ಗಳನ್ನು ಮಾತ್ರ ಸ್ವೀಕರಿಸಲಾಗುತ್ತದೆ.`,
      },
    };
  }

  return { ok: true, safeName };
}

export async function fetchSchemesCatalog(): Promise<SchemeDefinition[]> {
  const res = await fetch('/api/schemes');
  if (!res.ok) {
    throw new TrilingualApiError({
      en: 'Could not load the verified scholarship catalog. Please refresh.',
      hi: 'सत्यापित छात्रवृत्ति सूची लोड नहीं हो सकी। कृपया रीफ़्रेश करें।',
      kn: 'ವಿದ್ಯಾರ್ಥಿವೇತನ ಪಟ್ಟಿಯನ್ನು ಲೋಡ್ ಮಾಡಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ. ದಯವಿಟ್ಟು ರಿಫ್ರೆಶ್ ಮಾಡಿ.',
    });
  }
  const data = (await res.json()) as { schemes: SchemeDefinition[] };
  return data.schemes;
}

export async function fetchOfficialLinkStatuses(): Promise<Record<string, 'ok' | 'unavailable'>> {
  const res = await fetch('/api/schemes/link-status');
  if (!res.ok) return {};
  const data = (await res.json()) as { statuses?: Record<string, 'ok' | 'unavailable'> };
  return data.statuses ?? {};
}

export async function analyzeDocumentsBatch(
  items: { id: string; file: File }[],
  onEvent: (ev: StreamAnalysisEvent) => void
): Promise<{ results: DocumentAnalysisResult[]; merged: MergedProfileResult }> {
  const formData = new FormData();
  const ids: string[] = [];

  for (const item of items) {
    formData.append('documents', item.file, item.file.name);
    ids.push(item.id);
  }
  formData.append('fileIds', JSON.stringify(ids));

  const res = await fetch('/api/documents/analyze', {
    method: 'POST',
    body: formData,
  });

  if (!res.ok) {
    let errPayload: { message?: TrilingualText } | null = null;
    try {
      errPayload = (await res.json()) as { message?: TrilingualText };
    } catch {
      errPayload = null;
    }
    throw new TrilingualApiError(
      errPayload?.message ?? {
        en: 'Server rejected or failed to process the upload. Please verify file format (PNG, JPEG, PDF under 5 MB) and retry.',
        hi: 'अपलोड प्रोसेस नहीं हो सका। कृपया फ़ाइल प्रकार (5 MB से कम PNG, JPEG, PDF) जांचें और पुनः प्रयास करें।',
        kn: 'ಅಪ್‌ಲೋಡ್ ಪ್ರಕ್ರಿಯೆಗೊಳಿಸಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ. ದಯವಿಟ್ಟು ಫೈಲ್ ಪ್ರಕಾರ ಪರಿಶೀಲಿಸಿ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.',
      }
    );
  }

  if (!res.body) {
    throw new TrilingualApiError({
      en: 'Empty response stream from server. Please click Retry.',
      hi: 'सर्वर से खाली उत्तर प्राप्त हुआ। कृपया पुनः प्रयास करें।',
      kn: 'ಸರ್ವರ್‌ನಿಂದ ಯಾವುದೇ ಪ್ರತಿಕ್ರಿಯೆ ಬಂದಿಲ್ಲ. ದಯವಿಟ್ಟು ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.',
    });
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let finalCompletion: { results: DocumentAnalysisResult[]; merged: MergedProfileResult } | null =
    null;

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    let newlineIndex = buffer.indexOf('\n');
    while (newlineIndex !== -1) {
      const line = buffer.slice(0, newlineIndex).trim();
      buffer = buffer.slice(newlineIndex + 1);
      if (line) {
        const parsed = JSON.parse(line) as StreamAnalysisEvent;
        onEvent(parsed);
        if (parsed.type === 'complete') {
          finalCompletion = { results: parsed.results, merged: parsed.merged };
        }
      }
      newlineIndex = buffer.indexOf('\n');
    }
  }

  const remaining = buffer.trim();
  if (remaining) {
    const parsed = JSON.parse(remaining) as StreamAnalysisEvent;
    onEvent(parsed);
    if (parsed.type === 'complete') {
      finalCompletion = { results: parsed.results, merged: parsed.merged };
    }
  }

  if (!finalCompletion) {
    throw new TrilingualApiError({
      en: 'Connection closed before document reading finished. Please click Retry.',
      hi: 'दस्तावेज़ पढ़ने से पहले कनेक्शन बंद हो गया। कृपया पुनः प्रयास करें।',
      kn: 'ದಾಖಲೆ ಓದುವ ಮುನ್ನ ಸಂಪರ್ಕ ಕಡಿತಗೊಂಡಿದೆ. ದಯವಿಟ್ಟು ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.',
    });
  }

  return finalCompletion;
}

export async function requestBatchExplanations(
  lang: Language,
  profile: StudentProfile
): Promise<BatchExplanationResponse> {
  const res = await fetch('/api/results/explain-batch', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ lang, profile }),
  });

  if (!res.ok) {
    let errPayload: { message?: TrilingualText } | null = null;
    try {
      errPayload = (await res.json()) as { message?: TrilingualText };
    } catch {
      errPayload = null;
    }
    throw new TrilingualApiError(
      errPayload?.message ?? {
        en: 'Could not generate plain-language action plan right now. Please retry.',
        hi: 'अभी सरल व्याख्या और कार्य योजना तैयार नहीं हो सकी। कृपया पुनः प्रयास करें।',
        kn: 'ಸರಳ ವಿವರಣೆಯನ್ನು ಸಿದ್ಧಪಡಿಸಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ. ದಯವಿಟ್ಟು ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.',
      }
    );
  }

  return (await res.json()) as BatchExplanationResponse;
}

export async function sendGroundedChatQuestion(params: {
  lang: Language;
  question: string;
  history: ReadonlyArray<{ role: 'user' | 'assistant'; text: string }>;
  profile: StudentProfile;
  provenance: ProfileProvenanceMap;
  mode?: 'standard' | 'stuck';
  taskType?: ChatTaskType;
  hasConfirmedProfile?: boolean;
}): Promise<{
  answer: string;
  isOutOfScope: boolean;
  officialLinks: string[];
  groundingSources?: GroundingSource[];
  suggestedFollowUps: string[];
  modelUsed: string;
  taskUsed?: ChatTaskType;
}> {
  const res = await fetch('/api/results/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });

  if (!res.ok) {
    let errPayload: { message?: TrilingualText } | null = null;
    try {
      errPayload = (await res.json()) as { message?: TrilingualText };
    } catch {
      errPayload = null;
    }
    throw new TrilingualApiError(
      errPayload?.message ?? {
        en: 'Could not answer your question right now. Please retry.',
        hi: 'अभी आपके प्रश्न का उत्तर नहीं दिया जा सका। कृपया पुनः प्रयास करें।',
        kn: 'ಈಗ ನಿಮ್ಮ ಪ್ರಶ್ನೆಗೆ ಉತ್ತರಿಸಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ. ದಯವಿಟ್ಟು ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.',
      }
    );
  }

  return (await res.json()) as {
    answer: string;
    isOutOfScope: boolean;
    officialLinks: string[];
    groundingSources?: GroundingSource[];
    suggestedFollowUps: string[];
    modelUsed: string;
    taskUsed?: ChatTaskType;
  };
}

export async function transcribeAudioClip(
  audioBlob: Blob,
  lang: Language
): Promise<AudioTranscriptionResponse> {
  const ext = audioBlob.type.includes('mp4')
    ? 'm4a'
    : audioBlob.type.includes('ogg')
      ? 'ogg'
      : audioBlob.type.includes('mpeg') || audioBlob.type.includes('mp3')
        ? 'mp3'
        : audioBlob.type.includes('wav')
          ? 'wav'
          : 'webm';
  const formData = new FormData();
  formData.append('lang', lang);
  formData.append('audio', audioBlob, `recording.${ext}`);

  const res = await fetch('/api/audio/transcribe', {
    method: 'POST',
    body: formData,
  });

  if (!res.ok) {
    let errPayload: { message?: TrilingualText } | null = null;
    try {
      errPayload = (await res.json()) as { message?: TrilingualText };
    } catch {
      errPayload = null;
    }
    throw new TrilingualApiError(
      errPayload?.message ?? {
        en: 'Could not transcribe audio right now. Please type your text or retry.',
        hi: 'अभी ऑडियो ट्रांसक्राइब नहीं हो सका। कृपया टाइप करें या पुनः प्रयास करें।',
        kn: 'ಈಗ ಆಡಿಯೋ ಪಠ್ಯವಾಗಿಸಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ. ದಯವಿಟ್ಟು ಟೈಪ್ ಮಾಡಿ ಅಥವಾ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.',
      }
    );
  }

  return (await res.json()) as AudioTranscriptionResponse;
}

export async function requestWhatIfExplanation(params: {
  lang: Language;
  baselineProfile: StudentProfile;
  simulatedProfile: StudentProfile;
}): Promise<{ explanation: string; modelUsed: string }> {
  const res = await fetch('/api/results/explain-whatif', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });

  if (!res.ok) {
    let errPayload: { message?: TrilingualText } | null = null;
    try {
      errPayload = (await res.json()) as { message?: TrilingualText };
    } catch {
      errPayload = null;
    }
    throw new TrilingualApiError(
      errPayload?.message ?? {
        en: 'Could not explain the simulation changes right now. Please retry.',
        hi: 'अभी बदलावों की व्याख्या नहीं हो सकी। कृपया पुनः प्रयास करें।',
        kn: 'ಈಗ ಬದಲಾವಣೆಗಳನ್ನು ವಿವರಿಸಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ. ದಯವಿಟ್ಟು ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.',
      }
    );
  }

  return (await res.json()) as { explanation: string; modelUsed: string };
}

export async function requestVoiceTranscriptParse(params: {
  lang: Language;
  transcript: string;
}): Promise<{
  proposals: Array<{
    field: 'income' | 'category' | 'course_level' | 'gender' | 'percentage' | 'disability';
    proposedValue: string | number;
    confidence: 'high' | 'medium' | 'low' | 'none';
  }>;
  modelUsed: string;
}> {
  const res = await fetch('/api/profile/parse-transcript', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });

  if (!res.ok) {
    let errPayload: { message?: TrilingualText } | null = null;
    try {
      errPayload = (await res.json()) as { message?: TrilingualText };
    } catch {
      errPayload = null;
    }
    throw new TrilingualApiError(
      errPayload?.message ?? {
        en: 'Could not parse your spoken details right now. Please edit the fields manually or retry.',
        hi: 'आपके बोले गए विवरण से सुझाव नहीं बन सके। कृपया फ़ील्ड स्वयं भरें या पुनः प्रयास करें।',
        kn: 'ನಿಮ್ಮ ಮಾತಿನ ವಿವರಗಳಿಂದ ಸಲಹೆಗಳನ್ನು ಪಡೆಯಲಾಗಲಿಲ್ಲ. ದಯವಿಟ್ಟು ಸ್ವಯಂ ಭರ್ತಿ ಮಾಡಿ ಅಥವಾ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.',
      }
    );
  }

  return (await res.json()) as {
    proposals: Array<{
      field: 'income' | 'category' | 'course_level' | 'gender' | 'percentage' | 'disability';
      proposedValue: string | number;
      confidence: 'high' | 'medium' | 'low' | 'none';
    }>;
    modelUsed: string;
  };
}

export async function requestOfficialSchemeCheck(
  schemeId: string
): Promise<SuggestedOfficialUpdate> {
  const res = await fetch(`/api/schemes/${encodeURIComponent(schemeId)}/check-official`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
  });

  if (!res.ok) {
    let errPayload: { message?: TrilingualText } | null = null;
    try {
      errPayload = (await res.json()) as { message?: TrilingualText };
    } catch {
      errPayload = null;
    }
    throw new TrilingualApiError(
      errPayload?.message ?? {
        en: 'Official page check timed out or failed. Please try again later or open the official link.',
        hi: 'आधिकारिक पेज की जांच विफल रही या समय समाप्त हो गया। कृपया बाद में प्रयास करें।',
        kn: 'ಅಧಿಕೃತ ಪುಟ ಪರಿಶೀಲನೆ ವಿಫಲವಾಗಿದೆ. ದಯವಿಟ್ಟು ನಂತರ ಪ್ರಯತ್ನಿಸಿ.',
      }
    );
  }

  const data = (await res.json()) as { suggestedUpdate: SuggestedOfficialUpdate };
  return data.suggestedUpdate;
}
