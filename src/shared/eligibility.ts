import type {
  CategoryValue,
  CourseLevelValue,
  EligibilityVerdict,
  FieldProvenance,
  GenderValue,
  Language,
  ProfileFieldKey,
  ProfileProvenanceMap,
  RuleCheckDetail,
  SchemeDefinition,
  SchemeEvaluation,
  StudentProfile,
  TrilingualText,
  WhatIfRuleCause,
  WhatIfSchemeDiff,
  WhatIfSimulationResult,
} from './types.ts';
import { PROFILE_FIELD_KEYS } from './types.ts';
import { createInitialProvenance } from './validation.ts';

const CATEGORY_LABELS: Record<CategoryValue, TrilingualText> = {
  general: { en: 'General', hi: 'सामान्य (General)', kn: 'ಸಾಮಾನ್ಯ (General)' },
  obc: { en: 'OBC', hi: 'अन्य पिछड़ा वर्ग (OBC)', kn: 'ಇತರೆ ಹಿಂದುಳಿದ ವರ್ಗ (OBC)' },
  sc: { en: 'SC', hi: 'अनुसूचित जाति (SC)', kn: 'ಪರಿಶಿಷ್ಟ ಜಾತಿ (SC)' },
  st: { en: 'ST', hi: 'अनुसूचित जनजाति (ST)', kn: 'ಪರಿಶಿಷ್ಟ ಪಂಗಡ (ST)' },
  ews: { en: 'EWS', hi: 'आर्थिक रूप से कमजोर वर्ग (EWS)', kn: 'ಆರ್ಥಿಕವಾಗಿ ದುರ್ಬಲ ವರ್ಗ (EWS)' },
};

const COURSE_LABELS: Record<CourseLevelValue, TrilingualText> = {
  class_11_12: { en: 'Class 11–12', hi: 'कक्षा 11–12', kn: '11–12ನೇ ತರಗತಿ' },
  diploma: { en: 'Diploma', hi: 'डिप्लोमा', kn: 'ಡಿಪ್ಲೊಮಾ' },
  undergraduate: { en: 'Undergraduate', hi: 'स्नातक (UG)', kn: 'ಪದವಿ (UG)' },
  postgraduate: { en: 'Postgraduate', hi: 'स्नातकोत्तर (PG)', kn: 'ಸ್ನಾತಕೋತ್ತರ (PG)' },
  phd: { en: 'PhD / Doctoral', hi: 'पीएचडी (PhD)', kn: 'ಪಿಎಚ್‌ಡಿ (PhD)' },
};

const GENDER_LABELS: Record<GenderValue, TrilingualText> = {
  female: { en: 'Female', hi: 'महिला', kn: 'ಮಹಿಳೆ' },
  male: { en: 'Male', hi: 'पुरुष', kn: 'ಪುರುಷ' },
  other: { en: 'Other', hi: 'अन्य', kn: 'ಇತರೆ' },
};

const UNKNOWN_TEXT: TrilingualText = {
  en: 'Unknown (missing or unreadable)',
  hi: 'अज्ञात (अनुपलब्ध या अस्पष्ट)',
  kn: 'ಅಜ್ಞಾತ (ಲಭ್ಯವಿಲ್ಲ ಅಥವಾ ಅಸ್ಪಷ್ಟ)',
};

export function formatInr(amount: number): string {
  return `₹${amount.toLocaleString('en-IN')}`;
}

export function formatProvenanceLabel(prov: FieldProvenance): TrilingualText {
  if (prov.kind === 'manual') {
    return {
      en: 'Entered manually',
      hi: 'मैन्युअल रूप से दर्ज',
      kn: 'ಸ್ವಯಂ ನಮೂದಿಸಲಾಗಿದೆ',
    };
  }
  if (prov.kind === 'document' && prov.sources.length > 0) {
    return {
      en: prov.sources.map((s) => `${s.fileName} (${s.documentType.en})`).join(', '),
      hi: prov.sources.map((s) => `${s.fileName} (${s.documentType.hi})`).join(', '),
      kn: prov.sources.map((s) => `${s.fileName} (${s.documentType.kn})`).join(', '),
    };
  }
  if (prov.kind === 'low_confidence' && prov.sources.length > 0) {
    return {
      en: `Unreadable / low confidence in ${prov.sources.map((s) => `${s.fileName} (${s.documentType.en})`).join(', ')}`,
      hi: `${prov.sources.map((s) => `${s.fileName} (${s.documentType.hi})`).join(', ')} में अस्पष्ट / कम विश्वास`,
      kn: `${prov.sources.map((s) => `${s.fileName} (${s.documentType.kn})`).join(', ')} ನಲ್ಲಿ ಅಸ್ಪಷ್ಟ`,
    };
  }
  return {
    en: 'Not provided in documents',
    hi: 'दस्तावेज़ों में उपलब्ध नहीं',
    kn: 'ದಾಖಲೆಗಳಲ್ಲಿ ಲಭ್ಯವಿಲ್ಲ',
  };
}

/**
 * Pure deterministic scheme eligibility evaluation against schemes.json.
 * Never uses AI outputs or unverified portal suggestions to decide eligibility.
 * Any missing or low-confidence field produces status "unknown" and verdict "possibly_eligible" (when no rule fails).
 */
export function evaluateSchemeEligibility(
  profile: StudentProfile,
  scheme: SchemeDefinition,
  provenanceMap?: ProfileProvenanceMap
): SchemeEvaluation {
  const prov = provenanceMap ?? createInitialProvenance('missing');
  const checks: RuleCheckDetail[] = [];
  const { rules } = scheme;

  // 1. Income rule
  if (rules.max_income !== null) {
    const capFormatted = formatInr(rules.max_income);
    const ruleLabel: TrilingualText = {
      en: 'Annual Family Income',
      hi: 'वार्षिक पारिवारिक आय',
      kn: 'ವಾರ್ಷಿಕ ಕುಟುಂಬದ ಆದಾಯ',
    };
    const ruleValueText: TrilingualText = {
      en: `≤ ${capFormatted}`,
      hi: `≤ ${capFormatted}`,
      kn: `≤ ${capFormatted}`,
    };

    if (profile.income === 'unknown') {
      checks.push({
        field: 'income',
        status: 'unknown',
        ruleLabel,
        ruleValueText,
        studentValueText: UNKNOWN_TEXT,
        provenance: prov.income,
        summaryText: {
          en: `Annual family income is unknown (limit: up to ${capFormatted})`,
          hi: `वार्षिक पारिवारिक आय अज्ञात है (सीमा: ${capFormatted} तक)`,
          kn: `ವಾರ್ಷಿಕ ಕುಟುಂಬದ ಆದಾಯ ತಿಳಿದಿಲ್ಲ (ಮಿತಿ: ${capFormatted} ವರೆಗೆ)`,
        },
      });
    } else if (profile.income <= rules.max_income) {
      const valStr = formatInr(profile.income);
      checks.push({
        field: 'income',
        status: 'pass',
        ruleLabel,
        ruleValueText,
        studentValueText: { en: valStr, hi: valStr, kn: valStr },
        provenance: prov.income,
        summaryText: {
          en: `Annual income ${valStr} is within the ${capFormatted} limit`,
          hi: `वार्षिक आय ${valStr} निर्धारित सीमा ${capFormatted} के भीतर है`,
          kn: `ವಾರ್ಷಿಕ ಆದಾಯ ${valStr} ನಿಗದಿತ ಮಿತಿ ${capFormatted} ಒಳಗಿದೆ`,
        },
      });
    } else {
      const valStr = formatInr(profile.income);
      checks.push({
        field: 'income',
        status: 'fail',
        ruleLabel,
        ruleValueText,
        studentValueText: { en: valStr, hi: valStr, kn: valStr },
        provenance: prov.income,
        summaryText: {
          en: `Annual income ${valStr} exceeds the ${capFormatted} limit`,
          hi: `वार्षिक आय ${valStr} निर्धारित सीमा ${capFormatted} से अधिक है`,
          kn: `ವಾರ್ಷಿಕ ಆದಾಯ ${valStr} ನಿಗದಿತ ಮಿತಿ ${capFormatted} ಮೀರಿದೆ`,
        },
      });
    }
  }

  // 2. Category rule
  if (rules.allowed_categories !== null) {
    const allowedEn = rules.allowed_categories.map((c) => CATEGORY_LABELS[c].en).join(', ');
    const allowedHi = rules.allowed_categories.map((c) => CATEGORY_LABELS[c].hi).join(', ');
    const allowedKn = rules.allowed_categories.map((c) => CATEGORY_LABELS[c].kn).join(', ');

    const ruleLabel: TrilingualText = {
      en: 'Reservation Category',
      hi: 'आरक्षण श्रेणी',
      kn: 'ಮೀಸಲಾತಿ ವರ್ಗ',
    };
    const ruleValueText: TrilingualText = { en: allowedEn, hi: allowedHi, kn: allowedKn };

    if (profile.category === 'unknown') {
      checks.push({
        field: 'category',
        status: 'unknown',
        ruleLabel,
        ruleValueText,
        studentValueText: UNKNOWN_TEXT,
        provenance: prov.category,
        summaryText: {
          en: `Category is unknown (eligible: ${allowedEn})`,
          hi: `श्रेणी अज्ञात है (पात्र: ${allowedHi})`,
          kn: `ಮೀಸಲಾತಿ ವರ್ಗ ತಿಳಿದಿಲ್ಲ (ಅರ್ಹ ವರ್ಗ: ${allowedKn})`,
        },
      });
    } else if (rules.allowed_categories.includes(profile.category)) {
      const studentLbl = CATEGORY_LABELS[profile.category];
      checks.push({
        field: 'category',
        status: 'pass',
        ruleLabel,
        ruleValueText,
        studentValueText: studentLbl,
        provenance: prov.category,
        summaryText: {
          en: `Category ${studentLbl.en} matches required criteria`,
          hi: `श्रेणी ${studentLbl.hi} आवश्यक मानदंड से मेल खाती है`,
          kn: `ಮೀಸಲಾತಿ ವರ್ಗ ${studentLbl.kn} ಮಾನದಂಡಕ್ಕೆ ಹೊಂದಿಕೆಯಾಗುತ್ತದೆ`,
        },
      });
    } else {
      const studentLbl = CATEGORY_LABELS[profile.category];
      checks.push({
        field: 'category',
        status: 'fail',
        ruleLabel,
        ruleValueText,
        studentValueText: studentLbl,
        provenance: prov.category,
        summaryText: {
          en: `Requires ${allowedEn} (student: ${studentLbl.en})`,
          hi: `आवश्यक श्रेणी ${allowedHi} (आपकी प्रोफ़ाइल: ${studentLbl.hi})`,
          kn: `${allowedKn} ಅಗತ್ಯವಿದೆ (ನಿಮ್ಮ ವಿವರ: ${studentLbl.kn})`,
        },
      });
    }
  }

  // 3. Course level rule
  if (rules.allowed_course_levels.length > 0) {
    const allowedEn = rules.allowed_course_levels.map((c) => COURSE_LABELS[c].en).join(', ');
    const allowedHi = rules.allowed_course_levels.map((c) => COURSE_LABELS[c].hi).join(', ');
    const allowedKn = rules.allowed_course_levels.map((c) => COURSE_LABELS[c].kn).join(', ');

    const ruleLabel: TrilingualText = {
      en: 'Course Level',
      hi: 'पाठ्यक्रम स्तर',
      kn: 'ಕೋರ್ಸ್ ಹಂತ',
    };
    const ruleValueText: TrilingualText = { en: allowedEn, hi: allowedHi, kn: allowedKn };

    if (profile.course_level === 'unknown') {
      checks.push({
        field: 'course_level',
        status: 'unknown',
        ruleLabel,
        ruleValueText,
        studentValueText: UNKNOWN_TEXT,
        provenance: prov.course_level,
        summaryText: {
          en: `Course level is unknown (eligible: ${allowedEn})`,
          hi: `पाठ्यक्रम स्तर अज्ञात है (पात्र: ${allowedHi})`,
          kn: `ಕೋರ್ಸ್ ಹಂತ ತಿಳಿದಿಲ್ಲ (ಅರ್ಹ: ${allowedKn})`,
        },
      });
    } else if (rules.allowed_course_levels.includes(profile.course_level)) {
      const studentLbl = COURSE_LABELS[profile.course_level];
      checks.push({
        field: 'course_level',
        status: 'pass',
        ruleLabel,
        ruleValueText,
        studentValueText: studentLbl,
        provenance: prov.course_level,
        summaryText: {
          en: `Course level ${studentLbl.en} is eligible`,
          hi: `पाठ्यक्रम स्तर ${studentLbl.hi} पात्र है`,
          kn: `ಕೋರ್ಸ್ ಹಂತ ${studentLbl.kn} ಅರ್ಹವಾಗಿದೆ`,
        },
      });
    } else {
      const studentLbl = COURSE_LABELS[profile.course_level];
      checks.push({
        field: 'course_level',
        status: 'fail',
        ruleLabel,
        ruleValueText,
        studentValueText: studentLbl,
        provenance: prov.course_level,
        summaryText: {
          en: `Open only to ${allowedEn} (student: ${studentLbl.en})`,
          hi: `केवल ${allowedHi} के लिए उपलब्ध (आपकी प्रोफ़ाइल: ${studentLbl.hi})`,
          kn: `${allowedKn} ವಿದ್ಯಾರ್ಥಿಗಳಿಗೆ ಮಾತ್ರ ಲಭ್ಯ (ನಿಮ್ಮ ವಿವರ: ${studentLbl.kn})`,
        },
      });
    }
  }

  // 4. Gender rule
  if (rules.allowed_genders !== null) {
    const allowedEn = rules.allowed_genders.map((g) => GENDER_LABELS[g].en).join(', ');
    const allowedHi = rules.allowed_genders.map((g) => GENDER_LABELS[g].hi).join(', ');
    const allowedKn = rules.allowed_genders.map((g) => GENDER_LABELS[g].kn).join(', ');

    const ruleLabel: TrilingualText = {
      en: 'Gender',
      hi: 'लिंग',
      kn: 'ಲಿಂಗ',
    };
    const ruleValueText: TrilingualText = { en: allowedEn, hi: allowedHi, kn: allowedKn };

    if (profile.gender === 'unknown') {
      checks.push({
        field: 'gender',
        status: 'unknown',
        ruleLabel,
        ruleValueText,
        studentValueText: UNKNOWN_TEXT,
        provenance: prov.gender,
        summaryText: {
          en: `Gender is unknown (eligible: ${allowedEn})`,
          hi: `लिंग अज्ञात है (पात्र: ${allowedHi})`,
          kn: `ಲಿಂಗ ವಿವರ ತಿಳಿದಿಲ್ಲ (ಅರ್ಹ: ${allowedKn})`,
        },
      });
    } else if (rules.allowed_genders.includes(profile.gender)) {
      const studentLbl = GENDER_LABELS[profile.gender];
      checks.push({
        field: 'gender',
        status: 'pass',
        ruleLabel,
        ruleValueText,
        studentValueText: studentLbl,
        provenance: prov.gender,
        summaryText: {
          en: `Gender criterion met (${studentLbl.en})`,
          hi: `लिंग मानदंड पूरा हुआ (${studentLbl.hi})`,
          kn: `ಲಿಂಗ ಮಾನದಂಡ ಪೂರೈಸಲಾಗಿದೆ (${studentLbl.kn})`,
        },
      });
    } else {
      const studentLbl = GENDER_LABELS[profile.gender];
      checks.push({
        field: 'gender',
        status: 'fail',
        ruleLabel,
        ruleValueText,
        studentValueText: studentLbl,
        provenance: prov.gender,
        summaryText: {
          en: `Exclusively for ${allowedEn} students`,
          hi: `केवल ${allowedHi} विद्यार्थियों के लिए`,
          kn: `${allowedKn} ವಿದ್ಯಾರ್ಥಿಗಳಿಗೆ ಮಾತ್ರ ಮೀಸಲಾಗಿದೆ`,
        },
      });
    }
  }

  // 5. Minimum percentage rule
  if (rules.min_percentage !== null) {
    const ruleLabel: TrilingualText = {
      en: 'Qualifying Exam Percentage',
      hi: 'अर्हक परीक्षा प्रतिशत',
      kn: 'ಅರ್ಹತಾ ಪರೀಕ್ಷೆಯ ಶೇಕಡಾವಾರು ಅಂಕ',
    };
    const ruleValueText: TrilingualText = {
      en: `≥ ${rules.min_percentage}%`,
      hi: `≥ ${rules.min_percentage}%`,
      kn: `≥ ${rules.min_percentage}%`,
    };

    if (profile.percentage === 'unknown') {
      checks.push({
        field: 'percentage',
        status: 'unknown',
        ruleLabel,
        ruleValueText,
        studentValueText: UNKNOWN_TEXT,
        provenance: prov.percentage,
        summaryText: {
          en: `Exam percentage is unknown (minimum ${rules.min_percentage}%)`,
          hi: `परीक्षा प्रतिशत अज्ञात है (न्यूनतम ${rules.min_percentage}%)`,
          kn: `ಪರೀಕ್ಷೆಯ ಶೇಕಡಾವಾರು ಅಂಕ ತಿಳಿದಿಲ್ಲ (ಕನಿಷ್ಠ ${rules.min_percentage}%)`,
        },
      });
    } else if (profile.percentage >= rules.min_percentage) {
      const valStr = `${profile.percentage}%`;
      checks.push({
        field: 'percentage',
        status: 'pass',
        ruleLabel,
        ruleValueText,
        studentValueText: { en: valStr, hi: valStr, kn: valStr },
        provenance: prov.percentage,
        summaryText: {
          en: `Exam score ${valStr} meets the ${rules.min_percentage}% minimum`,
          hi: `परीक्षा अंक ${valStr} न्यूनतम ${rules.min_percentage}% मानदंड को पूरा करते हैं`,
          kn: `ಪರೀಕ್ಷಾ ಅಂಕ ${valStr} ಕನಿಷ್ಠ ${rules.min_percentage}% ಮಾನದಂಡವನ್ನು ಪೂರೈಸುತ್ತದೆ`,
        },
      });
    } else {
      const valStr = `${profile.percentage}%`;
      checks.push({
        field: 'percentage',
        status: 'fail',
        ruleLabel,
        ruleValueText,
        studentValueText: { en: valStr, hi: valStr, kn: valStr },
        provenance: prov.percentage,
        summaryText: {
          en: `Exam score ${valStr} is below the ${rules.min_percentage}% minimum`,
          hi: `परीक्षा अंक ${valStr} न्यूनतम ${rules.min_percentage}% से कम हैं`,
          kn: `ಪರೀಕ್ಷಾ ಅಂಕ ${valStr} ಕನಿಷ್ಠ ${rules.min_percentage}% ಗಿಂತ ಕಡಿಮೆಯಿದೆ`,
        },
      });
    }
  }

  // 6. Disability requirement rule
  if (rules.requires_disability) {
    const ruleLabel: TrilingualText = {
      en: 'Benchmark Disability (PwD ≥ 40%)',
      hi: 'दिव्यांगता स्थिति (PwD ≥ 40%)',
      kn: 'ಅಂಗವೈಕಲ್ಯ ಪ್ರಮಾಣ (PwD ≥ 40%)',
    };
    const ruleValueText: TrilingualText = {
      en: 'Yes (≥ 40% PwD)',
      hi: 'हाँ (≥ 40% दिव्यांगता)',
      kn: 'ಹೌದು (≥ 40% ಅಂಗವೈಕಲ್ಯ)',
    };

    if (profile.disability === 'unknown') {
      checks.push({
        field: 'disability',
        status: 'unknown',
        ruleLabel,
        ruleValueText,
        studentValueText: UNKNOWN_TEXT,
        provenance: prov.disability,
        summaryText: {
          en: 'Disability status is unknown (requires ≥ 40% PwD certificate)',
          hi: 'दिव्यांगता स्थिति अज्ञात है (≥ 40% दिव्यांगता आवश्यक)',
          kn: 'ಅಂಗವೈಕಲ್ಯ ಸ್ಥಿತಿ ತಿಳಿದಿಲ್ಲ (≥ 40% ಪ್ರಮಾಣಪತ್ರ ಅಗತ್ಯ)',
        },
      });
    } else if (profile.disability === 'yes') {
      checks.push({
        field: 'disability',
        status: 'pass',
        ruleLabel,
        ruleValueText,
        studentValueText: {
          en: 'Yes (≥ 40% PwD)',
          hi: 'हाँ (≥ 40%)',
          kn: 'ಹೌದು (≥ 40%)',
        },
        provenance: prov.disability,
        summaryText: {
          en: 'Meets specially-abled (PwD) eligibility requirement',
          hi: 'दिव्यांगजन (PwD) पात्रता मानदंड पूरा करता है',
          kn: 'ವಿಕಲಚೇತನ (PwD) ಅರ್ಹತಾ ಮಾನದಂಡವನ್ನು ಪೂರೈಸುತ್ತದೆ',
        },
      });
    } else {
      checks.push({
        field: 'disability',
        status: 'fail',
        ruleLabel,
        ruleValueText,
        studentValueText: { en: 'No', hi: 'नहीं', kn: 'ಇಲ್ಲ' },
        provenance: prov.disability,
        summaryText: {
          en: 'Reserved specifically for students with benchmark disability (PwD)',
          hi: 'विशेष रूप से दिव्यांग (PwD) छात्रों के लिए आरक्षित',
          kn: 'ನಿರ್ದಿಷ್ಟವಾಗಿ ವಿಕಲಚೇತನ (PwD) ವಿದ್ಯಾರ್ಥಿಗಳಿಗೆ ಮೀಸಲಾಗಿದೆ',
        },
      });
    }
  }

  const hasFail = checks.some((c) => c.status === 'fail');
  const hasUnknown = checks.some((c) => c.status === 'unknown');

  let verdict: EligibilityVerdict = 'eligible';
  if (hasFail) {
    verdict = 'not_eligible';
  } else if (hasUnknown) {
    verdict = 'possibly_eligible';
  }

  return {
    scheme,
    verdict,
    checks,
  };
}

export function evaluateAllSchemes(
  profile: StudentProfile,
  schemes: SchemeDefinition[],
  provenanceMap?: ProfileProvenanceMap
): SchemeEvaluation[] {
  const order: Record<EligibilityVerdict, number> = {
    eligible: 0,
    possibly_eligible: 1,
    not_eligible: 2,
  };

  return schemes
    .map((scheme) => evaluateSchemeEligibility(profile, scheme, provenanceMap))
    .sort((a, b) => {
      if (order[a.verdict] !== order[b.verdict]) {
        return order[a.verdict] - order[b.verdict];
      }
      return b.scheme.benefit_amount_inr - a.scheme.benefit_amount_inr;
    });
}

/**
 * Pure deterministic What-If simulation comparator.
 * Recomputes eligibility locally with zero Gemini calls, compares baseline vs simulated verdicts,
 * and identifies exact rule changes that caused each status transition.
 */
export function compareEligibilitySimulations(
  baselineProfile: StudentProfile,
  simulatedProfile: StudentProfile,
  schemes: SchemeDefinition[],
  baselineProvenance?: ProfileProvenanceMap
): WhatIfSimulationResult {
  const baselineEvaluations = evaluateAllSchemes(
    baselineProfile,
    schemes,
    baselineProvenance
  );

  const simulatedProvenance: ProfileProvenanceMap = {
    ...(baselineProvenance ?? createInitialProvenance('missing')),
  };
  const changedProfileFields: ProfileFieldKey[] = [];

  for (const key of PROFILE_FIELD_KEYS) {
    if (baselineProfile[key] !== simulatedProfile[key]) {
      changedProfileFields.push(key);
      simulatedProvenance[key] =
        simulatedProfile[key] === 'unknown' ? { kind: 'missing' } : { kind: 'manual' };
    }
  }

  const simulatedEvaluations = evaluateAllSchemes(
    simulatedProfile,
    schemes,
    simulatedProvenance
  );

  const baselineById = new Map(baselineEvaluations.map((e) => [e.scheme.id, e]));
  const simulatedById = new Map(simulatedEvaluations.map((e) => [e.scheme.id, e]));

  const diffs: WhatIfSchemeDiff[] = schemes.map((scheme) => {
    const before = baselineById.get(scheme.id)!;
    const after = simulatedById.get(scheme.id)!;

    const causedByRules: WhatIfRuleCause[] = [];
    for (const afterChk of after.checks) {
      const beforeChk = before.checks.find((c) => c.field === afterChk.field);
      if (beforeChk && beforeChk.status !== afterChk.status) {
        causedByRules.push({
          field: afterChk.field,
          ruleLabel: afterChk.ruleLabel,
          beforeStatus: beforeChk.status,
          afterStatus: afterChk.status,
          beforeValueText: beforeChk.studentValueText,
          afterValueText: afterChk.studentValueText,
          requiredText: afterChk.ruleValueText,
        });
      }
    }

    return {
      scheme,
      beforeVerdict: before.verdict,
      afterVerdict: after.verdict,
      changed: before.verdict !== after.verdict,
      causedByRules,
    };
  });

  // Sort changed schemes first (positive changes first)
  const rankVerdict: Record<EligibilityVerdict, number> = {
    eligible: 2,
    possibly_eligible: 1,
    not_eligible: 0,
  };
  diffs.sort((a, b) => {
    if (a.changed !== b.changed) return a.changed ? -1 : 1;
    const gainA = rankVerdict[a.afterVerdict] - rankVerdict[a.beforeVerdict];
    const gainB = rankVerdict[b.afterVerdict] - rankVerdict[b.beforeVerdict];
    if (gainA !== gainB) return gainB - gainA;
    return b.scheme.benefit_amount_inr - a.scheme.benefit_amount_inr;
  });

  return {
    baselineEvaluations,
    simulatedEvaluations,
    diffs,
    changedProfileFields,
  };
}

const VERDICT_PLAIN_LABEL: Record<EligibilityVerdict, TrilingualText> = {
  eligible: { en: 'Eligible', hi: 'पात्र', kn: 'ಅರ್ಹರು' },
  possibly_eligible: { en: 'Possibly eligible', hi: 'संभवतः पात्र', kn: 'ಬಹುಶಃ ಅರ್ಹರು' },
  not_eligible: { en: 'Not Eligible', hi: 'अपात्र', kn: 'ಅರ್ಹರಲ್ಲ' },
};

/**
 * Generates a WhatsApp-friendly plain-text summary containing ONLY scheme names,
 * eligibility statuses, deadlines, and official portal links — zero personal values.
 */
export function buildPlainTextSummary(
  evaluations: SchemeEvaluation[],
  lang: Language
): string {
  const header =
    lang === 'hi'
      ? '*स्कीम साथी — छात्रवृत्ति सारांश*'
      : lang === 'kn'
        ? '*ಸ್ಕೀಮ್ ಸಾಥಿ — ವಿದ್ಯಾರ್ಥಿವೇತನ ಸಾರಾಂಶ*'
        : '*Scheme Saathi — Scholarship Summary*';

  const deadlineLbl =
    lang === 'hi' ? 'अंतिम तिथि' : lang === 'kn' ? 'ಕೊನೆಯ ದಿನಾಂಕ' : 'Deadline';
  const statusLbl = lang === 'hi' ? 'स्थिति' : lang === 'kn' ? 'ಸ್ಥಿತಿ' : 'Status';
  const portalLbl = lang === 'hi' ? 'पोर्टल' : lang === 'kn' ? 'ಪೋರ್ಟಲ್' : 'Official link';
  const footer =
    lang === 'hi'
      ? '_नोट: केवल मार्गदर्शन हेतु। आवेदन से पहले आधिकारिक पोर्टल पर जांचें।_'
      : lang === 'kn'
        ? '_ಸೂಚನೆ: ಮಾರ್ಗದರ್ಶನಕ್ಕಾಗಿ ಮಾತ್ರ. ಅರ್ಜಿ ಸಲ್ಲಿಸುವ ಮೊದಲು ಅಧಿಕೃತ ಪೋರ್ಟಲ್ ಪರಿಶೀಲಿಸಿ._'
        : '_Note: Guidance only, not an official authority. Verify on the official portal before applying._';

  const sorted = [...evaluations].sort((a, b) =>
    a.scheme.application_deadline.localeCompare(b.scheme.application_deadline)
  );

  const lines: string[] = [header, ''];

  for (const ev of sorted) {
    lines.push(`*${ev.scheme.name[lang]}*`);
    lines.push(`${statusLbl}: ${VERDICT_PLAIN_LABEL[ev.verdict][lang]}`);
    lines.push(`${deadlineLbl}: ${ev.scheme.application_deadline}`);
    lines.push(`${portalLbl}: ${ev.scheme.source_url}`);
    lines.push('');
  }

  lines.push(footer);
  return lines.join('\n');
}
