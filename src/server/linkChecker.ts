import type { LinkReachability } from '../shared/types.ts';
import { isSafeOfficialUrl } from './geminiService.ts';

export const OFFICIAL_LINK_TIMEOUT_MS = 10_000;
export const OFFICIAL_LINK_MAX_RETRIES = 2;
export const OFFICIAL_LINK_RETRY_DELAY_MS = 250;

export const BROWSER_LINK_CHECK_HEADERS: Readonly<Record<string, string>> = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  Accept:
    'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
  'Accept-Language': 'en-IN,en-US;q=0.9,en;q=0.8',
  'Cache-Control': 'no-cache',
  Pragma: 'no-cache',
  'Upgrade-Insecure-Requests': '1',
};

export interface OfficialLinkCheckOptions {
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  maxRetries?: number;
  retryDelayMs?: number;
}

function sleep(ms: number): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function singleOfficialFetchCheck(
  url: string,
  options: Pick<OfficialLinkCheckOptions, 'fetchImpl' | 'timeoutMs'> = {}
): Promise<boolean> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const timeoutMs = options.timeoutMs ?? OFFICIAL_LINK_TIMEOUT_MS;

  try {
    const res = await fetchImpl(url, {
      method: 'GET',
      headers: { ...BROWSER_LINK_CHECK_HEADERS },
      redirect: 'follow',
      signal: AbortSignal.timeout(timeoutMs),
    });
    await res.body?.cancel().catch(() => {});
    return res.status >= 200 && res.status < 400;
  } catch {
    return false;
  }
}

export async function probeOfficialUrlWithRetries(
  url: string,
  options: OfficialLinkCheckOptions = {}
): Promise<LinkReachability> {
  if (!isSafeOfficialUrl(url)) {
    return 'unavailable';
  }

  const maxRetries = options.maxRetries ?? OFFICIAL_LINK_MAX_RETRIES;
  const retryDelayMs = options.retryDelayMs ?? OFFICIAL_LINK_RETRY_DELAY_MS;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const ok = await singleOfficialFetchCheck(url, options);
    if (ok) {
      return 'ok';
    }
    if (attempt < maxRetries) {
      await sleep(retryDelayMs);
    }
  }

  return 'unavailable';
}
