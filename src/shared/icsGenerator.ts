import type { Language, SchemeEvaluation } from './types.ts';

/**
 * Sorts scheme evaluations by their application_deadline soonest first.
 */
export function sortSchemesByDeadlineSoonest(
  evaluations: SchemeEvaluation[]
): SchemeEvaluation[] {
  return [...evaluations].sort((a, b) =>
    a.scheme.application_deadline.localeCompare(b.scheme.application_deadline)
  );
}

function escapeIcsText(raw: string): string {
  return raw
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

function toIcsDateValue(isoDate: string): string {
  return isoDate.replace(/-/g, '');
}

function addDaysIso(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

/**
 * Generates an RFC 5545 .ics calendar file containing all-day deadline events
 * and a 3-day advance reminder for each eligible / possibly eligible scheme.
 */
export function buildDeadlinesIcsContent(
  evaluations: SchemeEvaluation[],
  lang: Language = 'en',
  nowTimestampIso = '20261127T000000Z'
): string {
  const actionable = sortSchemesByDeadlineSoonest(
    evaluations.filter((e) => e.verdict === 'eligible' || e.verdict === 'possibly_eligible')
  );

  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Scheme Saathi//Scholarship Deadlines//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
  ];

  for (const { scheme, verdict } of actionable) {
    const dtStart = toIcsDateValue(scheme.application_deadline);
    const dtEnd = toIcsDateValue(addDaysIso(scheme.application_deadline, 1));
    const statusTag =
      verdict === 'eligible'
        ? lang === 'hi'
          ? 'पात्र'
          : lang === 'kn'
            ? 'ಅರ್ಹರು'
            : 'Eligible'
        : lang === 'hi'
          ? 'संभवतः पात्र'
          : lang === 'kn'
            ? 'ಬಹುಶಃ ಅರ್ಹರು'
            : 'Possibly Eligible';

    const summary = escapeIcsText(`[Scheme Saathi] Deadline: ${scheme.name[lang]} (${statusTag})`);
    const docsJoined = scheme.required_documents[lang].join('; ');
    const desc = escapeIcsText(
      `${scheme.benefit[lang]}\nMinistry: ${scheme.ministry[lang]}\nDocuments: ${docsJoined}\nOfficial Portal: ${scheme.source_url}\nNote: Guidance only. Confirm exact dates on the official portal.`
    );

    lines.push(
      'BEGIN:VEVENT',
      `UID:scheme-saathi-${scheme.id}-${dtStart}@schemesaathi.local`,
      `DTSTAMP:${nowTimestampIso}`,
      `DTSTART;VALUE=DATE:${dtStart}`,
      `DTEND;VALUE=DATE:${dtEnd}`,
      `SUMMARY:${summary}`,
      `DESCRIPTION:${desc}`,
      `URL:${scheme.source_url}`,
      'BEGIN:VALARM',
      'TRIGGER:-P3D',
      'ACTION:DISPLAY',
      `DESCRIPTION:${summary}`,
      'END:VALARM',
      'END:VEVENT'
    );
  }

  lines.push('END:VCALENDAR');
  return `${lines.join('\r\n')}\r\n`;
}
