import 'dotenv/config';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import multer from 'multer';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  isDuplicateFile,
  MAX_FILE_SIZE_BYTES,
  MAX_FILES_PER_REQUEST,
  sanitizeFileName,
  verifyFileMagicBytes,
} from './src/shared/magicBytes.ts';
import {
  createInitialProvenance,
  mergeDocumentExtractions,
  sanitizeStudentProfile,
} from './src/shared/validation.ts';
import { compareEligibilitySimulations, evaluateAllSchemes } from './src/shared/eligibility.ts';
import type {
  ChatMode,
  ChatTaskType,
  DocumentAnalysisResult,
  Language,
  ProfileProvenanceMap,
  SchemeDefinition,
} from './src/shared/types.ts';
import {
  answerGroundedResultsChat,
  checkOfficialSchemeStatus,
  ClassifiedGeminiError,
  classifyGeminiErrorWithStatus,
  explainWhatIfChanges,
  generateBatchExplanations,
  getFriendlyErrorMessage,
  isSafeOfficialUrl,
  parseVoiceTranscriptToProfileProposals,
  runDocumentExtraction,
  runDocumentGate,
  transcribeAudioBuffer,
} from './src/server/geminiService.ts';
import { probeOfficialUrlWithRetries } from './src/server/linkChecker.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const schemesPath = path.resolve(__dirname, 'src/data/schemes.json');
const SCHEMES: SchemeDefinition[] = JSON.parse(fs.readFileSync(schemesPath, 'utf-8'));

// Strictly in-memory uploads only — files are never written to disk.
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_FILE_SIZE_BYTES,
    files: MAX_FILES_PER_REQUEST,
  },
});

const MAX_AUDIO_SIZE_BYTES = 10 * 1024 * 1024;
const ALLOWED_AUDIO_MIMES = new Set([
  'audio/webm',
  'audio/wav',
  'audio/x-wav',
  'audio/mp3',
  'audio/mpeg',
  'audio/ogg',
  'audio/mp4',
  'audio/aac',
]);

const audioUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_AUDIO_SIZE_BYTES,
    files: 1,
  },
});

const apiRateLimiter = rateLimit({
  windowMs: 10 * 60 * 1000, // 10 minutes
  limit: 20, // 20 requests per 10 minutes per IP
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: (_req: Request, res: Response) => {
    console.error('[scheme-saathi] step=rate_limiter errorType=rate_limit');
    res.status(429).json({
      errorCode: 'RATE_LIMITED',
      errorType: 'rate_limit',
      message: {
        en: 'Rate limit reached (maximum 20 AI requests per 10 minutes). Please wait a few minutes and try again.',
        hi: 'अनुरोध सीमा पूर्ण हो गई (10 मिनट में अधिकतम 20 अनुरोध)। कृपया कुछ मिनट प्रतीक्षा करें और पुनः प्रयास करें।',
        kn: 'ವಿನಂತಿ ಮಿತಿ ತಲುಪಿದೆ (10 ನಿಮಿಷಗಳಲ್ಲಿ ಗರಿಷ್ಠ 20 ವಿನಂತಿಗಳು). ದಯವಿಟ್ಟು ಕೆಲವು ನಿಮಿಷ ಕಾದು ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.',
      },
    });
  },
});

// In-memory cache (5 minutes) for official portal link reachability checks
const LINK_CACHE_TTL_MS = 5 * 60 * 1000;
let cachedLinkStatuses: {
  checkedAt: number;
  statuses: Record<string, 'ok' | 'unavailable'>;
} | null = null;

function parseLanguage(raw: unknown): Language {
  if (raw === 'hi' || raw === 'kn') return raw;
  return 'en';
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  // Security headers via helmet (frameguard & CSP disabled only for preview iframe compatibility)
  app.use(
    helmet({
      frameguard: false,
      contentSecurityPolicy: false,
      crossOriginEmbedderPolicy: false,
    })
  );

  app.use(express.json({ limit: '128kb' }));

  // Cloud Run readiness & liveness probe endpoint
  app.get('/healthz', (_req: Request, res: Response) => {
    res.status(200).json({ status: 'ok' });
  });

  // Public verified schemes catalog
  app.get('/api/schemes', (_req: Request, res: Response) => {
    const safeSchemes = SCHEMES.filter((s) => isSafeOfficialUrl(s.source_url));
    res.json({ schemes: safeSchemes });
  });

  // Official link health verification before showing links on Results
  app.get('/api/schemes/link-status', async (_req: Request, res: Response) => {
    const now = Date.now();
    if (cachedLinkStatuses && now - cachedLinkStatuses.checkedAt < LINK_CACHE_TTL_MS) {
      res.json({ statuses: cachedLinkStatuses.statuses });
      return;
    }

    const entries = await Promise.all(
      SCHEMES.map(async (scheme) => {
        const status = await probeOfficialUrlWithRetries(scheme.source_url);
        return [scheme.id, status] as const;
      })
    );

    const statuses = Object.fromEntries(entries) as Record<string, 'ok' | 'unavailable'>;
    cachedLinkStatuses = { checkedAt: now, statuses };
    res.json({ statuses });
  });

  // Parallel in-memory document upload, magic-byte check, duplicate check, gate & extraction
  app.post(
    '/api/documents/analyze',
    apiRateLimiter,
    (req: Request, res: Response, next: NextFunction) => {
      upload.array('documents', MAX_FILES_PER_REQUEST)(req, res, (err: unknown) => {
        if (err instanceof multer.MulterError) {
          console.error(`[scheme-saathi] step=upload errorType=${err.code}`);
          if (err.code === 'LIMIT_FILE_SIZE') {
            res.status(400).json({
              errorCode: 'FILE_TOO_LARGE',
              message: {
                en: 'File exceeds the 5 MB maximum size limit. Please upload a PNG, JPEG, or PDF under 5 MB.',
                hi: 'फ़ाइल 5 MB की अधिकतम सीमा से बड़ी है। कृपया 5 MB से कम आकार की PNG, JPEG या PDF अपलोड करें।',
                kn: 'ಫೈಲ್ ಗಾತ್ರವು 5 MB ಗರಿಷ್ಠ ಮಿತಿಯನ್ನು ಮೀರಿದೆ. ದಯವಿಟ್ಟು 5 MB ಒಳಗಿನ PNG, JPEG ಅಥವಾ PDF ಅಪ್‌ಲೋಡ್ ಮಾಡಿ.',
              },
            });
            return;
          }
          if (err.code === 'LIMIT_FILE_COUNT' || err.code === 'LIMIT_UNEXPECTED_FILE') {
            res.status(400).json({
              errorCode: 'TOO_MANY_FILES',
              message: {
                en: 'Maximum 5 files are allowed per upload request.',
                hi: 'एक बार में अधिकतम 5 फ़ाइलों की अनुमति है।',
                kn: 'ಒಂದು ಬಾರಿ ಗರಿಷ್ಠ 5 ಫೈಲ್‌ಗಳನ್ನು ಮಾತ್ರ ಅಪ್‌ಲೋಡ್ ಮಾಡಬಹುದು.',
              },
            });
            return;
          }
          res.status(400).json({
            errorCode: 'UPLOAD_ERROR',
            message: {
              en: 'Could not read the upload request. Ensure files are PNG, JPEG, or PDF under 5 MB.',
              hi: 'अपलोड पढ़ा नहीं जा सका। सुनिश्चित करें कि फ़ाइलें 5 MB से कम की PNG, JPEG या PDF हैं।',
              kn: 'ಅಪ್‌ಲೋಡ್ ಓದಲಾಗಲಿಲ್ಲ. ಫೈಲ್‌ಗಳು 5 MB ಒಳಗಿನ PNG, JPEG ಅಥವಾ PDF ಆಗಿವೆಯೇ ಎಂದು ಖಚಿತಪಡಿಸಿಕೊಳ್ಳಿ.',
            },
          });
          return;
        }
        if (err) {
          console.error('[scheme-saathi] step=upload errorType=malformed_multipart');
          res.status(400).json({
            errorCode: 'UPLOAD_ERROR',
            message: {
              en: 'Invalid upload request.',
              hi: 'अमान्य अपलोड अनुरोध।',
              kn: 'ಅಮಾನ್ಯ ಅಪ್‌ಲೋಡ್ ವಿನಂತಿ.',
            },
          });
          return;
        }
        next();
      });
    },
    async (req: Request, res: Response) => {
      const files = (req.files as Express.Multer.File[] | undefined) ?? [];

      if (files.length === 0) {
        res.status(400).json({
          errorCode: 'NO_FILES',
          message: {
            en: 'Please select at least one PNG, JPEG, or PDF document.',
            hi: 'कृपया कम से कम एक PNG, JPEG या PDF दस्तावेज़ चुनें।',
            kn: 'ದಯವಿಟ್ಟು ಕನಿಷ್ಠ ಒಂದು PNG, JPEG ಅಥವಾ PDF ದಾಖಲೆಯನ್ನು ಆಯ್ಕೆಮಾಡಿ.',
          },
        });
        return;
      }

      if (files.length > MAX_FILES_PER_REQUEST) {
        res.status(400).json({
          errorCode: 'TOO_MANY_FILES',
          message: {
            en: 'Maximum 5 files are allowed per upload.',
            hi: 'प्रति अपलोड अधिकतम 5 फ़ाइलों की अनुमति है।',
            kn: 'ಪ್ರತಿ ಅಪ್‌ಲೋಡ್‌ಗೆ ಗರಿಷ್ಠ 5 ಫೈಲ್‌ಗಳನ್ನು ಅನುಮತಿಸಲಾಗಿದೆ.',
          },
        });
        return;
      }

      let clientIds: string[] = [];
      if (typeof req.body?.fileIds === 'string') {
        try {
          const parsed = JSON.parse(req.body.fileIds);
          if (Array.isArray(parsed)) {
            clientIds = parsed.map((id) => String(id).slice(0, 64));
          }
        } catch {
          clientIds = [];
        }
      }

      // Check duplicates (same name and size) & binary magic-byte signatures BEFORE calling Gemini
      const seenFiles: { name: string; size: number }[] = [];
      const verifiedFiles = [];

      for (let i = 0; i < files.length; i++) {
        const f = files[i];
        const safeName = sanitizeFileName(f.originalname, i);

        if (isDuplicateFile({ name: safeName, size: f.size }, seenFiles)) {
          console.error('[scheme-saathi] step=upload_validation errorType=duplicate_file');
          res.status(400).json({
            errorCode: 'DUPLICATE_FILE',
            rejectedFile: safeName,
            message: {
              en: `Duplicate upload blocked: "${safeName}" (same file name and size) was included more than once.`,
              hi: `डुप्लिकेट अपलोड रोका गया: "${safeName}" (समान नाम और आकार) एक से अधिक बार जोड़ी गई है।`,
              kn: `ನಕಲಿ ಅಪ್‌ಲೋಡ್ ತಡೆಯಲಾಗಿದೆ: "${safeName}" (ಒಂದೇ ಹೆಸರು ಮತ್ತು ಗಾತ್ರ) ಎರಡು ಬಾರಿ ಸೇರಿಸಲಾಗಿದೆ.`,
            },
          });
          return;
        }
        seenFiles.push({ name: safeName, size: f.size });

        const sig = verifyFileMagicBytes(f.buffer, f.mimetype);
        if (!sig.valid || !sig.detectedMime) {
          console.error(
            `[scheme-saathi] step=upload_validation errorType=${sig.reasonCode ?? 'invalid_signature'}`
          );
          const reasonMessage =
            sig.reasonCode === 'mime_mismatch'
              ? {
                  en: `"${safeName}" was rejected because its binary file signature does not match its declared type. Only genuine PNG, JPEG, and PDF files are accepted.`,
                  hi: `"${safeName}" को अस्वीकार कर दिया गया क्योंकि इसका वास्तविक फ़ाइल सिग्नेचर घोषित प्रकार से मेल नहीं खाता। केवल वास्तविक PNG, JPEG और PDF स्वीकार्य हैं।`,
                  kn: `"${safeName}" ತಿರಸ್ಕರಿಸಲಾಗಿದೆ ಏಕೆಂದರೆ ಅದರ ಬೈನರಿ ಫೈಲ್ ಸಿಗ್ನೇಚರ್ ಘೋಷಿತ ಪ್ರಕಾರಕ್ಕೆ ಹೊಂದಿಕೆಯಾಗುವುದಿಲ್ಲ. ನಿಜವಾದ PNG, JPEG ಮತ್ತು PDF ಮಾತ್ರ ಸ್ವೀಕರಿಸಲಾಗುತ್ತದೆ.`,
                }
              : sig.reasonCode === 'file_too_large'
                ? {
                    en: `"${safeName}" exceeds the 5 MB limit.`,
                    hi: `"${safeName}" 5 MB की सीमा से अधिक है।`,
                    kn: `"${safeName}" 5 MB ಮಿತಿಯನ್ನು ಮೀರಿದೆ.`,
                  }
                : {
                    en: `"${safeName}" was rejected: wrong file format. Only PNG, JPEG, and PDF files (verified by magic bytes) are accepted.`,
                    hi: `"${safeName}" अस्वीकार कर दी गई: गलत फ़ाइल प्रारूप। केवल PNG, JPEG और PDF फ़ाइलें (मैजिक बाइट्स द्वारा सत्यापित) स्वीकार्य हैं।`,
                    kn: `"${safeName}" ತಿರಸ್ಕರಿಸಲಾಗಿದೆ: ತಪ್ಪಾದ ಫೈಲ್ ಪ್ರಕಾರ. PNG, JPEG ಮತ್ತು PDF ಫೈಲ್‌ಗಳನ್ನು ಮಾತ್ರ ಸ್ವೀಕರಿಸಲಾಗುತ್ತದೆ.`,
                  };

          res.status(400).json({
            errorCode: 'INVALID_FILE_SIGNATURE',
            rejectedFile: safeName,
            message: reasonMessage,
          });
          return;
        }

        verifiedFiles.push({
          fileId: clientIds[i] || `file-${i}`,
          safeName,
          buffer: f.buffer,
          detectedMime: sig.detectedMime,
        });
      }

      res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('X-Accel-Buffering', 'no');

      const writeEvent = (payload: unknown) => {
        if (!res.writableEnded) {
          res.write(`${JSON.stringify(payload)}\n`);
        }
      };

      for (const vf of verifiedFiles) {
        writeEvent({
          type: 'file_status',
          fileId: vf.fileId,
          fileName: vf.safeName,
          status: 'reading',
        });
      }

      const results: DocumentAnalysisResult[] = await Promise.all(
        verifiedFiles.map(async (vf): Promise<DocumentAnalysisResult> => {
          try {
            const gate = await runDocumentGate(vf.buffer, vf.detectedMime);

            if (gate.gateStatus === 'could_not_read') {
              const item: DocumentAnalysisResult = {
                fileId: vf.fileId,
                fileName: vf.safeName,
                status: 'could_not_read',
                errorType: 'unreadable_file',
                gateModel: gate.modelUsed,
                gateAttempts: gate.attempts,
                documentTypeLabel: gate.documentTypeLabel,
                message: gate.message,
              };
              writeEvent({ type: 'file_result', result: item });
              return item;
            }

            if (gate.gateStatus === 'wrong_type') {
              const item: DocumentAnalysisResult = {
                fileId: vf.fileId,
                fileName: vf.safeName,
                status: 'wrong_type',
                errorType: 'wrong_document_type',
                gateModel: gate.modelUsed,
                gateAttempts: gate.attempts,
                documentTypeLabel: gate.documentTypeLabel,
                message: gate.message,
              };
              writeEvent({ type: 'file_result', result: item });
              return item;
            }

            const extracted = await runDocumentExtraction(
              vf.buffer,
              vf.detectedMime,
              vf.safeName
            );

            const item: DocumentAnalysisResult = {
              fileId: vf.fileId,
              fileName: vf.safeName,
              status: 'done',
              gateModel: gate.modelUsed,
              gateAttempts: gate.attempts,
              extractionModel: extracted.modelUsed,
              extractionAttempts: extracted.attempts,
              documentTypeLabel: gate.documentTypeLabel,
              message: gate.message,
              fields: extracted.fields,
              confidences: extracted.confidences,
              flaggedFields: extracted.flaggedFields,
            };
            writeEvent({ type: 'file_result', result: item });
            return item;
          } catch (err: unknown) {
            const classified = classifyGeminiErrorWithStatus(err);
            const errorType = classified.errorType;
            if (!(err instanceof ClassifiedGeminiError)) {
              console.error(
                `[scheme-saathi] step=document_analyze errorType=${errorType} status=${classified.httpStatus ?? 'none'}`
              );
            }
            const friendlyError =
              err instanceof ClassifiedGeminiError
                ? err.userMessage
                : getFriendlyErrorMessage(errorType);

            const item: DocumentAnalysisResult = {
              fileId: vf.fileId,
              fileName: vf.safeName,
              status: 'error',
              errorType,
              message: friendlyError,
            };
            writeEvent({ type: 'file_result', result: item });
            return item;
          } finally {
            // Release uploaded document bytes from memory immediately
            vf.buffer = Buffer.alloc(0);
          }
        })
      );

      const merged = mergeDocumentExtractions(results);
      writeEvent({
        type: 'complete',
        results,
        merged,
      });
      res.end();
    }
  );

  // Plain-language Gemini explanations & action plans per scheme (strictly grounded in deterministic results)
  app.post('/api/results/explain-batch', apiRateLimiter, async (req: Request, res: Response) => {
    const lang = parseLanguage(req.body?.lang);
    const rawProfile =
      req.body?.profile && typeof req.body.profile === 'object'
        ? (req.body.profile as Record<string, unknown>)
        : {};

    const { profile: cleanProfile } = sanitizeStudentProfile(rawProfile);
    const evaluations = evaluateAllSchemes(cleanProfile, SCHEMES);

    try {
      const explanations = await generateBatchExplanations(lang, cleanProfile, evaluations);
      res.json(explanations);
    } catch (err: unknown) {
      const classified = classifyGeminiErrorWithStatus(err);
      const errorType = classified.errorType;
      if (!(err instanceof ClassifiedGeminiError)) {
        console.error(
          `[scheme-saathi] step=explain_batch errorType=${errorType} status=${classified.httpStatus ?? 'none'}`
        );
      }
      res.status(502).json({
        errorCode: 'EXPLANATION_FAILED',
        errorType,
        message: getFriendlyErrorMessage(errorType),
      });
    }
  });

  // "Ask about my results" grounded Q&A chat (10-turn history, max 500 chars, standard & stuck modes)
  app.post('/api/results/chat', apiRateLimiter, async (req: Request, res: Response) => {
    const lang = parseLanguage(req.body?.lang);
    const rawQuestion = typeof req.body?.question === 'string' ? req.body.question.trim() : '';
    if (!rawQuestion) {
      res.status(400).json({
        errorCode: 'EMPTY_QUESTION',
        message: {
          en: 'Please enter a question about your scholarship results.',
          hi: 'कृपया अपने छात्रवृत्ति परिणामों के बारे में एक प्रश्न लिखें।',
          kn: 'ದಯವಿಟ್ಟು ನಿಮ್ಮ ವಿದ್ಯಾರ್ಥಿವೇತನ ಫಲಿತಾಂಶಗಳ ಕುರಿತು ಪ್ರಶ್ನೆಯನ್ನು ನಮೂದಿಸಿ.',
        },
      });
      return;
    }

    if (rawQuestion.length > 500) {
      res.status(400).json({
        errorCode: 'QUESTION_TOO_LONG',
        message: {
          en: 'Please keep your question within 500 characters.',
          hi: 'कृपया अपना प्रश्न 500 अक्षरों के भीतर रखें।',
          kn: 'ದಯವಿಟ್ಟು ನಿಮ್ಮ ಪ್ರಶ್ನೆಯನ್ನು 500 ಅಕ್ಷರಗಳ ಒಳಗೆ ಇರಿಸಿ.',
        },
      });
      return;
    }

    const rawMode = req.body?.mode;
    if (rawMode !== undefined && rawMode !== 'standard' && rawMode !== 'stuck') {
      res.status(400).json({
        errorCode: 'INVALID_CHAT_MODE',
        message: {
          en: 'Invalid chat mode parameter.',
          hi: 'अमान्य चैट मोड पैरामीटर।',
          kn: 'ಅಮಾನ್ಯ ಚಾಟ್ ಮೋಡ್ ಪ್ಯಾರಾಮೀಟರ್.',
        },
      });
      return;
    }
    const mode: ChatMode = rawMode === 'stuck' ? 'stuck' : 'standard';

    const allowedTasks: ChatTaskType[] = [
      'general',
      'fast',
      'complex',
      'deep_reasoning',
      'web_search',
    ];
    const rawTask = req.body?.taskType;
    const taskType: ChatTaskType = allowedTasks.includes(rawTask as ChatTaskType)
      ? (rawTask as ChatTaskType)
      : 'general';
    const hasConfirmedProfile = req.body?.hasConfirmedProfile !== false;

    const rawProfile =
      req.body?.profile && typeof req.body.profile === 'object'
        ? (req.body.profile as Record<string, unknown>)
        : {};
    const { profile: cleanProfile } = sanitizeStudentProfile(rawProfile);
    const defaultProvenance = createInitialProvenance('missing');
    const provenance: ProfileProvenanceMap =
      req.body?.provenance && typeof req.body.provenance === 'object'
        ? { ...defaultProvenance, ...(req.body.provenance as Partial<ProfileProvenanceMap>) }
        : defaultProvenance;

    const evaluations = evaluateAllSchemes(cleanProfile, SCHEMES, provenance);
    const rawHistory: unknown[] = Array.isArray(req.body?.history)
      ? (req.body.history as unknown[])
      : [];
    const history = rawHistory
      .filter(
        (m: unknown): m is { role: 'user' | 'assistant'; text: string } =>
          Boolean(m) &&
          typeof m === 'object' &&
          ((m as { role?: unknown }).role === 'user' ||
            (m as { role?: unknown }).role === 'assistant') &&
          typeof (m as { text?: unknown }).text === 'string' &&
          (m as { text: string }).text.trim().length > 0
      )
      .slice(-10)
      .map((m) => ({
        role: m.role,
        text: m.text.slice(0, 600),
      }));

    try {
      const reply = await answerGroundedResultsChat(
        lang,
        rawQuestion,
        history,
        cleanProfile,
        evaluations,
        mode,
        taskType,
        hasConfirmedProfile
      );
      res.json(reply);
    } catch (err: unknown) {
      const classified = classifyGeminiErrorWithStatus(err);
      const errorType = classified.errorType;
      if (!(err instanceof ClassifiedGeminiError)) {
        console.error(
          `[scheme-saathi] step=results_chat errorType=${errorType} status=${classified.httpStatus ?? 'none'}`
        );
      }
      res.status(502).json({
        errorCode: 'CHAT_FAILED',
        errorType,
        message: getFriendlyErrorMessage(errorType),
      });
    }
  });

  // What-If Simulator explanation endpoint — server recomputes deterministic diffs, Gemini explains only those diffs
  app.post('/api/results/explain-whatif', apiRateLimiter, async (req: Request, res: Response) => {
    const lang = parseLanguage(req.body?.lang);
    const rawBaseline = req.body?.baselineProfile;
    const rawSimulated = req.body?.simulatedProfile;

    if (
      !rawBaseline ||
      typeof rawBaseline !== 'object' ||
      !rawSimulated ||
      typeof rawSimulated !== 'object'
    ) {
      res.status(400).json({
        errorCode: 'INVALID_SIMULATION_INPUT',
        message: {
          en: 'Both baseline and simulated profile objects are required.',
          hi: 'मूल और सिम्युलेटेड प्रोफ़ाइल दोनों आवश्यक हैं।',
          kn: 'ಮೂಲ ಮತ್ತು ಸಿಮ್ಯುಲೇಟೆಡ್ ಪ್ರೊಫೈಲ್ ಎರಡೂ ಅಗತ್ಯವಿದೆ.',
        },
      });
      return;
    }

    const { profile: cleanBaseline } = sanitizeStudentProfile(
      rawBaseline as Record<string, unknown>
    );
    const { profile: cleanSimulated } = sanitizeStudentProfile(
      rawSimulated as Record<string, unknown>
    );

    const simulation = compareEligibilitySimulations(cleanBaseline, cleanSimulated, SCHEMES);

    try {
      const result = await explainWhatIfChanges(
        lang,
        cleanBaseline,
        cleanSimulated,
        simulation.diffs
      );
      res.json(result);
    } catch (err: unknown) {
      const classified = classifyGeminiErrorWithStatus(err);
      const errorType = classified.errorType;
      if (!(err instanceof ClassifiedGeminiError)) {
        console.error(
          `[scheme-saathi] step=explain_whatif errorType=${errorType} status=${classified.httpStatus ?? 'none'}`
        );
      }
      res.status(502).json({
        errorCode: 'WHATIF_EXPLAIN_FAILED',
        errorType,
        message: getFriendlyErrorMessage(errorType),
      });
    }
  });

  // Voice transcript parser (text only, after student confirmation; never stores or logs transcripts)
  app.post('/api/profile/parse-transcript', apiRateLimiter, async (req: Request, res: Response) => {
    const lang = parseLanguage(req.body?.lang);
    const transcript =
      typeof req.body?.transcript === 'string' ? req.body.transcript.trim() : '';

    if (!transcript) {
      res.status(400).json({
        errorCode: 'EMPTY_TRANSCRIPT',
        message: {
          en: 'Please provide or speak your details before requesting field suggestions.',
          hi: 'सुझाव प्राप्त करने से पहले कृपया अपना विवरण बोलें या लिखें।',
          kn: 'ಸಲಹೆಗಳನ್ನು ಪಡೆಯುವ ಮೊದಲು ದಯವಿಟ್ಟು ನಿಮ್ಮ ವಿವರಗಳನ್ನು ಮಾತನಾಡಿ ಅಥವಾ ನಮೂದಿಸಿ.',
        },
      });
      return;
    }

    if (transcript.length > 500) {
      res.status(400).json({
        errorCode: 'TRANSCRIPT_TOO_LONG',
        message: {
          en: 'Voice transcript cannot exceed 500 characters.',
          hi: 'वॉइस ट्रांसक्रिप्ट 500 अक्षरों से अधिक नहीं हो सकता।',
          kn: 'ಧ್ವನಿ ಪಠ್ಯವು 500 ಅಕ್ಷರಗಳನ್ನು ಮೀರುವಂತಿಲ್ಲ.',
        },
      });
      return;
    }

    try {
      const parsed = await parseVoiceTranscriptToProfileProposals(lang, transcript);
      res.json(parsed);
    } catch (err: unknown) {
      const classified = classifyGeminiErrorWithStatus(err);
      const errorType = classified.errorType;
      if (!(err instanceof ClassifiedGeminiError)) {
        console.error(
          `[scheme-saathi] step=parse_transcript errorType=${errorType} status=${classified.httpStatus ?? 'none'}`
        );
      }
      res.status(502).json({
        errorCode: 'TRANSCRIPT_PARSE_FAILED',
        errorType,
        message: getFriendlyErrorMessage(errorType),
      });
    }
  });

  // In-memory audio transcription using gemini-3.5-transcribe (never stores or logs audio/transcripts)
  app.post('/api/audio/transcribe', apiRateLimiter, (req: Request, res: Response) => {
    audioUpload.single('audio')(req, res, async (uploadErr: unknown) => {
      if (uploadErr) {
        const errObj = uploadErr as { code?: string };
        if (errObj?.code === 'LIMIT_FILE_SIZE') {
          res.status(400).json({
            errorCode: 'AUDIO_TOO_LARGE',
            message: {
              en: 'Audio recording exceeds the 10 MB limit. Please record a shorter clip.',
              hi: 'ऑडियो रिकॉर्डिंग 10 MB सीमा से अधिक है। कृपया छोटी रिकॉर्डिंग करें।',
              kn: 'ಆಡಿಯೋ ರೆಕಾರ್ಡಿಂಗ್ 10 MB ಮಿತಿಯನ್ನು ಮೀರಿದೆ. ದಯವಿಟ್ಟು ಚಿಕ್ಕ ಕ್ಲಿಪ್ ರೆಕಾರ್ಡ್ ಮಾಡಿ.',
            },
          });
          return;
        }
        res.status(400).json({
          errorCode: 'AUDIO_UPLOAD_ERROR',
          message: {
            en: 'Could not read audio upload. Please try recording again.',
            hi: 'ऑडियो अपलोड पढ़ा नहीं जा सका। कृपया फिर से रिकॉर्ड करें।',
            kn: 'ಆಡಿಯೋ ಅಪ್‌ಲೋಡ್ ಓದಲಾಗಲಿಲ್ಲ. ದಯವಿಟ್ಟು ಮತ್ತೆ ರೆಕಾರ್ಡ್ ಮಾಡಿ.',
          },
        });
        return;
      }

      const file = req.file;
      if (!file || !file.buffer || file.buffer.length === 0) {
        res.status(400).json({
          errorCode: 'EMPTY_AUDIO',
          message: {
            en: 'No audio was recorded. Please speak near your microphone and try again.',
            hi: 'कोई ऑडियो रिकॉर्ड नहीं हुआ। कृपया माइक्रोफ़ोन के पास बोलें और पुनः प्रयास करें।',
            kn: 'ಯಾವುದೇ ಆಡಿಯೋ ರೆಕಾರ್ಡ್ ಆಗಿಲ್ಲ. ದಯವಿಟ್ಟು ಮೈಕ್ರೋಫೋನ್ ಹತ್ತಿರ ಮಾತನಾಡಿ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.',
          },
        });
        return;
      }

      const lang = parseLanguage(req.body?.lang);
      const baseMime = (file.mimetype || 'audio/webm').split(';')[0].trim().toLowerCase();
      if (!ALLOWED_AUDIO_MIMES.has(baseMime)) {
        file.buffer = Buffer.alloc(0);
        res.status(400).json({
          errorCode: 'UNSUPPORTED_AUDIO_TYPE',
          message: {
            en: 'Unsupported audio format. Please record using your microphone in the browser.',
            hi: 'असमर्थित ऑडियो प्रारूप। कृपया ब्राउज़र में माइक्रोफ़ोन से रिकॉर्ड करें।',
            kn: 'ಬೆಂಬಲಿತವಲ್ಲದ ಆಡಿಯೋ ಸ್ವರೂಪ. ದಯವಿಟ್ಟು ಬ್ರೌಸರ್ ಮೈಕ್ರೋಫೋನ್ ಬಳಸಿ ರೆಕಾರ್ಡ್ ಮಾಡಿ.',
          },
        });
        return;
      }

      try {
        const result = await transcribeAudioBuffer(lang, file.buffer, baseMime);
        res.json(result);
      } catch (err: unknown) {
        const classified = classifyGeminiErrorWithStatus(err);
        const errorType = classified.errorType;
        if (!(err instanceof ClassifiedGeminiError)) {
          console.error(
            `[scheme-saathi] step=audio_transcribe errorType=${errorType} status=${classified.httpStatus ?? 'none'}`
          );
        }
        res.status(502).json({
          errorCode: 'AUDIO_TRANSCRIBE_FAILED',
          errorType,
          message: getFriendlyErrorMessage(errorType),
        });
      } finally {
        file.buffer = Buffer.alloc(0);
      }
    });
  });

  // Optional "Check official page" per scheme — labeled "Suggested update, not verified"
  app.post(
    '/api/schemes/:id/check-official',
    apiRateLimiter,
    async (req: Request, res: Response) => {
      const schemeId = String(req.params.id || '').trim();
      const scheme = SCHEMES.find((s) => s.id === schemeId);

      if (!scheme) {
        res.status(404).json({
          errorCode: 'SCHEME_NOT_FOUND',
          message: {
            en: 'Scheme was not found in the verified catalog.',
            hi: 'यह योजना सत्यापित सूची में नहीं मिली।',
            kn: 'ಪರಿಶೀಲಿಸಿದ ಪಟ್ಟಿಯಲ್ಲಿ ಈ ಯೋಜನೆ ಕಂಡುಬಂದಿಲ್ಲ.',
          },
        });
        return;
      }

      try {
        const suggestedUpdate = await checkOfficialSchemeStatus(scheme);
        res.json({ suggestedUpdate });
      } catch (err: unknown) {
        const classified = classifyGeminiErrorWithStatus(err);
        const errorType = classified.errorType;
        if (!(err instanceof ClassifiedGeminiError)) {
          console.error(
            `[scheme-saathi] step=check_official errorType=${errorType} status=${classified.httpStatus ?? 'none'}`
          );
        }
        res.status(502).json({
          errorCode: 'OFFICIAL_CHECK_FAILED',
          errorType,
          message: getFriendlyErrorMessage(errorType),
        });
      }
    }
  );

  // Serve Vite dev middleware in development or compiled static bundle in production
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  // In development (AI Studio preview), nginx occupies PORT=8080 and proxies to port 3000.
  // In production (Cloud Run Dockerfile), listen on process.env.PORT (default 8080).
  const port =
    process.env.NODE_ENV === 'production' ? Number(process.env.PORT) || 8080 : 3000;

  app.listen(port, '0.0.0.0', () => {
    console.log(`Scheme Saathi server listening on http://0.0.0.0:${port}`);
  });
}

startServer();
