import type { AllowedMimeType } from './types.ts';

export const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_FILES_PER_REQUEST = 5;

export interface SignatureCheckResult {
  valid: boolean;
  detectedMime?: AllowedMimeType;
  reasonCode?: 'empty_file' | 'file_too_large' | 'unsupported_signature' | 'mime_mismatch';
}

const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const JPEG_MAGIC = [0xff, 0xd8, 0xff];
const PDF_MAGIC = [0x25, 0x50, 0x44, 0x46, 0x2d]; // %PDF-

function startsWithBytes(bytes: Uint8Array, prefix: number[]): boolean {
  if (bytes.length < prefix.length) return false;
  for (let i = 0; i < prefix.length; i++) {
    if (bytes[i] !== prefix[i]) return false;
  }
  return true;
}

/**
 * Verifies the binary magic bytes of an uploaded buffer.
 * Never trusts file extensions or client-supplied MIME headers alone.
 */
export function verifyFileMagicBytes(
  bytes: Uint8Array,
  claimedMimeType?: string
): SignatureCheckResult {
  if (!bytes || bytes.length === 0) {
    return { valid: false, reasonCode: 'empty_file' };
  }

  if (bytes.length > MAX_FILE_SIZE_BYTES) {
    return { valid: false, reasonCode: 'file_too_large' };
  }

  let detectedMime: AllowedMimeType | undefined;

  if (startsWithBytes(bytes, PNG_MAGIC)) {
    detectedMime = 'image/png';
  } else if (startsWithBytes(bytes, JPEG_MAGIC)) {
    detectedMime = 'image/jpeg';
  } else if (startsWithBytes(bytes, PDF_MAGIC)) {
    detectedMime = 'application/pdf';
  }

  if (!detectedMime) {
    return { valid: false, reasonCode: 'unsupported_signature' };
  }

  if (
    claimedMimeType &&
    claimedMimeType !== 'application/octet-stream' &&
    claimedMimeType.toLowerCase() !== detectedMime
  ) {
    const normalizedClaim = claimedMimeType.toLowerCase();
    const isJpgAlias = normalizedClaim === 'image/jpg' && detectedMime === 'image/jpeg';
    if (!isJpgAlias) {
      return { valid: false, reasonCode: 'mime_mismatch' };
    }
  }

  return {
    valid: true,
    detectedMime,
  };
}

/**
 * Sanitizes an untrusted upload filename for safe UI display without path or control characters.
 */
export function sanitizeFileName(rawName: string | undefined, index: number): string {
  if (!rawName || typeof rawName !== 'string') {
    return `document-${index + 1}`;
  }
  const base = rawName.split(/[/\\]/).pop() || `document-${index + 1}`;
  const cleaned = base.replace(/[^\w.\- ()\u0900-\u097F\u0C80-\u0CFF]/g, '_').trim();
  return (cleaned || `document-${index + 1}`).slice(0, 80);
}

/**
 * Detects duplicate files having the exact same normalized name and byte size.
 */
export function isDuplicateFile(
  candidate: { name: string; size: number },
  existing: ReadonlyArray<{ name: string; size: number }>
): boolean {
  const normName = candidate.name.trim().toLowerCase();
  return existing.some(
    (item) => item.name.trim().toLowerCase() === normName && item.size === candidate.size
  );
}
