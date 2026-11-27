import {
  ALLOWED_CATEGORIES,
  ALLOWED_COURSE_LEVELS,
  ALLOWED_DISABILITY,
  ALLOWED_GENDERS,
  PROFILE_FIELD_KEYS,
} from './types.ts';
import type {
  CategoryValue,
  CourseLevelValue,
  DisabilityValue,
  DocumentAnalysisResult,
  DocumentSourceRef,
  FieldConfidence,
  FieldConfidencesMap,
  FieldConflict,
  FieldValidationFlag,
  GenderValue,
  MergedProfileResult,
  ProfileFieldKey,
  ProfileProvenanceMap,
  RawDocumentExtractionWithConfidence,
  StudentProfile,
  TrilingualText,
  ValidatedDocumentFields,
} from './types.ts';

export const MAX_INCOME_INCLUSIVE = 100_000_000;

function unwrapExtractedEntry(entry: unknown): {
  rawValue: unknown;
  confidence: FieldConfidence;
} {
  if (
    entry !== null &&
    typeof entry === 'object' &&
    'value' in (entry as Record<string, unknown>)
  ) {
    const obj = entry as { value: unknown; confidence?: unknown };
    const rawConf = typeof obj.confidence === 'string' ? obj.confidence.toLowerCase() : 'high';
    const confidence: FieldConfidence =
      rawConf === 'high' || rawConf === 'medium' || rawConf === 'low' || rawConf === 'none'
        ? rawConf
        : 'high';
    return { rawValue: obj.value, confidence };
  }
  return { rawValue: entry, confidence: 'high' };
}

function isNotPresent(val: unknown): boolean {
  if (val === null || val === undefined) return true;
  if (typeof val === 'string') {
    const trimmed = val.trim().toLowerCase();
    return trimmed === '' || trimmed === 'not_present' || trimmed === 'null' || trimmed === 'none';
  }
  return false;
}

function isExplicitUnknown(val: unknown): boolean {
  return typeof val === 'string' && val.trim().toLowerCase() === 'unknown';
}

export function validateIncomeValue(val: unknown): {
  status: 'valid' | 'not_present' | 'unknown' | 'invalid';
  value: number | 'unknown' | 'not_present';
} {
  if (isNotPresent(val)) return { status: 'not_present', value: 'not_present' };
  if (isExplicitUnknown(val)) return { status: 'unknown', value: 'unknown' };

  const num =
    typeof val === 'number'
      ? val
      : typeof val === 'string'
        ? Number(val.replace(/[,₹\s]/g, ''))
        : Number.NaN;

  if (!Number.isFinite(num) || num < 0 || num > MAX_INCOME_INCLUSIVE) {
    return { status: 'invalid', value: 'unknown' };
  }

  return { status: 'valid', value: Math.round(num) };
}

export function validatePercentageValue(val: unknown): {
  status: 'valid' | 'not_present' | 'unknown' | 'invalid';
  value: number | 'unknown' | 'not_present';
} {
  if (isNotPresent(val)) return { status: 'not_present', value: 'not_present' };
  if (isExplicitUnknown(val)) return { status: 'unknown', value: 'unknown' };

  const num =
    typeof val === 'number'
      ? val
      : typeof val === 'string'
        ? Number(val.replace(/[%\s]/g, ''))
        : Number.NaN;

  if (!Number.isFinite(num) || num < 0 || num > 100) {
    return { status: 'invalid', value: 'unknown' };
  }

  return { status: 'valid', value: Math.round(num * 100) / 100 };
}

function validateAllowedEnum<T extends string>(
  val: unknown,
  allowed: readonly T[],
  aliases?: Record<string, T>
): {
  status: 'valid' | 'not_present' | 'unknown' | 'invalid';
  value: T | 'unknown' | 'not_present';
} {
  if (isNotPresent(val)) return { status: 'not_present', value: 'not_present' };
  if (isExplicitUnknown(val)) return { status: 'unknown', value: 'unknown' };
  if (typeof val !== 'string') return { status: 'invalid', value: 'unknown' };

  const normalized = val.trim().toLowerCase();
  if ((allowed as readonly string[]).includes(normalized)) {
    return { status: 'valid', value: normalized as T };
  }
  if (aliases && normalized in aliases) {
    return { status: 'valid', value: aliases[normalized] };
  }

  return { status: 'invalid', value: 'unknown' };
}

const CATEGORY_ALIASES: Record<string, CategoryValue> = {
  gen: 'general',
  unreserved: 'general',
  ur: 'general',
  'general (unreserved)': 'general',
  'other backward class': 'obc',
  'obc (other backward class)': 'obc',
  'scheduled caste': 'sc',
  'scheduled tribe': 'st',
  'economically weaker section': 'ews',
};

const COURSE_LEVEL_ALIASES: Record<string, CourseLevelValue> = {
  '11': 'class_11_12',
  '12': 'class_11_12',
  '11th': 'class_11_12',
  '12th': 'class_11_12',
  higher_secondary: 'class_11_12',
  hsc: 'class_11_12',
  intermediate: 'class_11_12',
  polytechnic: 'diploma',
  ug: 'undergraduate',
  bachelors: 'undergraduate',
  btech: 'undergraduate',
  ba: 'undergraduate',
  bsc: 'undergraduate',
  bcom: 'undergraduate',
  pg: 'postgraduate',
  masters: 'postgraduate',
  mtech: 'postgraduate',
  ma: 'postgraduate',
  msc: 'postgraduate',
  mba: 'postgraduate',
  doctorate: 'phd',
  doctoral: 'phd',
};

const GENDER_ALIASES: Record<string, GenderValue> = {
  f: 'female',
  woman: 'female',
  girl: 'female',
  m: 'male',
  man: 'male',
  boy: 'male',
  non_binary: 'other',
  transgender: 'other',
  third_gender: 'other',
};

const DISABILITY_ALIASES: Record<string, DisabilityValue> = {
  true: 'yes',
  pwd: 'yes',
  divyang: 'yes',
  false: 'no',
};

/**
 * Validates every extracted field from a single document in code.
 * Low-confidence values and out-of-range/invalid values become "unknown" and are flagged for review.
 */
export function validateExtractedDocumentFields(
  raw: RawDocumentExtractionWithConfidence,
  sourceFile?: string
): {
  fields: ValidatedDocumentFields;
  confidences: FieldConfidencesMap;
  flaggedFields: FieldValidationFlag[];
} {
  const flaggedFields: FieldValidationFlag[] = [];
  const confidences: FieldConfidencesMap = {
    income: 'none',
    category: 'none',
    course_level: 'none',
    gender: 'none',
    percentage: 'none',
    disability: 'none',
  };

  function processField<T extends string | number>(
    field: ProfileFieldKey,
    rawEntry: unknown,
    validator: (v: unknown) => {
      status: 'valid' | 'not_present' | 'unknown' | 'invalid';
      value: T | 'unknown' | 'not_present';
    }
  ): T | 'unknown' | 'not_present' {
    const { rawValue, confidence } = unwrapExtractedEntry(rawEntry);
    const res = validator(rawValue);

    if (res.status === 'not_present') {
      if (confidence === 'low') {
        confidences[field] = 'low';
        flaggedFields.push({
          field,
          reasonCode: 'low_confidence',
          sourceFile,
        });
        return 'unknown';
      }
      confidences[field] = 'none';
      return 'not_present';
    }

    if (res.status === 'invalid') {
      confidences[field] = 'low';
      flaggedFields.push({
        field,
        reasonCode: 'invalid_value_rejected',
        sourceFile,
      });
      return 'unknown';
    }

    if (res.status === 'unknown') {
      confidences[field] = 'low';
      flaggedFields.push({
        field,
        reasonCode: 'low_confidence',
        sourceFile,
      });
      return 'unknown';
    }

    // Valid value, but check extraction confidence!
    // Low-confidence fields MUST produce "unknown" for rules and be marked clearly for review.
    confidences[field] = confidence;
    if (confidence === 'low') {
      flaggedFields.push({
        field,
        reasonCode: 'low_confidence',
        sourceFile,
        tentativeDisplayValue: res.value as string | number,
      });
      return 'unknown';
    }

    return res.value;
  }

  const income = processField('income', raw.income, validateIncomeValue);
  const category = processField('category', raw.category, (v) =>
    validateAllowedEnum(v, ALLOWED_CATEGORIES, CATEGORY_ALIASES)
  );
  const course_level = processField('course_level', raw.course_level, (v) =>
    validateAllowedEnum(v, ALLOWED_COURSE_LEVELS, COURSE_LEVEL_ALIASES)
  );
  const gender = processField('gender', raw.gender, (v) =>
    validateAllowedEnum(v, ALLOWED_GENDERS, GENDER_ALIASES)
  );
  const percentage = processField('percentage', raw.percentage, validatePercentageValue);
  const disability = processField('disability', raw.disability, (v) =>
    validateAllowedEnum(v, ALLOWED_DISABILITY, DISABILITY_ALIASES)
  );

  return {
    fields: {
      income,
      category,
      course_level,
      gender,
      percentage,
      disability,
    },
    confidences,
    flaggedFields,
  };
}

/**
 * Validates a full StudentProfile before deterministic eligibility evaluation.
 */
export function sanitizeStudentProfile(input: Record<string, unknown>): {
  profile: StudentProfile;
  invalidFields: ProfileFieldKey[];
} {
  const invalidFields: ProfileFieldKey[] = [];

  const incomeRes = validateIncomeValue(input.income);
  if (incomeRes.status === 'invalid') invalidFields.push('income');

  const categoryRes = validateAllowedEnum(input.category, ALLOWED_CATEGORIES, CATEGORY_ALIASES);
  if (categoryRes.status === 'invalid') invalidFields.push('category');

  const courseRes = validateAllowedEnum(
    input.course_level,
    ALLOWED_COURSE_LEVELS,
    COURSE_LEVEL_ALIASES
  );
  if (courseRes.status === 'invalid') invalidFields.push('course_level');

  const genderRes = validateAllowedEnum(input.gender, ALLOWED_GENDERS, GENDER_ALIASES);
  if (genderRes.status === 'invalid') invalidFields.push('gender');

  const percentageRes = validatePercentageValue(input.percentage);
  if (percentageRes.status === 'invalid') invalidFields.push('percentage');

  const disabilityRes = validateAllowedEnum(
    input.disability,
    ALLOWED_DISABILITY,
    DISABILITY_ALIASES
  );
  if (disabilityRes.status === 'invalid') invalidFields.push('disability');

  return {
    profile: {
      income: incomeRes.status === 'valid' ? (incomeRes.value as number) : 'unknown',
      category: categoryRes.status === 'valid' ? (categoryRes.value as CategoryValue) : 'unknown',
      course_level:
        courseRes.status === 'valid' ? (courseRes.value as CourseLevelValue) : 'unknown',
      gender: genderRes.status === 'valid' ? (genderRes.value as GenderValue) : 'unknown',
      percentage: percentageRes.status === 'valid' ? (percentageRes.value as number) : 'unknown',
      disability:
        disabilityRes.status === 'valid' ? (disabilityRes.value as DisabilityValue) : 'unknown',
    },
    invalidFields,
  };
}

const DEFAULT_DOC_TYPE: TrilingualText = {
  en: 'Document',
  hi: 'दस्तावेज़',
  kn: 'ದಾಖಲೆ',
};

export function createInitialProvenance(kind: 'missing' | 'manual' = 'missing'): ProfileProvenanceMap {
  return {
    income: { kind },
    category: { kind },
    course_level: { kind },
    gender: { kind },
    percentage: { kind },
    disability: { kind },
  };
}

/**
 * Merges validated fields across multiple processed documents, tracking document provenance
 * (file name + document type), confidence, review flags, and cross-document value conflicts.
 */
export function mergeDocumentExtractions(
  results: DocumentAnalysisResult[]
): MergedProfileResult {
  const doneDocs = results.filter((r) => r.status === 'done' && r.fields);

  const profile: StudentProfile = {
    income: 'unknown',
    category: 'unknown',
    course_level: 'unknown',
    gender: 'unknown',
    percentage: 'unknown',
    disability: 'unknown',
  };

  const conflicts: FieldConflict[] = [];
  const flaggedFields: FieldValidationFlag[] = [];
  const provenance: ProfileProvenanceMap = createInitialProvenance('missing');

  for (const doc of doneDocs) {
    if (doc.flaggedFields) {
      flaggedFields.push(...doc.flaggedFields);
    }
  }

  for (const key of PROFILE_FIELD_KEYS) {
    const valueMap = new Map<
      string,
      { value: string | number; sources: DocumentSourceRef[]; bestConfidence: FieldConfidence }
    >();

    for (const doc of doneDocs) {
      const val = doc.fields?.[key];
      const conf = doc.confidences?.[key] ?? 'high';
      const sourceRef: DocumentSourceRef = {
        fileName: doc.fileName,
        documentType: doc.documentTypeLabel ?? DEFAULT_DOC_TYPE,
      };

      if (val !== undefined && val !== 'not_present' && val !== 'unknown') {
        const mapKey = String(val);
        const existing = valueMap.get(mapKey);
        if (existing) {
          if (!existing.sources.some((s) => s.fileName === sourceRef.fileName)) {
            existing.sources.push(sourceRef);
          }
          if (conf === 'high') existing.bestConfidence = 'high';
        } else {
          valueMap.set(mapKey, {
            value: val,
            sources: [sourceRef],
            bestConfidence: conf,
          });
        }
      }
    }

    const distinctEntries = Array.from(valueMap.values());

    if (distinctEntries.length === 1) {
      const single = distinctEntries[0];
      (profile as Record<ProfileFieldKey, unknown>)[key] = single.value;
      provenance[key] = {
        kind: 'document',
        sources: single.sources,
        confidence: single.bestConfidence,
      };
    } else if (distinctEntries.length > 1) {
      (profile as Record<ProfileFieldKey, unknown>)[key] = 'unknown';
      conflicts.push({
        field: key,
        options: distinctEntries.map((d) => ({
          value: d.value,
          sources: d.sources,
        })),
      });
      provenance[key] = { kind: 'missing' };
    } else {
      (profile as Record<ProfileFieldKey, unknown>)[key] = 'unknown';

      const lowConfFlag = flaggedFields.find(
        (f) => f.field === key && f.reasonCode === 'low_confidence'
      );
      if (lowConfFlag) {
        const matchingDoc = doneDocs.find((d) => d.fileName === lowConfFlag.sourceFile);
        provenance[key] = {
          kind: 'low_confidence',
          sources: matchingDoc
            ? [
                {
                  fileName: matchingDoc.fileName,
                  documentType: matchingDoc.documentTypeLabel ?? DEFAULT_DOC_TYPE,
                },
              ]
            : [],
          tentativeValue: lowConfFlag.tentativeDisplayValue,
        };
      } else {
        provenance[key] = { kind: 'missing' };
        const alreadyFlagged = flaggedFields.some((f) => f.field === key);
        if (!alreadyFlagged) {
          flaggedFields.push({ field: key, reasonCode: 'missing_after_merge' });
        }
      }
    }
  }

  return {
    profile,
    conflicts,
    flaggedFields,
    provenance,
  };
}
