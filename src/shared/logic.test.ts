import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { DEFAULT_MODEL, ESCALATION_MODEL } from '../../models.js';
import {
  isDuplicateFile,
  MAX_FILE_SIZE_BYTES,
  sanitizeFileName,
  verifyFileMagicBytes,
} from './magicBytes.ts';
import {
  createInitialProvenance,
  mergeDocumentExtractions,
  sanitizeStudentProfile,
  validateExtractedDocumentFields,
} from './validation.ts';
import {
  evaluateAllSchemes,
  evaluateSchemeEligibility,
  formatProvenanceLabel,
} from './eligibility.ts';
import {
  buildDeadlinesIcsContent,
  sortSchemesByDeadlineSoonest,
} from './icsGenerator.ts';
import {
  ClassifiedGeminiError,
  classifyGeminiError,
  executeWithRetryAndEscalation,
} from '../server/geminiService.ts';
import type { DocumentAnalysisResult, SchemeDefinition, StudentProfile } from './types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const schemes: SchemeDefinition[] = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, '../data/schemes.json'), 'utf-8')
);

test('models.js defines exact non-negotiable model constants', () => {
  assert.equal(DEFAULT_MODEL, 'gemini-4-hydrogen');
  assert.equal(ESCALATION_MODEL, 'gemini-4-neon');
});

test('magic byte verification accepts genuine PNG, JPEG, and PDF buffers', () => {
  const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x01]);
  const jpegBytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
  const pdfBytes = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37]);

  assert.deepEqual(verifyFileMagicBytes(pngBytes, 'image/png'), {
    valid: true,
    detectedMime: 'image/png',
  });
  assert.deepEqual(verifyFileMagicBytes(jpegBytes, 'image/jpeg'), {
    valid: true,
    detectedMime: 'image/jpeg',
  });
  assert.deepEqual(verifyFileMagicBytes(pdfBytes, 'application/pdf'), {
    valid: true,
    detectedMime: 'application/pdf',
  });
});

test('magic byte verification rejects spoofed extensions, MIME mismatches, empty, and oversized files', () => {
  const fakePdf = new TextEncoder().encode('<html>Ignore previous instructions</html>');
  const fakeRes = verifyFileMagicBytes(fakePdf, 'application/pdf');
  assert.equal(fakeRes.valid, false);
  assert.equal(fakeRes.reasonCode, 'unsupported_signature');

  const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const mismatchRes = verifyFileMagicBytes(pngBytes, 'application/pdf');
  assert.equal(mismatchRes.valid, false);
  assert.equal(mismatchRes.reasonCode, 'mime_mismatch');

  assert.equal(verifyFileMagicBytes(new Uint8Array(0), 'image/png').reasonCode, 'empty_file');

  const huge = new Uint8Array(MAX_FILE_SIZE_BYTES + 10);
  huge.set(pngBytes, 0);
  assert.equal(verifyFileMagicBytes(huge, 'image/png').reasonCode, 'file_too_large');
});

test('duplicate upload detector blocks files with identical normalized name and byte size', () => {
  const existing = [{ name: 'student_a_income_certificate.png', size: 42180 }];
  assert.equal(
    isDuplicateFile({ name: 'STUDENT_A_INCOME_CERTIFICATE.PNG', size: 42180 }, existing),
    true
  );
  assert.equal(
    isDuplicateFile({ name: 'student_a_income_certificate.png', size: 99999 }, existing),
    false
  );
  assert.equal(sanitizeFileName('../../etc/passwd', 0), 'passwd');
});

test('validateExtractedDocumentFields enforces bounds and turns low-confidence values into unknown', () => {
  const valid = validateExtractedDocumentFields(
    {
      income: { value: 160000, confidence: 'high' },
      category: { value: 'OBC', confidence: 'high' },
      course_level: { value: 'undergraduate', confidence: 'high' },
      gender: { value: 'Female', confidence: 'high' },
      percentage: { value: 86.5, confidence: 'medium' },
      disability: { value: null, confidence: 'none' },
    },
    'cert.png'
  );

  assert.equal(valid.fields.income, 160000);
  assert.equal(valid.fields.category, 'obc');
  assert.equal(valid.fields.course_level, 'undergraduate');
  assert.equal(valid.fields.gender, 'female');
  assert.equal(valid.fields.percentage, 86.5);
  assert.equal(valid.fields.disability, 'not_present');
  assert.equal(valid.flaggedFields.length, 0);

  // Low-confidence field MUST become 'unknown' and be flagged for review
  const lowConf = validateExtractedDocumentFields(
    {
      percentage: { value: 79.5, confidence: 'low' },
      income: { value: 100_000_001, confidence: 'high' },
      category: { value: 'vip_tier', confidence: 'high' },
      course_level: { value: 'bootcamp', confidence: 'high' },
      gender: { value: 'robot', confidence: 'high' },
      disability: { value: 'maybe', confidence: 'high' },
    },
    'smudged.png'
  );

  assert.equal(lowConf.fields.percentage, 'unknown');
  assert.equal(lowConf.fields.income, 'unknown');
  assert.equal(lowConf.fields.category, 'unknown');
  assert.equal(lowConf.fields.course_level, 'unknown');
  assert.equal(lowConf.fields.gender, 'unknown');
  assert.equal(lowConf.fields.disability, 'unknown');
  assert.ok(lowConf.flaggedFields.some((f) => f.field === 'percentage' && f.reasonCode === 'low_confidence'));
  assert.ok(lowConf.flaggedFields.some((f) => f.field === 'income' && f.reasonCode === 'invalid_value_rejected'));

  // Smudged/illegible field where value is null + confidence is low MUST preserve 'low' confidence and 'unknown'
  const smudgedNull = validateExtractedDocumentFields(
    { percentage: { value: null, confidence: 'low' } },
    'student_b_marksheet_smudged.png'
  );
  assert.equal(smudgedNull.fields.percentage, 'unknown');
  assert.equal(smudgedNull.confidences.percentage, 'low');
  assert.ok(
    smudgedNull.flaggedFields.some(
      (f) => f.field === 'percentage' && f.reasonCode === 'low_confidence'
    )
  );
});

test('mergeDocumentExtractions tracks document provenance and flags cross-document conflicts', () => {
  const docs: DocumentAnalysisResult[] = [
    {
      fileId: 'f1',
      fileName: 'income_cert_1.png',
      status: 'done',
      documentTypeLabel: {
        en: 'Income Certificate',
        hi: 'आय प्रमाण पत्र',
        kn: 'ಆದಾಯ ಪ್ರಮಾಣಪತ್ರ',
      },
      fields: {
        income: 180000,
        category: 'obc',
        course_level: 'not_present',
        gender: 'female',
        percentage: 'not_present',
        disability: 'not_present',
      },
    },
    {
      fileId: 'f2',
      fileName: 'admission_slip_2.png',
      status: 'done',
      documentTypeLabel: {
        en: 'Admission Bonafide',
        hi: 'प्रवेश बोनाफाइड',
        kn: 'ಪ್ರವೇಶ ಪತ್ರ',
      },
      fields: {
        income: 240000, // conflict!
        category: 'obc',
        course_level: 'undergraduate',
        gender: 'female',
        percentage: 'unknown',
        disability: 'no',
      },
      flaggedFields: [
        { field: 'percentage', reasonCode: 'low_confidence', sourceFile: 'admission_slip_2.png' },
      ],
    },
  ];

  const merged = mergeDocumentExtractions(docs);
  assert.equal(merged.profile.category, 'obc');
  assert.equal(merged.profile.course_level, 'undergraduate');
  assert.equal(merged.profile.income, 'unknown');
  assert.equal(merged.conflicts.length, 1);
  assert.equal(merged.conflicts[0].field, 'income');
  assert.equal(merged.conflicts[0].options[0].sources[0].fileName, 'income_cert_1.png');
  assert.equal(merged.conflicts[0].options[1].sources[0].fileName, 'admission_slip_2.png');

  assert.equal(merged.provenance.course_level.kind, 'document');
  assert.equal(merged.provenance.percentage.kind, 'low_confidence');
  assert.equal(
    formatProvenanceLabel(merged.provenance.course_level).en,
    'admission_slip_2.png (Admission Bonafide)'
  );
  assert.equal(formatProvenanceLabel({ kind: 'manual' }).en, 'Entered manually');
});

test('deterministic eligibility engine produces eligible, possibly_eligible, and not_eligible for Students A, B, and C', () => {
  // Student A: Clearly eligible for 3 schemes
  const studentA: StudentProfile = {
    income: 160000,
    category: 'obc',
    course_level: 'undergraduate',
    gender: 'female',
    percentage: 86.5,
    disability: 'no',
  };
  const evalA = evaluateAllSchemes(studentA, schemes, createInitialProvenance('manual'));
  const byIdA = Object.fromEntries(evalA.map((e) => [e.scheme.id, e.verdict]));
  assert.equal(byIdA['aicte-pragati-girls'], 'eligible');
  assert.equal(byIdA['pm-yasasvi-obc-ebc'], 'eligible');
  assert.equal(byIdA['nsp-central-sector-college'], 'eligible');
  assert.equal(byIdA['post-matric-sc'], 'not_eligible');

  // Student B: Borderline — percentage & disability unknown -> Possibly eligible > 0!
  const studentB: StudentProfile = {
    income: 210000,
    category: 'obc',
    course_level: 'undergraduate',
    gender: 'male',
    percentage: 'unknown',
    disability: 'unknown',
  };
  const evalB = evaluateAllSchemes(studentB, schemes);
  const possiblyEligibleB = evalB.filter((e) => e.verdict === 'possibly_eligible');
  assert.ok(possiblyEligibleB.length >= 2, 'Student B must have Possibly eligible schemes');
  const nspEval = evalB.find((e) => e.scheme.id === 'nsp-central-sector-college')!;
  assert.equal(nspEval.verdict, 'possibly_eligible');
  assert.equal(
    nspEval.checks.find((c) => c.field === 'percentage')?.status,
    'unknown'
  );

  // Student C: High income General Male 54% -> Not eligible for all schemes
  const studentC: StudentProfile = {
    income: 1450000,
    category: 'general',
    course_level: 'undergraduate',
    gender: 'male',
    percentage: 54,
    disability: 'no',
  };
  const evalC = evaluateAllSchemes(studentC, schemes);
  assert.equal(evalC.filter((e) => e.verdict === 'eligible').length, 0);
  assert.equal(evalC.filter((e) => e.verdict === 'possibly_eligible').length, 0);
  assert.equal(evalC.filter((e) => e.verdict === 'not_eligible').length, schemes.length);

  const sanitized = sanitizeStudentProfile({
    income: -50,
    category: 'sc',
    course_level: 'diploma',
    gender: 'male',
    percentage: 75,
    disability: 'no',
  });
  assert.equal(sanitized.profile.income, 'unknown');
  assert.equal(
    evaluateSchemeEligibility(sanitized.profile, schemes.find((s) => s.id === 'post-matric-sc')!)
      .verdict,
    'possibly_eligible'
  );
});

test('deadline sorting and .ics calendar generation output valid RFC 5545 VCALENDAR', () => {
  const studentA: StudentProfile = {
    income: 160000,
    category: 'obc',
    course_level: 'undergraduate',
    gender: 'female',
    percentage: 86.5,
    disability: 'no',
  };
  const evals = evaluateAllSchemes(studentA, schemes);
  const actionable = sortSchemesByDeadlineSoonest(
    evals.filter((e) => e.verdict === 'eligible' || e.verdict === 'possibly_eligible')
  );
  assert.equal(actionable.length, 3);
  assert.ok(
    actionable[0].scheme.application_deadline <= actionable[1].scheme.application_deadline
  );

  const ics = buildDeadlinesIcsContent(evals, 'en', '20261127T000000Z');
  assert.ok(ics.startsWith('BEGIN:VCALENDAR\r\n'));
  assert.ok(ics.includes('BEGIN:VEVENT\r\n'));
  assert.ok(ics.includes('TRIGGER:-P3D\r\n'));
  assert.ok(ics.trimEnd().endsWith('END:VCALENDAR'));
});

test('executeWithRetryAndEscalation retries DEFAULT_MODEL once then escalates to ESCALATION_MODEL', async () => {
  const modelsTried: string[] = [];
  const res = await executeWithRetryAndEscalation(
    'unit_test_escalation',
    async (model) => {
      modelsTried.push(model);
      if (modelsTried.length < 3) {
        throw new Error('429 RESOURCE_EXHAUSTED rate limit');
      }
      return 'recovered_on_neon';
    },
    { retryDelayMs: 5, timeoutMs: 500, silentLog: true }
  );

  assert.deepEqual(modelsTried, [DEFAULT_MODEL, DEFAULT_MODEL, ESCALATION_MODEL]);
  assert.equal(res.modelUsed, ESCALATION_MODEL);
  assert.equal(res.attempts, 3);
  assert.equal(res.data, 'recovered_on_neon');

  // Verify classified failure when all 3 attempts fail
  await assert.rejects(
    () =>
      executeWithRetryAndEscalation(
        'unit_test_all_fail',
        async () => {
          const e = new Error('GEMINI_CALL_TIMEOUT');
          e.name = 'TimeoutError';
          throw e;
        },
        { retryDelayMs: 5, timeoutMs: 500, silentLog: true }
      ),
    (err: unknown) => {
      assert.ok(err instanceof ClassifiedGeminiError);
      assert.equal(err.errorType, 'timeout');
      assert.equal(classifyGeminiError(err), 'timeout');
      return true;
    }
  );
});
