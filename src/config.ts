/**
 * Default Lexicon Bundle configuration for Căn 3 Study Group.
 *
 * - Place the exported `lexicon_bundle.json` file at `public/data/lexicon_bundle.json`
 *   so new users automatically receive the full 2,000-word offline deck on first launch.
 * - Optionally paste a direct Raw JSON URL (e.g. GitHub Raw / CDN) into
 *   `REMOTE_LEXICON_BUNDLE_URL` as an automatic fallback when the local file is absent.
 */
const NORMALIZED_BASE_URL = (import.meta.env.BASE_URL || '/').replace(
  /\/?$/,
  '/',
);

export const LOCAL_LEXICON_BUNDLE_PATH = `${NORMALIZED_BASE_URL}data/lexicon_bundle.json`;

export const LOCAL_LEXICON_BUNDLE_CANDIDATES: readonly string[] = Array.from(
  new Set([
    `${NORMALIZED_BASE_URL}data/lexicon_bundle.json`,
    './data/lexicon_bundle.json',
    '/data/lexicon_bundle.json',
  ]),
);

export const REMOTE_LEXICON_BUNDLE_URL = '';

/**
 * Cloud Sync configuration (Pure Firebase Auth & Realtime Database REST API).
 *
 * Paste your Firebase Web API Key and Realtime Database URL from Firebase Console below.
 * Leave empty to run 100% offline with IndexedDB (zero errors).
 */
export const FIREBASE_API_KEY = 'AIzaSyChFp9aF9_Jy7l2o1BIwWEvqR6jHaN-j-A';
export const FIREBASE_DB_URL =
  'https://can3-study-group-default-rtdb.asia-southeast1.firebasedatabase.app';

export function getNormalizedFirebaseDbUrl(): string {
  const trimmed = FIREBASE_DB_URL.trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return '';
    return `${parsed.origin}${parsed.pathname}`.replace(/\/+$/, '');
  } catch {
    return '';
  }
}

export function isCloudSyncConfigured(): boolean {
  return (
    FIREBASE_API_KEY.trim().length > 0 &&
    getNormalizedFirebaseDbUrl().length > 0
  );
}

