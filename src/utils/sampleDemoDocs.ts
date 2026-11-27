import type { SampleStudentId } from '../shared/types.ts';

function canvasToPngFile(canvas: HTMLCanvasElement, fileName: string): Promise<File> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error('Failed to create synthetic sample PNG'));
        return;
      }
      resolve(new File([blob], fileName, { type: 'image/png' }));
    }, 'image/png');
  });
}

function drawCertificateFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  borderColor: string,
  title: string
) {
  ctx.fillStyle = '#FFFDF9';
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 4;
  ctx.strokeRect(24, 24, width - 48, height - 48);

  // Prominent SYNTHETIC SAMPLE DATA banner
  ctx.fillStyle = '#FEF3C7';
  ctx.fillRect(48, 44, width - 96, 38);
  ctx.strokeStyle = '#D97706';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(48, 44, width - 96, 38);

  ctx.fillStyle = '#92400E';
  ctx.font = 'bold 16px sans-serif';
  ctx.fillText(
    'SYNTHETIC SAMPLE DATA — FOR DEMO USE ONLY (NOT AN OFFICIAL DOCUMENT)',
    64,
    69
  );

  ctx.fillStyle = '#1C1917';
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText(title, 60, 126);

  ctx.strokeStyle = '#D6D3D1';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(60, 146);
  ctx.lineTo(width - 60, 146);
  ctx.stroke();
}

/**
 * Generates synthetic PNG income certificate and marksheet/bonafide files
 * for Student A, Student B, or Student C.
 * Every generated file goes through the exact same real server-side Gemini gate & extraction calls.
 */
export async function generateSampleStudentFiles(studentId: SampleStudentId): Promise<File[]> {
  const width = 940;
  const height = 640;

  if (studentId === 'student_a') {
    // Student A: Clearly eligible for multiple schemes (OBC, Female, UG B.Tech, Rs. 1,60,000, 86.5%, PwD: No)
    const c1 = document.createElement('canvas');
    c1.width = width;
    c1.height = height;
    const ctx1 = c1.getContext('2d')!;
    drawCertificateFrame(
      ctx1,
      width,
      height,
      '#1E3A8A',
      'REVENUE DEPARTMENT — INCOME & CASTE CERTIFICATE'
    );

    ctx1.fillStyle = '#1C1917';
    ctx1.font = '21px sans-serif';
    [
      'Sample Record ID: SYNTH-A-INC-2026',
      'Applicant Label: Synthetic Sample Student A',
      'Gender: Female',
      'Reservation Category: OBC (Other Backward Class)',
      'Certified Annual Family Income (All Sources): Rs. 1,60,000',
      'Income in Words: Rupees One Lakh Sixty Thousand Only',
      'Financial Year: 2025-2026',
    ].forEach((line, i) => ctx1.fillText(line, 60, 198 + i * 50));

    const c2 = document.createElement('canvas');
    c2.width = width;
    c2.height = height;
    const ctx2 = c2.getContext('2d')!;
    drawCertificateFrame(
      ctx2,
      width,
      height,
      '#0F4C81',
      'AICTE ENGINEERING COLLEGE — BONAFIDE & CLASS 12 MARKSHEET'
    );

    ctx2.fillStyle = '#1C1917';
    ctx2.font = '21px sans-serif';
    [
      'Sample Record ID: SYNTH-A-ACAD-2026',
      'Current Course Level: Undergraduate Degree (B.Tech Computer Science - 1st Year)',
      'Gender: Female',
      'Reservation Category: OBC',
      'Qualifying Class 12 Board Exam Percentage: 86.5%',
      'Person with Benchmark Disability (PwD): No',
    ].forEach((line, i) => ctx2.fillText(line, 60, 198 + i * 52));

    return Promise.all([
      canvasToPngFile(c1, 'student_a_income_certificate.png'),
      canvasToPngFile(c2, 'student_a_marksheet_bonafide.png'),
    ]);
  }

  if (studentId === 'student_b') {
    // Student B: Borderline — UG B.Sc., Male, OBC, Rs. 2,10,000, but Percentage is heavily smudged/illegible and PwD is missing!
    const c1 = document.createElement('canvas');
    c1.width = width;
    c1.height = height;
    const ctx1 = c1.getContext('2d')!;
    drawCertificateFrame(
      ctx1,
      width,
      height,
      '#1E3A8A',
      'TEHSILDAR OFFICE — ANNUAL INCOME & OBC CERTIFICATE'
    );

    ctx1.fillStyle = '#1C1917';
    ctx1.font = '21px sans-serif';
    [
      'Sample Record ID: SYNTH-B-INC-2026',
      'Applicant Label: Synthetic Sample Student B',
      'Gender: Male',
      'Reservation Category: OBC (Other Backward Class)',
      'Certified Annual Family Income: Rs. 2,10,000',
      'Financial Year: 2025-2026',
    ].forEach((line, i) => ctx1.fillText(line, 60, 198 + i * 54));

    const c2 = document.createElement('canvas');
    c2.width = width;
    c2.height = height;
    const ctx2 = c2.getContext('2d')!;
    drawCertificateFrame(
      ctx2,
      width,
      height,
      '#44403C',
      'DEGREE COLLEGE — ADMISSION SLIP & MARKSHEET EXTRACT'
    );

    ctx2.fillStyle = '#1C1917';
    ctx2.font = '21px sans-serif';
    ctx2.fillText('Sample Record ID: SYNTH-B-ACAD-2026', 60, 198);
    ctx2.fillText('Admitted Programme: B.Sc. Physics (Undergraduate Degree)', 60, 252);
    ctx2.fillText('Gender: Male   |   Category: OBC', 60, 306);
    ctx2.fillText('Qualifying Class 12 Exam Percentage:', 60, 370);

    // Heavy ink smudge / obscured region over the percentage score so it is genuinely unreadable
    ctx2.fillStyle = '#292524';
    ctx2.fillRect(430, 340, 390, 48);
    ctx2.fillStyle = '#57534E';
    ctx2.fillRect(442, 348, 366, 32);
    ctx2.fillStyle = '#DC2626';
    ctx2.font = 'bold 17px sans-serif';
    ctx2.fillText('[SMUDGED / ILLEGIBLE SCAN — SCORE UNREADABLE]', 60, 428);
    ctx2.fillStyle = '#57534E';
    ctx2.font = 'italic 18px sans-serif';
    ctx2.fillText('Disability (PwD) Status: Not recorded on this form.', 60, 485);

    return Promise.all([
      canvasToPngFile(c1, 'student_b_income_certificate.png'),
      canvasToPngFile(c2, 'student_b_marksheet_smudged.png'),
    ]);
  }

  // Student C: Not eligible for most/all schemes (General, Male, UG B.Com, Rs. 14,50,000 income, 54.0%, PwD: No)
  const c1 = document.createElement('canvas');
  c1.width = width;
  c1.height = height;
  const ctx1 = c1.getContext('2d')!;
  drawCertificateFrame(
    ctx1,
    width,
    height,
    '#1E3A8A',
    'REVENUE OFFICE — ANNUAL FAMILY INCOME STATEMENT'
  );

  ctx1.fillStyle = '#1C1917';
  ctx1.font = '21px sans-serif';
  [
    'Sample Record ID: SYNTH-C-INC-2026',
    'Applicant Label: Synthetic Sample Student C',
    'Gender: Male',
    'Reservation Category: General (Unreserved)',
    'Certified Annual Family Income (All Sources): Rs. 14,50,000',
    'Income in Words: Rupees Fourteen Lakh Fifty Thousand Only',
  ].forEach((line, i) => ctx1.fillText(line, 60, 198 + i * 54));

  const c2 = document.createElement('canvas');
  c2.width = width;
  c2.height = height;
  const ctx2 = c2.getContext('2d')!;
  drawCertificateFrame(
    ctx2,
    width,
    height,
    '#0F4C81',
    'COMMERCE COLLEGE — BONAFIDE & CLASS 12 MARKSHEET'
  );

  ctx2.fillStyle = '#1C1917';
  ctx2.font = '21px sans-serif';
  [
    'Sample Record ID: SYNTH-C-ACAD-2026',
    'Current Course Level: Undergraduate Degree (B.Com - 1st Year)',
    'Gender: Male   |   Reservation Category: General',
    'Qualifying Class 12 Board Exam Percentage: 54.0%',
    'Person with Benchmark Disability (PwD): No',
  ].forEach((line, i) => ctx2.fillText(line, 60, 198 + i * 54));

  return Promise.all([
    canvasToPngFile(c1, 'student_c_income_certificate.png'),
    canvasToPngFile(c2, 'student_c_marksheet_bonafide.png'),
  ]);
}
