export type Language = 'en' | 'hi' | 'kn';

export interface TrilingualText {
  en: string;
  hi: string;
  kn: string;
}

export type AllowedMimeType = 'image/png' | 'image/jpeg' | 'application/pdf';

export const ALLOWED_CATEGORIES = ['general', 'obc', 'sc', 'st', 'ews'] as const;
export type CategoryValue = (typeof ALLOWED_CATEGORIES)[number];

export const ALLOWED_COURSE_LEVELS = [
  'class_11_12',
  'diploma',
  'undergraduate',
  'postgraduate',
  'phd',
] as const;
export type CourseLevelValue = (typeof ALLOWED_COURSE_LEVELS)[number];

export const ALLOWED_GENDERS = ['female', 'male', 'other'] as const;
export type GenderValue = (typeof ALLOWED_GENDERS)[number];

export const ALLOWED_DISABILITY = ['yes', 'no'] as const;
export type DisabilityValue = (typeof ALLOWED_DISABILITY)[number];

export type UnknownOr<T> = T | 'unknown';

export type FieldConfidence = 'high' | 'medium' | 'low' | 'none';

export interface StudentProfile {
  income: UnknownOr<number>;
  category: UnknownOr<CategoryValue>;
  course_level: UnknownOr<CourseLevelValue>;
  gender: UnknownOr<GenderValue>;
  percentage: UnknownOr<number>;
  disability: UnknownOr<DisabilityValue>;
}

export type ProfileFieldKey = keyof StudentProfile;

export const PROFILE_FIELD_KEYS: ProfileFieldKey[] = [
  'income',
  'category',
  'course_level',
  'gender',
  'percentage',
  'disability',
];

export type FileProcessStatus =
  | 'queued' // Displayed as "Waiting"
  | 'reading' // Displayed as "Reading"
  | 'done' // Displayed as "Done"
  | 'could_not_read' // Displayed as "Could not read"
  | 'wrong_type' // Displayed as "Wrong type"
  | 'error'; // Specific failure reason shown

export type GeminiErrorType =
  | 'timeout'
  | 'rate_limit'
  | 'api_key_error'
  | 'model_not_found'
  | 'unreadable_file'
  | 'wrong_document_type'
  | 'server_error';

export interface ExtractedFieldItem<T = unknown> {
  value: T;
  confidence: FieldConfidence;
}

export interface RawDocumentExtractionWithConfidence {
  income?: ExtractedFieldItem<unknown> | unknown;
  category?: ExtractedFieldItem<unknown> | unknown;
  course_level?: ExtractedFieldItem<unknown> | unknown;
  gender?: ExtractedFieldItem<unknown> | unknown;
  percentage?: ExtractedFieldItem<unknown> | unknown;
  disability?: ExtractedFieldItem<unknown> | unknown;
}

export interface ValidatedDocumentFields {
  income: number | 'unknown' | 'not_present';
  category: CategoryValue | 'unknown' | 'not_present';
  course_level: CourseLevelValue | 'unknown' | 'not_present';
  gender: GenderValue | 'unknown' | 'not_present';
  percentage: number | 'unknown' | 'not_present';
  disability: DisabilityValue | 'unknown' | 'not_present';
}

export type FieldConfidencesMap = Record<ProfileFieldKey, FieldConfidence>;

export interface FieldValidationFlag {
  field: ProfileFieldKey;
  reasonCode: 'invalid_value_rejected' | 'low_confidence' | 'missing_after_merge';
  sourceFile?: string;
  tentativeDisplayValue?: string | number;
}

export interface DocumentSourceRef {
  fileName: string;
  documentType: TrilingualText;
}

export type FieldProvenance =
  | { kind: 'document'; sources: DocumentSourceRef[]; confidence: FieldConfidence }
  | { kind: 'manual' }
  | { kind: 'low_confidence'; sources: DocumentSourceRef[]; tentativeValue?: string | number }
  | { kind: 'missing' };

export type ProfileProvenanceMap = Record<ProfileFieldKey, FieldProvenance>;

export interface DocumentAnalysisResult {
  fileId: string;
  fileName: string;
  status: FileProcessStatus;
  errorType?: GeminiErrorType;
  gateModel?: string;
  extractionModel?: string;
  gateAttempts?: number;
  extractionAttempts?: number;
  documentTypeLabel?: TrilingualText;
  message?: TrilingualText;
  fields?: ValidatedDocumentFields;
  confidences?: FieldConfidencesMap;
  flaggedFields?: FieldValidationFlag[];
}

export interface FieldConflictOption<T = string | number> {
  value: T;
  sources: DocumentSourceRef[];
}

export interface FieldConflict {
  field: ProfileFieldKey;
  options: FieldConflictOption[];
}

export interface MergedProfileResult {
  profile: StudentProfile;
  conflicts: FieldConflict[];
  flaggedFields: FieldValidationFlag[];
  provenance: ProfileProvenanceMap;
}

export interface SchemeRuleSet {
  max_income: number | null;
  allowed_categories: CategoryValue[] | null;
  allowed_course_levels: CourseLevelValue[];
  allowed_genders: GenderValue[] | null;
  min_percentage: number | null;
  requires_disability: boolean;
}

export interface SchemeDefinition {
  id: string;
  name: TrilingualText;
  ministry: TrilingualText;
  benefit: TrilingualText;
  benefit_amount_inr: number;
  description: TrilingualText;
  last_verified: string;
  application_deadline: string;
  source_url: string;
  rules: SchemeRuleSet;
  required_documents: {
    en: string[];
    hi: string[];
    kn: string[];
  };
}

export type EligibilityVerdict = 'eligible' | 'possibly_eligible' | 'not_eligible';

export type RuleStatus = 'pass' | 'fail' | 'unknown';

export interface RuleCheckDetail {
  field: ProfileFieldKey;
  status: RuleStatus;
  ruleLabel: TrilingualText;
  ruleValueText: TrilingualText;
  studentValueText: TrilingualText;
  provenance: FieldProvenance;
  summaryText: TrilingualText;
}

export interface SchemeEvaluation {
  scheme: SchemeDefinition;
  verdict: EligibilityVerdict;
  checks: RuleCheckDetail[];
}

export interface GroundingSource {
  title: string;
  uri: string;
}

export interface SuggestedOfficialUpdate {
  schemeId: string;
  checkedAt: string;
  modelUsed: string;
  applicationStatus: TrilingualText;
  deadlineText: TrilingualText;
  summary: TrilingualText;
  sourceUrl: string;
  groundingSources?: GroundingSource[];
}

export interface SchemeAiExplanation {
  schemeId: string;
  explanation: string;
  nextSteps: string[];
}

export interface BatchExplanationResponse {
  lang: Language;
  modelUsed: string;
  overallSummary: string;
  schemes: Record<string, SchemeAiExplanation>;
}

export type ChatMode = 'standard' | 'stuck';

export type ChatTaskType =
  | 'general'
  | 'fast'
  | 'complex'
  | 'deep_reasoning'
  | 'web_search';

export interface GroundedChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  officialLinks?: string[];
  groundingSources?: GroundingSource[];
  suggestedFollowUps?: string[];
  isOutOfScope?: boolean;
  modelUsed?: string;
  taskUsed?: ChatTaskType;
}

export interface AudioTranscriptionResponse {
  transcript: string;
  modelUsed: string;
}

export interface WhatIfRuleCause {
  field: ProfileFieldKey;
  ruleLabel: TrilingualText;
  beforeStatus: RuleStatus;
  afterStatus: RuleStatus;
  beforeValueText: TrilingualText;
  afterValueText: TrilingualText;
  requiredText: TrilingualText;
}

export interface WhatIfSchemeDiff {
  scheme: SchemeDefinition;
  beforeVerdict: EligibilityVerdict;
  afterVerdict: EligibilityVerdict;
  changed: boolean;
  causedByRules: WhatIfRuleCause[];
}

export interface WhatIfSimulationResult {
  baselineEvaluations: SchemeEvaluation[];
  simulatedEvaluations: SchemeEvaluation[];
  diffs: WhatIfSchemeDiff[];
  changedProfileFields: ProfileFieldKey[];
}

export interface VoiceFieldProposal {
  field: ProfileFieldKey;
  proposedValue: string | number;
  confidence: FieldConfidence;
}

export interface TranscriptParseResponse {
  proposals: VoiceFieldProposal[];
  modelUsed: string;
}

export type LinkReachability = 'checking' | 'ok' | 'unavailable';

export type SampleStudentId = 'student_a' | 'student_b' | 'student_c';
