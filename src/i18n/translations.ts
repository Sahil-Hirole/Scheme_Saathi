import type {
  CategoryValue,
  CourseLevelValue,
  DisabilityValue,
  FieldConfidence,
  FileProcessStatus,
  GenderValue,
  Language,
  ProfileFieldKey,
  RuleStatus,
  SampleStudentId,
  TrilingualText,
} from '../shared/types.ts';

export function formatVerifiedDate(isoDate: string, lang: Language): string {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) {
    return isoDate;
  }
  const date = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  const locale = lang === 'hi' ? 'hi-IN' : lang === 'kn' ? 'kn-IN' : 'en-IN';
  return new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}

export const FIELD_LABELS: Record<ProfileFieldKey, TrilingualText> = {
  income: {
    en: 'Annual Family Income (INR)',
    hi: 'वार्षिक पारिवारिक आय (₹)',
    kn: 'ವಾರ್ಷಿಕ ಕುಟುಂಬದ ಆದಾಯ (₹)',
  },
  category: {
    en: 'Reservation Category',
    hi: 'आरक्षण श्रेणी (Category)',
    kn: 'ಮೀಸಲಾತಿ ವರ್ಗ (Category)',
  },
  course_level: {
    en: 'Current Course Level',
    hi: 'वर्तमान पाठ्यक्रम स्तर',
    kn: 'ಪ್ರಸ್ತುತ ಕೋರ್ಸ್ ಹಂತ',
  },
  gender: {
    en: 'Gender',
    hi: 'लिंग',
    kn: 'ಲಿಂಗ',
  },
  percentage: {
    en: 'Qualifying Exam Percentage (%)',
    hi: 'अर्हक परीक्षा प्रतिशत (%)',
    kn: 'ಅರ್ಹತಾ ಪರೀಕ್ಷೆಯ ಶೇಕಡಾವಾರು ಅಂಕ (%)',
  },
  disability: {
    en: 'Benchmark Disability (PwD ≥ 40%)',
    hi: 'दिव्यांगजन स्थिति (PwD ≥ 40%)',
    kn: 'ವಿಕಲಚೇತನ ಸ್ಥಿತಿ (PwD ≥ 40%)',
  },
};

export const CATEGORY_OPTIONS: { value: CategoryValue; en: string; hi: string; kn: string }[] = [
  {
    value: 'general',
    en: 'General / Unreserved',
    hi: 'सामान्य (General)',
    kn: 'ಸಾಮಾನ್ಯ (General)',
  },
  {
    value: 'obc',
    en: 'OBC (Other Backward Class)',
    hi: 'अन्य पिछड़ा वर्ग (OBC)',
    kn: 'ಇತರೆ ಹಿಂದುಳಿದ ವರ್ಗ (OBC)',
  },
  {
    value: 'sc',
    en: 'SC (Scheduled Caste)',
    hi: 'अनुसूचित जाति (SC)',
    kn: 'ಪರಿಶಿಷ್ಟ ಜಾತಿ (SC)',
  },
  {
    value: 'st',
    en: 'ST (Scheduled Tribe)',
    hi: 'अनुसूचित जनजाति (ST)',
    kn: 'ಪರಿಶಿಷ್ಟ ಪಂಗಡ (ST)',
  },
  {
    value: 'ews',
    en: 'EWS (Economically Weaker Section)',
    hi: 'आर्थिक रूप से कमजोर वर्ग (EWS)',
    kn: 'ಆರ್ಥಿಕವಾಗಿ ದುರ್ಬಲ ವರ್ಗ (EWS)',
  },
];

export const COURSE_LEVEL_OPTIONS: {
  value: CourseLevelValue;
  en: string;
  hi: string;
  kn: string;
}[] = [
  {
    value: 'class_11_12',
    en: 'Class 11 / Class 12 (Higher Secondary)',
    hi: 'कक्षा 11 / 12 (उच्चतर माध्यमिक)',
    kn: '11 / 12ನೇ ತರಗತಿ (ಪಿಯುಸಿ / ಪ್ರೌಢಶಾಲೆ)',
  },
  {
    value: 'diploma',
    en: 'Polytechnic / Technical Diploma',
    hi: 'पॉलिटेक्निक / तकनीकी डिप्लोमा',
    kn: 'ಪಾಲಿಟೆಕ್ನಿಕ್ / ತಾಂತ್ರಿಕ ಡಿಪ್ಲೊಮಾ',
  },
  {
    value: 'undergraduate',
    en: 'Undergraduate Degree (B.A. / B.Sc. / B.Tech / B.Com)',
    hi: 'स्नातक डिग्री (UG - B.A. / B.Sc. / B.Tech / B.Com)',
    kn: 'ಪದವಿ (UG - B.A. / B.Sc. / B.Tech / B.Com)',
  },
  {
    value: 'postgraduate',
    en: 'Postgraduate Degree (M.A. / M.Sc. / M.Tech / MBA)',
    hi: 'स्नातकोत्तर डिग्री (PG - M.A. / M.Sc. / M.Tech / MBA)',
    kn: 'ಸ್ನಾತಕೋತ್ತರ ಪದವಿ (PG - M.A. / M.Sc. / M.Tech / MBA)',
  },
  {
    value: 'phd',
    en: 'Doctoral / PhD',
    hi: 'पीएचडी / डॉक्टरेट (PhD)',
    kn: 'ಪಿಎಚ್‌ಡಿ / ಡಾಕ್ಟರೇಟ್ (PhD)',
  },
];

export const GENDER_OPTIONS: { value: GenderValue; en: string; hi: string; kn: string }[] = [
  { value: 'female', en: 'Female', hi: 'महिला', kn: 'ಮಹಿಳೆ' },
  { value: 'male', en: 'Male', hi: 'पुरुष', kn: 'ಪುರುಷ' },
  { value: 'other', en: 'Other / Transgender', hi: 'अन्य / ट्रांसजेंडर', kn: 'ಇತರೆ / ತೃತೀಯಲಿಂಗಿ' },
];

export const DISABILITY_OPTIONS: {
  value: DisabilityValue;
  en: string;
  hi: string;
  kn: string;
}[] = [
  { value: 'no', en: 'No', hi: 'नहीं', kn: 'ಇಲ್ಲ' },
  {
    value: 'yes',
    en: 'Yes (≥ 40% Disability)',
    hi: 'हाँ (≥ 40% दिव्यांगता)',
    kn: 'ಹೌದು (≥ 40% ಅಂಗವೈಕಲ್ಯ)',
  },
];

export const FILE_STATUS_TEXT: Record<FileProcessStatus, TrilingualText> = {
  queued: { en: 'Waiting', hi: 'प्रतीक्षा में', kn: 'ನಿರೀಕ್ಷಿಸಲಾಗುತ್ತಿದೆ' },
  reading: { en: 'Reading', hi: 'पढ़ा जा रहा है', kn: 'ಓದಲಾಗುತ್ತಿದೆ' },
  done: { en: 'Done', hi: 'पूर्ण', kn: 'ಪೂರ್ಣಗೊಂಡಿದೆ' },
  could_not_read: { en: 'Could not read', hi: 'पढ़ा नहीं जा सका', kn: 'ಓದಲಾಗಲಿಲ್ಲ' },
  wrong_type: { en: 'Wrong type', hi: 'गलत प्रकार', kn: 'ತಪ್ಪಾದ ಪ್ರಕಾರ' },
  error: { en: 'Check failed', hi: 'जांच विफल', kn: 'ಪರಿಶೀಲನೆ ವಿಫಲವಾಗಿದೆ' },
};

export const CONFIDENCE_LABELS: Record<FieldConfidence, TrilingualText> = {
  high: { en: 'High confidence', hi: 'उच्च स्पष्टता', kn: 'ಹೆಚ್ಚಿನ ಸ್ಪಷ್ಟತೆ' },
  medium: { en: 'Medium confidence', hi: 'मध्यम स्पष्टता', kn: 'ಮಧ್ಯಮ ಸ್ಪಷ್ಟತೆ' },
  low: { en: 'Low confidence / unreadable', hi: 'कम स्पष्टता / अस्पष्ट', kn: 'ಕಡಿಮೆ ಸ್ಪಷ್ಟತೆ / ಅಸ್ಪಷ್ಟ' },
  none: { en: 'Not in document', hi: 'दस्तावेज़ में नहीं', kn: 'ದಾಖಲೆಯಲ್ಲಿ ಇಲ್ಲ' },
};

export const RULE_STATUS_LABELS: Record<RuleStatus, TrilingualText> = {
  pass: { en: 'Pass', hi: 'उत्तीर्ण (Pass)', kn: 'ಉತ್ತೀರ್ಣ (Pass)' },
  fail: { en: 'Fail', hi: 'अनुत्तीर्ण (Fail)', kn: 'ಅನುತ್ತೀರ್ಣ (Fail)' },
  unknown: { en: 'Unknown', hi: 'अज्ञात (Unknown)', kn: 'ಅಜ್ಞಾತ (Unknown)' },
};

export const SAMPLE_STUDENTS_META: {
  id: SampleStudentId;
  title: TrilingualText;
  subtitle: TrilingualText;
}[] = [
  {
    id: 'student_a',
    title: {
      en: 'Student A — Clearly Eligible',
      hi: 'विद्यार्थी A — कई योजनाओं के लिए स्पष्ट पात्र',
      kn: 'ವಿದ್ಯಾರ್ಥಿ A — ಹಲವು ಯೋಜನೆಗಳಿಗೆ ಸ್ಪಷ್ಟವಾಗಿ ಅರ್ಹರು',
    },
    subtitle: {
      en: 'B.Tech 1st Year · Female · OBC · ₹1,60,000 income · 86.5% marks (2 synthetic certificates)',
      hi: 'B.Tech प्रथम वर्ष · महिला · OBC · ₹1,60,000 आय · 86.5% अंक (2 कृत्रिम प्रमाण पत्र)',
      kn: 'B.Tech ಪ್ರಥಮ ವರ್ಷ · ಮಹಿಳೆ · OBC · ₹1,60,000 ಆದಾಯ · 86.5% ಅಂಕ (2 ಮಾದರಿ ಪ್ರಮಾಣಪತ್ರಗಳು)',
    },
  },
  {
    id: 'student_b',
    title: {
      en: 'Student B — Borderline ("Possibly eligible")',
      hi: 'विद्यार्थी B — आंशिक जानकारी ("संभवतः पात्र")',
      kn: 'ವಿದ್ಯಾರ್ಥಿ B — ಅಪೂರ್ಣ ಮಾಹಿತಿ ("ಬಹುಶಃ ಅರ್ಹರು")',
    },
    subtitle: {
      en: 'B.Sc. UG · Male · OBC · ₹2,10,000 income · Smudged/unreadable percentage & missing PwD field',
      hi: 'B.Sc. स्नातक · पुरुष · OBC · ₹2,10,000 आय · अस्पष्ट प्रतिशत और अनुपलब्ध दिव्यांगता विवरण',
      kn: 'B.Sc. ಪದವಿ · ಪುರುಷ · OBC · ₹2,10,000 ಆದಾಯ · ಅಸ್ಪಷ್ಟ ಶೇಕಡಾವಾರು ಅಂಕ ಮತ್ತು PwD ಮಾಹಿತಿ ಇಲ್ಲ',
    },
  },
  {
    id: 'student_c',
    title: {
      en: 'Student C — Not Eligible for Most Schemes',
      hi: 'विद्यार्थी C — अधिकांश योजनाओं के लिए अपात्र',
      kn: 'ವಿದ್ಯಾರ್ಥಿ C — ಹೆಚ್ಚಿನ ಯೋಜನೆಗಳಿಗೆ ಅರ್ಹರಲ್ಲ',
    },
    subtitle: {
      en: 'B.Com UG · Male · General · ₹14,50,000 income · 54.0% marks · PwD: No',
      hi: 'B.Com स्नातक · पुरुष · सामान्य · ₹14,50,000 आय · 54.0% अंक · दिव्यांगता: नहीं',
      kn: 'B.Com ಪದವಿ · ಪುರುಷ · ಸಾಮಾನ್ಯ · ₹14,50,000 ಆದಾಯ · 54.0% ಅಂಕ · PwD: ಇಲ್ಲ',
    },
  },
];

export function formatFieldValue(
  field: ProfileFieldKey,
  value: string | number,
  lang: Language
): string {
  if (value === 'unknown') {
    return lang === 'hi'
      ? 'अज्ञात / पुष्टि करें'
      : lang === 'kn'
        ? 'ಅಜ್ಞಾತ / ದೃಢೀಕರಿಸಿ'
        : 'Unknown / Needs review';
  }
  if (field === 'income' && typeof value === 'number') {
    return `₹${value.toLocaleString('en-IN')}`;
  }
  if (field === 'percentage' && typeof value === 'number') {
    return `${value}%`;
  }
  if (field === 'category') {
    const found = CATEGORY_OPTIONS.find((o) => o.value === value);
    return found ? found[lang] : String(value);
  }
  if (field === 'course_level') {
    const found = COURSE_LEVEL_OPTIONS.find((o) => o.value === value);
    return found ? found[lang] : String(value);
  }
  if (field === 'gender') {
    const found = GENDER_OPTIONS.find((o) => o.value === value);
    return found ? found[lang] : String(value);
  }
  if (field === 'disability') {
    const found = DISABILITY_OPTIONS.find((o) => o.value === value);
    return found ? found[lang] : String(value);
  }
  return String(value);
}

export const UI_COPY = {
  brandName: {
    en: 'Scheme Saathi',
    hi: 'स्कीम साथी',
    kn: 'ಸ್ಕೀಮ್ ಸಾಥಿ',
  },
  steps: {
    upload: { en: '1. Upload', hi: '1. अपलोड', kn: '1. ಅಪ್‌ಲೋಡ್' },
    review: { en: '2. Review', hi: '2. समीक्षा', kn: '2. ಪರಿಶೀಲನೆ' },
    results: { en: '3. Results', hi: '3. परिणाम', kn: '3. ಫಲಿತಾಂಶಗಳು' },
  },
  upload: {
    heading: {
      en: 'Check your scholarship eligibility securely',
      hi: 'अपनी छात्रवृत्ति पात्रता सुरक्षित रूप से जांचें',
      kn: 'ನಿಮ್ಮ ವಿದ್ಯಾರ್ಥಿವೇತನ ಅರ್ಹತೆಯನ್ನು ಸುರಕ್ಷಿತವಾಗಿ ಪರಿಶೀಲಿಸಿ',
    },
    subheading: {
      en: 'Upload your income certificate, caste/EWS certificate, marksheet, or college admission slip. Documents are read in parallel so you can review and edit every detail before matching.',
      hi: 'अपना आय प्रमाण पत्र, जाति/EWS प्रमाण पत्र, अंकतालिका या प्रवेश पर्ची अपलोड करें। मिलान से पहले आप सभी विवरणों की समीक्षा और संपादन कर सकते हैं।',
      kn: 'ನಿಮ್ಮ ಆದಾಯ ಪ್ರಮಾಣಪತ್ರ, ಜಾತಿ/EWS ಪ್ರಮಾಣಪತ್ರ, ಅಂಕಪಟ್ಟಿ ಅಥವಾ ಕಾಲೇಜು ಪ್ರವೇಶ ಪತ್ರವನ್ನು ಅಪ್‌ಲೋಡ್ ಮಾಡಿ. ಹೊಂದಾಣಿಕೆಗೆ ಮುನ್ನ ಪ್ರತಿಯೊಂದು ವಿವರವನ್ನು ನೀವು ಪರಿಶೀಲಿಸಬಹುದು.',
    },
    privacyTitle: {
      en: 'Privacy Notice — One-time in-memory processing',
      hi: 'गोपनीयता सूचना — केवल एक बार मेमोरी में प्रोसेसिंग',
      kn: 'ಗೌಪ್ಯತಾ ಸೂಚನೆ — ಮೆಮೊರಿಯಲ್ಲಿ ಮಾತ್ರ ಏಕಕಾಲಿಕ ಪ್ರಕ್ರಿಯೆ',
    },
    privacyBody: {
      en: 'Your uploaded documents are processed once in memory and are never stored on disk or logged. For demos, please choose a synthetic sample student below instead of uploading real personal documents.',
      hi: 'आपके दस्तावेज़ केवल एक बार मेमोरी में प्रोसेस होते हैं और कभी भी डिस्क पर सहेजे या लॉग नहीं किए जाते। डेमो के लिए वास्तविक दस्तावेज़ों के बजाय नीचे दिए गए कृत्रिम नमूना विद्यार्थी को चुनें।',
      kn: 'ನಿಮ್ಮ ದಾಖಲೆಗಳನ್ನು ಮೆಮೊರಿಯಲ್ಲಿ ಒಮ್ಮೆ ಮಾತ್ರ ಪ್ರಕ್ರಿಯೆಗೊಳಿಸಲಾಗುತ್ತದೆ ಮತ್ತು ಎಂದಿಗೂ ಸಂಗ್ರಹಿಸಲಾಗುವುದಿಲ್ಲ. ಡೆಮೊಗಳಿಗಾಗಿ ಕೆಳಗಿನ ಮಾದರಿ ವಿದ್ಯಾರ್ಥಿಯನ್ನು ಆಯ್ಕೆಮಾಡಿ.',
    },
    samplePickerHeading: {
      en: 'Load sample student — SYNTHETIC SAMPLE DATA',
      hi: 'नमूना विद्यार्थी चुनें — SYNTHETIC SAMPLE DATA (कृत्रिम डेमो डेटा)',
      kn: 'ಮಾದರಿ ವಿದ್ಯಾರ್ಥಿಯನ್ನು ಲೋಡ್ ಮಾಡಿ — SYNTHETIC SAMPLE DATA',
    },
    samplePickerHint: {
      en: 'Generates synthetic income certificate and marksheet PNGs and sends them through the real Gemini gate and extraction pipeline:',
      hi: 'कृत्रिम आय प्रमाण पत्र और अंकतालिका PNG बनाकर वास्तविक Gemini गेट और एक्सट्रैक्शन प्रक्रिया से जांचता है:',
      kn: 'ಮಾದರಿ ಆದಾಯ ಪ್ರಮಾಣಪತ್ರ ಮತ್ತು ಅಂಕಪಟ್ಟಿ PNG ಗಳನ್ನು ರಚಿಸಿ ನೈಜ Gemini ಪರಿಶೀಲನೆಗೆ ಕಳುಹಿಸುತ್ತದೆ:',
    },
    manualEntry: {
      en: 'Skip upload and enter manually',
      hi: 'बिना अपलोड विवरण स्वयं दर्ज करें',
      kn: 'ಅಪ್‌ಲೋಡ್ ಬಿಟ್ಟು ಸ್ವಯಂ ವಿವರ ನಮೂದಿಸಿ',
    },
    dropTitle: {
      en: 'Drag and drop up to 5 documents here',
      hi: 'यहाँ अधिकतम 5 दस्तावेज़ खींचें और छोड़ें',
      kn: 'ಇಲ್ಲಿ ಗರಿಷ್ಠ 5 ದಾಖಲೆಗಳನ್ನು ಎಳೆದು ಹಾಕಿ',
    },
    dropFormats: {
      en: 'Accepted: PNG, JPEG, or PDF (verified by file signature) · Max 5 MB per file · Max 5 files',
      hi: 'स्वीकार्य: PNG, JPEG, या PDF (फ़ाइल सिग्नेचर द्वारा सत्यापित) · अधिकतम 5 MB प्रति फ़ाइल · अधिकतम 5 फ़ाइलें',
      kn: 'ಅನುಮತಿಸಲಾದ ಪ್ರಕಾರ: PNG, JPEG, PDF (ಸಿಗ್ನೇಚರ್ ಪರಿಶೀಲಿಸಲಾಗಿದೆ) · ಗರಿಷ್ಠ 5 MB · ಗರಿಷ್ಠ 5 ಫೈಲ್‌ಗಳು',
    },
    chooseFiles: {
      en: 'Choose Files',
      hi: 'फ़ाइलें चुनें',
      kn: 'ಫೈಲ್‌ಗಳನ್ನು ಆಯ್ಕೆಮಾಡಿ',
    },
    takePhoto: {
      en: 'Use Camera',
      hi: 'कैमरा उपयोग करें',
      kn: 'ಕ್ಯಾಮೆರಾ ಬಳಸಿ',
    },
    selectedFilesHeading: {
      en: 'Uploaded Documents',
      hi: 'अपलोड किए गए दस्तावेज़',
      kn: 'ಅಪ್‌ಲೋಡ್ ಮಾಡಲಾದ ದಾಖಲೆಗಳು',
    },
    clearAll: {
      en: 'Clear all',
      hi: 'सभी हटाएं',
      kn: 'ಎಲ್ಲವನ್ನೂ ಅಳಿಸಿ',
    },
    analyzeButton: {
      en: 'Read & Verify Documents',
      hi: 'दस्तावेज़ पढ़ें और सत्यापित करें',
      kn: 'ದಾಖಲೆಗಳನ್ನು ಓದಿ ಮತ್ತು ಪರಿಶೀಲಿಸಿ',
    },
    analyzingButton: {
      en: 'Reading documents in parallel…',
      hi: 'दस्तावेज़ एक साथ पढ़े जा रहे हैं…',
      kn: 'ದಾಖಲೆಗಳನ್ನು ಏಕಕಾಲದಲ್ಲಿ ಓದಲಾಗುತ್ತಿದೆ…',
    },
    continueToReview: {
      en: 'Continue to Review Profile',
      hi: 'प्रोफ़ाइल समीक्षा पर आगे बढ़ें',
      kn: 'ಪ್ರೊಫೈಲ್ ಪರಿಶೀಲನೆಗೆ ಮುಂದುವರಿಯಿರಿ',
    },
    retryFile: {
      en: 'Retry',
      hi: 'पुनः प्रयास करें',
      kn: 'ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ',
    },
    removeFile: {
      en: 'Remove',
      hi: 'हटाएं',
      kn: 'ತೆಗೆದುಹಾಕಿ',
    },
  },
  review: {
    heading: {
      en: 'Review & edit your student profile',
      hi: 'अपनी छात्र प्रोफ़ाइल की समीक्षा और संपादन करें',
      kn: 'ನಿಮ್ಮ ವಿದ್ಯಾರ್ಥಿ ವಿವರಗಳನ್ನು ಪರಿಶೀಲಿಸಿ ಮತ್ತು ತಿದ್ದುಪಡಿ ಮಾಡಿ',
    },
    subheading: {
      en: 'You can edit any field below. Missing or low-confidence values are marked clearly and treated as Unknown until confirmed.',
      hi: 'आप नीचे किसी भी फ़ील्ड को संपादित कर सकते हैं। अनुपलब्ध या अस्पष्ट मान स्पष्ट रूप से चिह्नित हैं और पुष्टि होने तक अज्ञात माने जाएंगे।',
      kn: 'ಕೆಳಗಿನ ಯಾವುದೇ ವಿವರವನ್ನು ನೀವು ಬದಲಾಯಿಸಬಹುದು. ಲಭ್ಯವಿಲ್ಲದ ಅಥವಾ ಅಸ್ಪಷ್ಟ ಮಾಹಿತಿಯನ್ನು ಗುರುತಿಸಲಾಗಿದ್ದು ದೃಢೀಕರಿಸುವವರೆಗೆ ಅಜ್ಞಾತವೆಂದು ಪರಿಗಣಿಸಲಾಗುತ್ತದೆ.',
    },
    conflictBannerTitle: {
      en: 'Conflicting values found across your documents',
      hi: 'आपके दस्तावेज़ों में अलग-अलग मान मिले हैं',
      kn: 'ನಿಮ್ಮ ದಾಖಲೆಗಳಲ್ಲಿ ವಿಭಿನ್ನ ಮೌಲ್ಯಗಳು ಕಂಡುಬಂದಿವೆ',
    },
    conflictBannerDesc: {
      en: 'Two documents reported different values for the same field. Please choose which value is accurate before running the eligibility check.',
      hi: 'एक ही फ़ील्ड के लिए दो दस्तावेज़ों में भिन्न मान मिले हैं। पात्रता जांच चलाने से पहले कृपया सही मान चुनें।',
      kn: 'ಒಂದೇ ಕ್ಷೇತ್ರಕ್ಕೆ ಎರಡು ದಾಖಲೆಗಳಲ್ಲಿ ಬೇರೆ ಬೇರೆ ಮೌಲ್ಯಗಳಿವೆ. ಮುಂದುವರಿಯುವ ಮೊದಲು ಸರಿಯಾದ ಮೌಲ್ಯವನ್ನು ಆಯ್ಕೆಮಾಡಿ.',
    },
    chooseValuePrompt: {
      en: 'Choose the correct value from your documents (or enter manually below):',
      hi: 'अपने दस्तावेज़ों से सही मान चुनें (या नीचे स्वयं दर्ज करें):',
      kn: 'ನಿಮ್ಮ ದಾಖಲೆಗಳಿಂದ ಸರಿಯಾದ ಮೌಲ್ಯವನ್ನು ಆರಿಸಿ (ಅಥವಾ ಕೆಳಗೆ ನಮೂದಿಸಿ):',
    },
    fromDocs: {
      en: 'Source',
      hi: 'स्रोत',
      kn: 'ಮೂಲ',
    },
    enteredManually: {
      en: 'Entered manually',
      hi: 'मैन्युअल रूप से दर्ज',
      kn: 'ಸ್ವಯಂ ನಮೂದಿಸಲಾಗಿದೆ',
    },
    lowConfidenceTag: {
      en: 'Low confidence / unreadable — please verify',
      hi: 'कम स्पष्टता / अपठनीय — कृपया पुष्टि करें',
      kn: 'ಕಡಿಮೆ ಸ್ಪಷ್ಟತೆ / ಓದಲಾಗಲಿಲ್ಲ — ದಯವಿಟ್ಟು ಪರಿಶೀಲಿಸಿ',
    },
    missingFieldTag: {
      en: 'Missing — treated as Unknown unless filled',
      hi: 'अनुपलब्ध — भरे बिना अज्ञात माना जाएगा',
      kn: 'ಲಭ್ಯವಿಲ್ಲ — ಭರ್ತಿ ಮಾಡದಿದ್ದರೆ ಅಜ್ಞಾತವೆಂದು ಪರಿಗಣಿಸಲಾಗುತ್ತದೆ',
    },
    flaggedInvalidNote: {
      en: 'An invalid or out-of-range value was rejected in code and set to Unknown.',
      hi: 'अमान्य मान को अस्वीकार कर अज्ञात सेट किया गया है।',
      kn: 'ಅಮಾನ್ಯ ಮೌಲ್ಯವನ್ನು ತಿರಸ್ಕರಿಸಿ ಅಜ್ಞಾತ ಎಂದು ಹೊಂದಿಸಲಾಗಿದೆ.',
    },
    unknownOption: {
      en: 'Unknown / Not sure yet',
      hi: 'अज्ञात / अभी निश्चित नहीं',
      kn: 'ಅಜ್ಞಾತ / ಇನ್ನೂ ಖಚಿತವಿಲ್ಲ',
    },
    markUnknownToggle: {
      en: 'Reset to Unknown',
      hi: 'अज्ञात सेट करें',
      kn: 'ಅಜ್ಞಾತಕ್ಕೆ ಮರುಹೊಂದಿಸಿ',
    },
    incomeHint: {
      en: 'Valid range: 0 to ₹10,00,00,000 (100,000,000 INR) annual family income',
      hi: 'वैध सीमा: 0 से ₹10,00,00,000 वार्षिक पारिवारिक आय',
      kn: 'ಮಾನ್ಯ ಮಿತಿ: 0 ರಿಂದ ₹10,00,00,000 ವಾರ್ಷಿಕ ಕುಟುಂಬ ಆದಾಯ',
    },
    percentageHint: {
      en: 'Valid range: 0 to 100%',
      hi: 'वैध सीमा: 0 से 100%',
      kn: 'ಮಾನ್ಯ ಮಿತಿ: 0 ರಿಂದ 100%',
    },
    backToUpload: {
      en: 'Back to Upload',
      hi: 'अपलोड पर वापस जाएं',
      kn: 'ಅಪ್‌ಲೋಡ್‌ಗೆ ಹಿಂತಿರುಗಿ',
    },
    seeResults: {
      en: 'Check Eligible Schemes',
      hi: 'पात्र योजनाएं देखें',
      kn: 'ಅರ್ಹ ಯೋಜನೆಗಳನ್ನು ಪರಿಶೀಲಿಸಿ',
    },
    resolveConflictsWarning: {
      en: 'Please choose a value for every conflicting field above before checking eligibility.',
      hi: 'पात्रता देखने से पहले कृपया ऊपर प्रत्येक विरोधाभासी फ़ील्ड के लिए मान चुनें।',
      kn: 'ಅರ್ಹತೆ ಪರಿಶೀಲಿಸುವ ಮೊದಲು ದಯವಿಟ್ಟು ಮೇಲಿನ ದ್ವಂದ್ವ ಮೌಲ್ಯಗಳಲ್ಲಿ ಒಂದನ್ನು ಆರಿಸಿ.',
    },
  },
  results: {
    guidanceNotice: {
      en: 'Guidance only, not an official authority. Verify on the official portal.',
      hi: 'केवल मार्गदर्शन हेतु, यह कोई आधिकारिक प्राधिकरण नहीं है। आधिकारिक पोर्टल पर सत्यापित करें।',
      kn: 'ಇದು ಮಾರ್ಗದರ್ಶನಕ್ಕಾಗಿ ಮಾತ್ರ, ಅಧಿಕೃತ ಪ್ರಾಧಿಕಾರವಲ್ಲ. ಅಧಿಕೃತ ಪೋರ್ಟಲ್‌ನಲ್ಲಿ ದೃಢೀಕರಿಸಿ.',
    },
    heading: {
      en: 'Your scholarship & scheme matches',
      hi: 'आपकी पात्र छात्रवृत्ति और योजनाएं',
      kn: 'ನಿಮಗೆ ಹೊಂದಿಕೆಯಾಗುವ ವಿದ್ಯಾರ್ಥಿವೇತನ ಯೋಜನೆಗಳು',
    },
    subheading: {
      en: 'Eligibility is decided strictly by deterministic rules against schemes.json. AI provides plain-language explanations and grounded Q&A.',
      hi: 'पात्रता केवल schemes.json के निश्चित नियमों द्वारा तय की जाती है। AI सरल भाषा में व्याख्या और प्रश्नोत्तर प्रदान करता है।',
      kn: 'ಅರ್ಹತೆಯನ್ನು schemes.json ನಿಯಮಗಳ ಆಧಾರದ ಮೇಲೆ ಮಾತ್ರ ನಿರ್ಧರಿಸಲಾಗುತ್ತದೆ. AI ಸರಳ ವಿವರಣೆ ಮತ್ತು ಪ್ರಶ್ನೋತ್ತರ ನೀಡುತ್ತದೆ.',
    },
    editProfile: {
      en: 'Edit Profile',
      hi: 'प्रोफ़ाइल संपादित करें',
      kn: 'ಪ್ರೊಫೈಲ್ ತಿದ್ದುಪಡಿ',
    },
    printablePlanBtn: {
      en: 'Printable Action Plan',
      hi: 'प्रिंट योग्य कार्य योजना',
      kn: 'ಮುದ್ರಿಸಬಹುದಾದ ಕ್ರಿಯಾ ಯೋಜನೆ',
    },
    downloadIcsBtn: {
      en: 'Download .ics',
      hi: '.ics कैलेंडर डाउनलोड करें',
      kn: '.ics ಕ್ಯಾಲೆಂಡರ್ ಡೌನ್‌ಲೋಡ್',
    },
    startOver: {
      en: 'Start New Check',
      hi: 'नई जांच शुरू करें',
      kn: 'ಹೊಸ ಪರಿಶೀಲನೆ ಪ್ರಾರಂಭಿಸಿ',
    },
    filters: {
      all: { en: 'All Schemes', hi: 'सभी योजनाएं', kn: 'ಎಲ್ಲಾ ಯೋಜನೆಗಳು' },
      eligible: { en: 'Eligible', hi: 'पात्र', kn: 'ಅರ್ಹರು' },
      possibly_eligible: {
        en: 'Possibly eligible',
        hi: 'संभवतः पात्र',
        kn: 'ಬಹುಶಃ ಅರ್ಹರು',
      },
      not_eligible: { en: 'Not Eligible', hi: 'अपात्र', kn: 'ಅರ್ಹರಲ್ಲ' },
    },
    verdicts: {
      eligible: { en: 'Eligible', hi: 'पात्र (Eligible)', kn: 'ಅರ್ಹರು (Eligible)' },
      possibly_eligible: {
        en: 'Possibly eligible',
        hi: 'संभवतः पात्र (Possibly eligible)',
        kn: 'ಬಹುಶಃ ಅರ್ಹರು (Possibly eligible)',
      },
      not_eligible: { en: 'Not Eligible', hi: 'अपात्र (Not Eligible)', kn: 'ಅರ್ಹರಲ್ಲ (Not Eligible)' },
    },
    lastVerifiedPrefix: {
      en: 'Rules last verified on',
      hi: 'नियम अंतिम बार सत्यापित:',
      kn: 'ನಿಯಮಗಳನ್ನು ಕೊನೆಯದಾಗಿ ಪರಿಶೀಲಿಸಿದ ದಿನಾಂಕ:',
    },
    deadlinePrefix: {
      en: 'Deadline:',
      hi: 'अंतिम तिथि:',
      kn: 'ಕೊನೆಯ ದಿನಾಂಕ:',
    },
    ruleTableHeaders: {
      rule: { en: 'Rule', hi: 'नियम', kn: 'ನಿಯಮ' },
      required: { en: 'Required', hi: 'आवश्यक मान', kn: 'ಅಗತ್ಯ ಮಿತಿ' },
      student: { en: 'Your Value', hi: 'आपका मान', kn: 'ನಿಮ್ಮ ಮೌಲ್ಯ' },
      status: { en: 'Result', hi: 'परिणाम', kn: 'ಫಲಿತಾಂಶ' },
      source: { en: 'Source', hi: 'स्रोत', kn: 'ಮೂಲ' },
    },
    aiPlanTitle: {
      en: 'Plain-Language Explanation & Action Plan',
      hi: 'सरल व्याख्या और अगले कदम (Action Plan)',
      kn: 'ಸರಳ ವಿವರಣೆ ಮತ್ತು ಮುಂದಿನ ಕ್ರಮಗಳು',
    },
    aiPlanLoading: {
      en: 'Generating plain-language explanation and next steps…',
      hi: 'सरल भाषा में व्याख्या और कार्य योजना तैयार की जा रही है…',
      kn: 'ಸರಳ ವಿವರಣೆ ಮತ್ತು ಮುಂದಿನ ಹಂತಗಳನ್ನು ಸಿದ್ಧಪಡಿಸಲಾಗುತ್ತಿದೆ…',
    },
    howIDecidedBtn: {
      en: 'How I decided',
      hi: 'मैंने यह निर्णय कैसे लिया',
      kn: 'ನಾನು ಹೇಗೆ ನಿರ್ಧರಿಸಿದೆ',
    },
    howIDecidedSections: {
      gate: { en: '1. Document Gate Output', hi: '1. दस्तावेज़ गेट परिणाम', kn: '1. ದಾಖಲೆ ಗೇಟ್ ಫಲಿತಾಂಶ' },
      extracted: {
        en: '2. Extracted Fields & Confidence',
        hi: '2. निकाले गए विवरण और विश्वास स्तर',
        kn: '2. ತೆಗೆದ ಮಾಹಿತಿ ಮತ್ತು ಸ್ಪಷ್ಟತೆ ಮಟ್ಟ',
      },
      rules: {
        en: '3. Deterministic Rules Applied',
        hi: '3. लागू किए गए निश्चित नियम',
        kn: '3. ಅನ್ವಯಿಸಲಾದ ನಿಯಮಗಳು',
      },
      models: {
        en: '4. Step Execution & Models',
        hi: '4. चरण और उपयोग किए गए मॉडल',
        kn: '4. ಹಂತಗಳು ಮತ್ತು ಬಳಸಲಾದ ಮಾಡೆಲ್‌ಗಳು',
      },
      noDocsManual: {
        en: 'No documents uploaded — profile values entered manually.',
        hi: 'कोई दस्तावेज़ अपलोड नहीं किया गया — विवरण मैन्युअल रूप से दर्ज किए गए।',
        kn: 'ಯಾವುದೇ ದಾಖಲೆ ಅಪ್‌ಲೋಡ್ ಮಾಡಿಲ್ಲ — ವಿವರಗಳನ್ನು ಸ್ವಯಂ ನಮೂದಿಸಲಾಗಿದೆ.',
      },
    },
    officialLink: {
      en: 'Official Portal',
      hi: 'आधिकारिक पोर्टल',
      kn: 'ಅಧಿಕೃತ ಪೋರ್ಟಲ್',
    },
    linkUnavailableNote: {
      en: 'Official page may be slow or unavailable, try again later',
      hi: 'आधिकारिक पेज धीमा या अनुपलब्ध हो सकता है, कृपया बाद में पुनः प्रयास करें',
      kn: 'ಅಧಿಕೃತ ಪುಟ ನಿಧಾನವಾಗಿರಬಹುದು ಅಥವಾ ಲಭ್ಯವಿಲ್ಲದಿರಬಹುದು, ನಂತರ ಪ್ರಯತ್ನಿಸಿ',
    },
    linkCheckingNote: {
      en: 'Checking official link…',
      hi: 'लिंक जांचा जा रहा है…',
      kn: 'ಲಿಂಕ್ ಪರಿಶೀಲಿಸಲಾಗುತ್ತಿದೆ…',
    },
    checkOfficialBtn: {
      en: 'Check official page',
      hi: 'आधिकारिक पेज जांचें',
      kn: 'ಅಧಿಕೃತ ಪುಟ ಪರಿಶೀಲಿಸಿ',
    },
    checkingOfficialBtn: {
      en: 'Checking official page…',
      hi: 'आधिकारिक पेज जांचा जा रहा है…',
      kn: 'ಅಧಿಕೃತ ಪುಟ ಪರಿಶೀಲಿಸಲಾಗುತ್ತಿದೆ…',
    },
    recheckOfficialBtn: {
      en: 'Refresh official check',
      hi: 'आधिकारिक पेज पुनः जांचें',
      kn: 'ಮತ್ತೆ ಪರಿಶೀಲಿಸಿ',
    },
    suggestedBadge: {
      en: 'Suggested update, not verified',
      hi: 'सुझाया गया अपडेट, सत्यापित नहीं',
      kn: 'ಸೂಚಿಸಲಾದ ಮಾಹಿತಿ, ದೃಢೀಕರಿಸಿಲ್ಲ',
    },
    suggestedDisclaimer: {
      en: 'Extracted live from the official website for reference only. Never changes any eligibility result or rule.',
      hi: 'केवल संदर्भ के लिए आधिकारिक वेबसाइट से निकाला गया। यह किसी भी पात्रता परिणाम या नियम को कभी नहीं बदलता।',
      kn: 'ಉಲ್ಲೇಖಕ್ಕಾಗಿ ಮಾತ್ರ ಅಧಿಕೃತ ವೆಬ್‌ಸೈಟ್‌ನಿಂದ ಪಡೆಯಲಾಗಿದೆ. ಇದು ಯಾವುದೇ ಅರ್ಹತಾ ಫಲಿತಾಂಶ ಅಥವಾ ನಿಯಮವನ್ನು ಬದಲಾಯಿಸುವುದಿಲ್ಲ.',
    },
    statusLabel: {
      en: 'Current Portal Status',
      hi: 'वर्तमान पोर्टल स्थिति',
      kn: 'ಪ್ರಸ್ತುತ ಪೋರ್ಟಲ್ ಸ್ಥಿತಿ',
    },
    deadlineLabel: {
      en: 'Published Deadline',
      hi: 'प्रकाशित अंतिम तिथि',
      kn: 'ಪ್ರಕಟಿತ ಕೊನೆಯ ದಿನಾಂಕ',
    },
    documentsToggleShow: {
      en: 'Required documents',
      hi: 'आवश्यक दस्तावेज़',
      kn: 'ಅಗತ್ಯ ದಾಖಲೆಗಳು',
    },
    emptyFilter: {
      en: 'No schemes match this filter for your current profile.',
      hi: 'आपकी वर्तमान प्रोफ़ाइल के लिए इस फ़िल्टर में कोई योजना नहीं है।',
      kn: 'ನಿಮ್ಮ ಪ್ರಸ್ತುತ ವಿವರಗಳಿಗೆ ಈ ವಿಭಾಗದಲ್ಲಿ ಯಾವುದೇ ಯೋಜನೆಗಳಿಲ್ಲ.',
    },
  },
  chat: {
    heading: {
      en: 'Ask about my results',
      hi: 'मेरे परिणामों के बारे में पूछें',
      kn: 'ನನ್ನ ಫಲಿತಾಂಶಗಳ ಕುರಿತು ಕೇಳಿ',
    },
    subheading: {
      en: 'Grounded strictly in your profile, rule results, and verified schemes.json data. For anything outside that data, we will let you know and point to the official portal.',
      hi: 'केवल आपकी प्रोफ़ाइल, नियम परिणामों और सत्यापित योजना डेटा पर आधारित। इसके बाहर के प्रश्नों के लिए आधिकारिक पोर्टल का लिंक दिया जाएगा।',
      kn: 'ನಿಮ್ಮ ಪ್ರೊಫೈಲ್, ನಿಯಮ ಫಲಿತಾಂಶಗಳು ಮತ್ತು ಪರಿಶೀಲಿಸಿದ ಯೋಜನಾ ಮಾಹಿತಿಗೆ ಮಾತ್ರ ಸೀಮಿತವಾಗಿದೆ. ಹೆಚ್ಚಿನ ಮಾಹಿತಿಗಾಗಿ ಅಧಿಕೃತ ಪೋರ್ಟಲ್ ಸೂಚಿಸಲಾಗುತ್ತದೆ.',
    },
    placeholder: {
      en: 'Ask e.g. Why am I possibly eligible? Which documents do I need first?',
      hi: 'पूछें उदा. मैं संभवतः पात्र क्यों हूँ? मुझे पहले कौन से दस्तावेज़ चाहिए?',
      kn: 'ಕೇಳಿ ಉದಾ: ನಾನು ಬಹುಶಃ ಅರ್ಹ ಏಕೆ? ನನಗೆ ಯಾವ ದಾಖಲೆಗಳು ಬೇಕು?',
    },
    sendBtn: {
      en: 'Ask',
      hi: 'पूछें',
      kn: 'ಕೇಳಿ',
    },
    starters: [
      {
        en: 'Which schemes give me the highest annual benefit and why do I qualify?',
        hi: 'कौन सी योजनाएं मुझे सबसे अधिक वार्षिक सहायता देती हैं और मैं क्यों पात्र हूँ?',
        kn: 'ಯಾವ ಯೋಜನೆಗಳು ನನಗೆ ಹೆಚ್ಚಿನ ವಾರ್ಷಿಕ ನೆರವು ನೀಡುತ್ತವೆ ಮತ್ತು ನಾನು ಏಕೆ ಅರ್ಹ?',
      },
      {
        en: 'What documents should I collect for my eligible and possibly eligible schemes?',
        hi: 'पात्र और संभवतः पात्र योजनाओं के लिए मुझे कौन से दस्तावेज़ तैयार रखने चाहिए?',
        kn: 'ಅರ್ಹ ಮತ್ತು ಬಹುಶಃ ಅರ್ಹ ಯೋಜನೆಗಳಿಗೆ ನಾನು ಯಾವ ದಾಖಲೆಗಳನ್ನು ಸಂಗ್ರಹಿಸಬೇಕು?',
      },
      {
        en: 'When will scholarship funds be credited to my bank account?',
        hi: 'छात्रवृत्ति की राशि मेरे बैंक खाते में कब जमा होगी?',
        kn: 'ವಿದ್ಯಾರ್ಥಿವೇತನದ ಹಣ ನನ್ನ ಬ್ಯಾಂಕ್ ಖಾತೆಗೆ ಯಾವಾಗ ಜಮೆಯಾಗುತ್ತದೆ?',
      },
    ],
  },
  printPlan: {
    backBtn: {
      en: 'Back to Results',
      hi: 'परिणामों पर वापस जाएं',
      kn: 'ಫಲಿತಾಂಶಗಳಿಗೆ ಹಿಂತಿರುಗಿ',
    },
    printBtn: {
      en: 'Print Action Plan',
      hi: 'कार्य योजना प्रिंट करें',
      kn: 'ಕ್ರಿಯಾ ಯೋಜನೆ ಮುದ್ರಿಸಿ',
    },
    heading: {
      en: 'Personal Scholarship Action Plan',
      hi: 'व्यक्तिगत छात्रवृत्ति कार्य योजना',
      kn: 'ವೈಯಕ್ತಿಕ ವಿದ್ಯಾರ್ಥಿವೇತನ ಕ್ರಿಯಾ ಯೋಜನೆ',
    },
    studentSummaryTitle: {
      en: 'Student Profile Summary',
      hi: 'छात्र प्रोफ़ाइल सारांश',
      kn: 'ವಿದ್ಯಾರ್ಥಿ ಪ್ರೊಫೈಲ್ ಸಾರಾಂಶ',
    },
    deadlinesTitle: {
      en: 'Upcoming Deadlines (Sorted Soonest First)',
      hi: 'आगामी अंतिम तिथियां (सबसे नज़दीकी पहले)',
      kn: 'ಮುಂಬರುವ ಕೊನೆಯ ದಿನಾಂಕಗಳು (ಶೀಘ್ರದ ದಿನಾಂಕ ಮೊದಲು)',
    },
    checklistTitle: {
      en: 'Required Documents Checklist',
      hi: 'आवश्यक दस्तावेज़ जांच सूची (Checklist)',
      kn: 'ಅಗತ್ಯ ದಾಖಲೆಗಳ ಪರಿಶೀಲನಾ ಪಟ್ಟಿ',
    },
    schemesTitle: {
      en: 'Eligible & Possibly Eligible Schemes',
      hi: 'पात्र एवं संभवतः पात्र योजनाएं',
      kn: 'ಅರ್ಹ ಮತ್ತು ಬಹುಶಃ ಅರ್ಹ ಯೋಜನೆಗಳು',
    },
    noActionableSchemes: {
      en: 'No schemes are currently Eligible or Possibly eligible for this profile. Edit your profile if any detail needs correction.',
      hi: 'इस प्रोफ़ाइल के लिए वर्तमान में कोई पात्र या संभवतः पात्र योजना नहीं है।',
      kn: 'ಈ ಪ್ರೊಫೈಲ್‌ಗೆ ಪ್ರಸ್ತುತ ಯಾವುದೇ ಅರ್ಹ ಅಥವಾ ಬಹುಶಃ ಅರ್ಹ ಯೋಜನೆಗಳಿಲ್ಲ.',
    },
  },
} as const;
