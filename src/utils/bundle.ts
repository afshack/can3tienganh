import {
  LOCAL_LEXICON_BUNDLE_CANDIDATES,
  REMOTE_LEXICON_BUNDLE_URL,
} from '../config';
import type { LexicalItem } from '../types';
import { autoEnrich, parseJsonString } from './importer';

export interface LoadedBundleResult {
  items: LexicalItem[];
  source: 'local' | 'remote';
  url: string;
}

/**
 * Deduplicates bundle items strictly by lowercase term (preserving distinct terms
 * with auto-incremented V2001+ IDs on STT collision) and runs autoEnrich.
 */
function normalizeAndEnrichBundle(rawItems: LexicalItem[]): LexicalItem[] {
  const seenTerm = new Map<string, number>();
  const usedIds = new Set<string>();
  const usedStts = new Set<number>();
  let maxStt = rawItems.reduce((acc, item) => Math.max(acc, item.stt), 0);
  const deduped: LexicalItem[] = [];

  for (const item of rawItems) {
    const normTerm = item.term.trim().toLowerCase();
    if (!normTerm) continue;

    const existingIdx = seenTerm.get(normTerm);
    if (existingIdx !== undefined) {
      const prev = deduped[existingIdx];
      deduped[existingIdx] = {
        ...prev,
        ...(prev.ipa || item.ipa ? { ipa: prev.ipa || item.ipa } : {}),
        ...(prev.example_vi || item.example_vi
          ? { example_vi: prev.example_vi || item.example_vi }
          : {}),
        ...(prev.physics_example_vi || item.physics_example_vi
          ? {
              physics_example_vi:
                prev.physics_example_vi || item.physics_example_vi,
            }
          : {}),
        ...(prev.isCustom || item.isCustom ? { isCustom: true } : {}),
        accepted_forms: Array.from(
          new Set([...prev.accepted_forms, ...item.accepted_forms]),
        ),
        synonyms: Array.from(new Set([...prev.synonyms, ...item.synonyms])),
        antonyms: Array.from(new Set([...prev.antonyms, ...item.antonyms])),
        ex1: prev.ex1 || item.ex1,
        ex2: prev.ex2 || item.ex2,
        trap: prev.trap || item.trap,
        confusion_set_ids: Array.from(
          new Set([...prev.confusion_set_ids, ...item.confusion_set_ids]),
        ),
      };
      continue;
    }

    let finalStt = item.stt;
    let finalId = item.item_id;
    if (usedStts.has(finalStt) || usedIds.has(finalId)) {
      let nextNum = Math.max(maxStt + 1, finalStt + 1);
      while (
        usedStts.has(nextNum) ||
        usedIds.has(`V${String(nextNum).padStart(4, '0')}`)
      ) {
        nextNum++;
      }
      finalStt = nextNum;
      finalId = `V${String(nextNum).padStart(4, '0')}`;
    }

    usedStts.add(finalStt);
    usedIds.add(finalId);
    if (finalStt > maxStt) maxStt = finalStt;

    const idx = deduped.length;
    deduped.push({
      ...item,
      stt: finalStt,
      item_id: finalId,
    });
    seenTerm.set(normTerm, idx);
  }

  deduped.sort((a, b) => a.stt - b.stt);
  return autoEnrich(deduped);
}

async function tryFetchBundleUrl(
  url: string,
  options: { requireJsonContentType: boolean },
): Promise<LexicalItem[] | null> {
  try {
    const response = await fetch(url, {
      cache: 'no-cache',
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) return null;

    const contentType = (
      response.headers.get('content-type') || ''
    ).toLowerCase();
    // Reject SPA HTML fallback responses returned with HTTP 200
    if (contentType.includes('text/html')) return null;
    if (options.requireJsonContentType && !contentType.includes('json')) {
      return null;
    }

    const text = (await response.text()).trim();
    if (!text || text.startsWith('<')) return null;

    const parsed = parseJsonString(text);
    if (parsed.length === 0) return null;

    return normalizeAndEnrichBundle(parsed);
  } catch {
    return null;
  }
}

/**
 * Attempts to fetch the default lexicon bundle:
 * 1. Tries LOCAL_LEXICON_BUNDLE_CANDIDATES (`${BASE_URL}data/lexicon_bundle.json`,
 *    `./data/lexicon_bundle.json`, `/data/lexicon_bundle.json`) in order, strictly
 *    requiring a JSON Content-Type header.
 * 2. If absent and REMOTE_LEXICON_BUNDLE_URL is configured, tries the remote URL.
 * Returns null silently if neither source exists or contains valid LexicalItem[].
 */
export async function fetchDefaultLexiconBundle(): Promise<LoadedBundleResult | null> {
  for (const rawPath of LOCAL_LEXICON_BUNDLE_CANDIDATES) {
    const localPath = rawPath.trim();
    if (!localPath) continue;
    const localItems = await tryFetchBundleUrl(localPath, {
      requireJsonContentType: true,
    });
    if (localItems && localItems.length > 0) {
      return {
        items: localItems,
        source: 'local',
        url: localPath,
      };
    }
  }

  const remoteUrl = REMOTE_LEXICON_BUNDLE_URL.trim();
  if (remoteUrl) {
    const remoteItems = await tryFetchBundleUrl(remoteUrl, {
      requireJsonContentType: false,
    });
    if (remoteItems && remoteItems.length > 0) {
      return {
        items: remoteItems,
        source: 'remote',
        url: remoteUrl,
      };
    }
  }

  return null;
}

/**
 * Triggers a browser download for `lexicon_bundle.json`.
 */
export function triggerJsonDownload(jsonContent: string, fileName: string): void {
  const blob = new Blob([jsonContent], {
    type: 'application/json;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
