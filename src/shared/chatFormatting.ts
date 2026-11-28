/**
 * Pure, XSS-safe parser for grounded chat output.
 * Converts plain text into structured paragraphs, numbered lists, bullet lists,
 * line breaks, and extracts ONLY official portal URLs that exist in schemes.json.
 * Never outputs raw HTML and never relies on dangerouslySetInnerHTML.
 */

export type ChatBlock =
  | { type: 'paragraph'; lines: string[] }
  | { type: 'ordered_list'; items: string[] }
  | { type: 'unordered_list'; items: string[] };

export interface ParsedChatContent {
  blocks: ChatBlock[];
  allowedLinks: string[];
}

function normalizeUrlForMatch(rawUrl: string): string {
  const trimmed = rawUrl.trim().replace(/[),.;:!?\]"']+$/g, '');
  try {
    const parsed = new URL(trimmed);
    const pathname = parsed.pathname.replace(/\/+$/, '') || '/';
    return `${parsed.origin.toLowerCase()}${pathname}${parsed.search}`;
  } catch {
    return trimmed.toLowerCase();
  }
}

export function buildAllowedUrlSet(schemeUrls: ReadonlyArray<string>): Map<string, string> {
  const allowed = new Map<string, string>();
  for (const url of schemeUrls) {
    if (typeof url === 'string' && url.startsWith('https://')) {
      allowed.set(normalizeUrlForMatch(url), url);
    }
  }
  return allowed;
}

export function matchAllowedSchemeUrl(
  candidateUrl: string,
  allowedMap: Map<string, string>
): string | null {
  const clean = candidateUrl.trim().replace(/[),.;:!?\]"']+$/g, '');
  const exact = allowedMap.get(normalizeUrlForMatch(clean));
  return exact ?? null;
}

/**
 * Splits a single line into plain text and allowed-only URLs so non-scheme URLs
 * remain non-clickable plain text and allowed URLs can be rendered cleanly on separate lines.
 */
export function extractAllowedUrlsFromText(
  text: string,
  schemeUrls: ReadonlyArray<string>
): string[] {
  const allowedMap = buildAllowedUrlSet(schemeUrls);
  const found: string[] = [];
  const seen = new Set<string>();
  const urlRegex = /https?:\/\/[^\s<>()"']+/gi;
  let match: RegExpExecArray | null = urlRegex.exec(text);
  while (match !== null) {
    const canonical = matchAllowedSchemeUrl(match[0], allowedMap);
    if (canonical && !seen.has(canonical)) {
      seen.add(canonical);
      found.push(canonical);
    }
    match = urlRegex.exec(text);
  }
  return found;
}

export function parseChatResponseBlocks(
  rawText: string,
  schemeUrls: ReadonlyArray<string>,
  explicitLinks: ReadonlyArray<string> = []
): ParsedChatContent {
  const normalized = String(rawText || '').replace(/\r\n/g, '\n').trim();
  const rawLines = normalized.split('\n');
  const blocks: ChatBlock[] = [];

  let paragraphLines: string[] = [];
  let orderedItems: string[] = [];
  let unorderedItems: string[] = [];

  const flushParagraph = () => {
    if (paragraphLines.length > 0) {
      blocks.push({ type: 'paragraph', lines: paragraphLines });
      paragraphLines = [];
    }
  };
  const flushOrdered = () => {
    if (orderedItems.length > 0) {
      blocks.push({ type: 'ordered_list', items: orderedItems });
      orderedItems = [];
    }
  };
  const flushUnordered = () => {
    if (unorderedItems.length > 0) {
      blocks.push({ type: 'unordered_list', items: unorderedItems });
      unorderedItems = [];
    }
  };

  for (const rawLine of rawLines) {
    const line = rawLine.trim();
    if (!line) {
      flushParagraph();
      flushOrdered();
      flushUnordered();
      continue;
    }

    const orderedMatch = line.match(/^\d+[.)]\s+(.+)$/);
    if (orderedMatch) {
      flushParagraph();
      flushUnordered();
      orderedItems.push(orderedMatch[1].trim());
      continue;
    }

    const unorderedMatch = line.match(/^[-*•]\s+(.+)$/);
    if (unorderedMatch) {
      flushParagraph();
      flushOrdered();
      unorderedItems.push(unorderedMatch[1].trim());
      continue;
    }

    flushOrdered();
    flushUnordered();
    paragraphLines.push(line);
  }

  flushParagraph();
  flushOrdered();
  flushUnordered();

  const allowedMap = buildAllowedUrlSet(schemeUrls);
  const allowedLinks: string[] = [];
  const seen = new Set<string>();

  for (const link of extractAllowedUrlsFromText(normalized, schemeUrls)) {
    if (!seen.has(link)) {
      seen.add(link);
      allowedLinks.push(link);
    }
  }
  for (const link of explicitLinks) {
    const canonical = matchAllowedSchemeUrl(link, allowedMap);
    if (canonical && !seen.has(canonical)) {
      seen.add(canonical);
      allowedLinks.push(canonical);
    }
  }

  return { blocks, allowedLinks };
}
