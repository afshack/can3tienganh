import type { LexicalItem } from '../types';

const AI_CACHE_STORAGE_KEY = 'can3_ai_tutor_cache_v1';
const AI_CACHE_MAX_ENTRIES = 200;
const AI_COMPARE_CACHE_STORAGE_KEY = 'can3_ai_compare_cache_v1';
const AI_COMPARE_CACHE_MAX_ENTRIES = 150;
const AI_MNEMONIC_CACHE_STORAGE_KEY = 'can3_ai_mnemonic_cache_v1';
const AI_MNEMONIC_CACHE_MAX_ENTRIES = 150;
const AI_SENTENCE_CACHE_STORAGE_KEY = 'can3_ai_sentence_cache_v1';
const AI_SENTENCE_CACHE_MAX_ENTRIES = 120;

const AI_FETCH_TIMEOUT_MS = 50000;
const DIRECT_GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions';
const DIRECT_GROQ_MODELS = ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant'] as const;
const DIRECT_GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';
const DIRECT_GEMINI_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-helium',
] as const;

const CLIENT_API_KEY_STORAGE_CANDIDATES = [
  'can3_ai_api_keys',
  'can3_ai_api_key',
  'can3_groq_api_key',
  'can3_gemini_api_key',
  'groq_api_key',
  'gemini_api_key',
  'ai_api_key',
] as const;

const MSG_503 =
  'Máy chủ Gemini đang quá tải (503). Vui lòng thử lại sau ít giây hoặc cấu hình thêm API Key Groq (gsk_...).';
const MSG_429 =
  'API Key đã hết hạn mức tạm thời (429). Vui lòng đợi 1 phút hoặc thêm key dự phòng.';
const MSG_STATIC_NO_KEY =
  'Thiếu API Key cho bản web tĩnh (404). Hãy cấu hình backend /api/ai hoặc khóa API (Groq gsk_... / Gemini).';
const MSG_TIMEOUT =
  'Gia sư AI phản hồi quá thời gian (Timeout 25 giây). Vui lòng thử lại.';

const DIRECT_SYSTEM_PROMPT =
  'Chuyên gia Tiếng Anh học thuật Oxford/Cambridge & THPT GDPT 2018 (B1–C2). ' +
  'Dịch sát ngữ cảnh trước (không dịch word-by-word); nêu chuẩn IPA, từ loại, giới từ/collocation bản xứ và bẫy nhầm lẫn thi THPT. ' +
  'Đi thẳng vào trọng tâm, câu ngắn gọn, không chào hỏi rào đón.';

// Sticky session flag when deployed on static hosting (e.g. Netlify) without /api/ai
let isStaticHost = false;

export type AiLookupMode = 'quick' | 'detail' | 'family' | 'exam';

export type AiConnectionStatusKind = 'ready' | 'unconfigured';

export interface AiVocabContext {
  contextSentence?: string;
  cefr?: string;
  wordGroup?: string;
  confusionWords?: string[];
  fsrsLapses?: number;
  physicsTag?: string;
}

export interface AiQuickStructured {
  ipa: string;
  pos: string;
  cefr: string;
  contextMeaning: string;
  commonMeanings: string[];
}

export interface AiLookupResult {
  text: string;
  mode: AiLookupMode;
  content: string;
  quick?: AiQuickStructured;
  model: string;
  fromCache: boolean;
  timestamp: number;
}

export interface AiChatMessage {
  role: 'user' | 'assistant';
  text: string;
}

export interface AiLookupEventDetail {
  text: string;
  contextSentence?: string;
  mode?: AiLookupMode;
  autoOpen?: boolean;
}

export const AI_LOOKUP_EVENT_NAME = 'can3:open-ai-lookup';
export const PIN_MNEMONIC_EVENT_NAME = 'can3:pin-custom-mnemonic';
export const OPEN_SENTENCE_UPGRADE_EVENT_NAME = 'can3:open-sentence-upgrade';
export const OPEN_MICRO_READING_EVENT_NAME = 'can3:open-micro-reading';

export interface PinMnemonicEventDetail {
  itemId: string;
  customMnemonic: string;
}

export interface SentenceUpgradeTarget {
  itemId?: string;
  term: string;
  ipa?: string;
  pos?: string;
  cefr?: string;
  meaning?: string;
}

export interface MicroReadingWrongWordsTarget {
  itemIds: string[];
  autoGenerate?: boolean;
}

export function dispatchAiLookup(detail: AiLookupEventDetail): void {
  if (typeof window === 'undefined') return;
  const cleaned = detail.text.trim().replace(/\s+/g, ' ');
  if (!cleaned) return;
  window.dispatchEvent(
    new CustomEvent<AiLookupEventDetail>(AI_LOOKUP_EVENT_NAME, {
      detail: {
        ...detail,
        text: cleaned,
        autoOpen: detail.autoOpen ?? true,
      },
    }),
  );
}

export function dispatchPinMnemonic(
  itemId: string,
  customMnemonic: string,
): void {
  if (typeof window === 'undefined' || !itemId) return;
  window.dispatchEvent(
    new CustomEvent<PinMnemonicEventDetail>(PIN_MNEMONIC_EVENT_NAME, {
      detail: { itemId, customMnemonic: customMnemonic.trim() },
    }),
  );
}

export function dispatchSentenceUpgrade(target: SentenceUpgradeTarget): void {
  if (typeof window === 'undefined') return;
  const term = target.term.trim().replace(/\s+/g, ' ');
  if (!term) return;
  window.dispatchEvent(
    new CustomEvent<SentenceUpgradeTarget>(OPEN_SENTENCE_UPGRADE_EVENT_NAME, {
      detail: { ...target, term },
    }),
  );
}

export function dispatchMicroReadingFromWrongWords(
  target: MicroReadingWrongWordsTarget,
): void {
  if (typeof window === 'undefined') return;
  const uniqueIds = Array.from(
    new Set(target.itemIds.map((id) => id.trim()).filter(Boolean)),
  );
  if (uniqueIds.length === 0) return;
  window.dispatchEvent(
    new CustomEvent<MicroReadingWrongWordsTarget>(
      OPEN_MICRO_READING_EVENT_NAME,
      {
        detail: {
          itemIds: uniqueIds,
          autoGenerate: target.autoGenerate ?? true,
        },
      },
    ),
  );
}

export class AiTutorError extends Error {
  readonly code:
    | 'NO_API_KEY'
    | 'INVALID_KEY'
    | 'RATE_LIMIT'
    | 'NETWORK'
    | 'MODEL_ERROR'
    | 'UNKNOWN';
  readonly httpStatus?: number;

  constructor(code: AiTutorError['code'], message: string, httpStatus?: number) {
    super(message);
    this.name = 'AiTutorError';
    this.code = code;
    this.httpStatus = httpStatus;
  }
}

// ---------------- Client API Key Reader & Direct Browser Fallback ----------------

interface ClientKeyPool {
  rawHeader: string;
  groqKeys: string[];
  geminiKeys: string[];
  hasAnyKey: boolean;
}

function readClientKeyPool(): ClientKeyPool {
  const groqSet = new Set<string>();
  const geminiSet = new Set<string>();
  const rawChunks: string[] = [];

  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      for (const storageKey of CLIENT_API_KEY_STORAGE_CANDIDATES) {
        const val = window.localStorage.getItem(storageKey);
        if (!val || !val.trim()) continue;
        for (const piece of val.split(/[,;\r\n]+/)) {
          const cleaned = piece.trim();
          if (cleaned.length < 10 || cleaned.length > 256) continue;
          rawChunks.push(cleaned);
          if (cleaned.startsWith('gsk_')) groqSet.add(cleaned);
          else geminiSet.add(cleaned);
        }
      }
    }
  } catch {
    // Ignore storage access errors
  }

  return {
    rawHeader: Array.from(new Set(rawChunks)).join(','),
    groqKeys: Array.from(groqSet),
    geminiKeys: Array.from(geminiSet),
    hasAnyKey: groqSet.size > 0 || geminiSet.size > 0,
  };
}

function buildProxyHeaders(extra?: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(extra ?? {}),
  };
  const keys = readClientKeyPool();
  if (keys.rawHeader) {
    headers['x-ai-api-key'] = keys.rawHeader;
  }
  return headers;
}

function safeParseJson<T = Record<string, unknown>>(rawText: string): T | null {
  if (!rawText || typeof rawText !== 'string') return null;
  const cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    const parsed = JSON.parse(cleaned) as unknown;
    if (parsed && typeof parsed === 'object') return parsed as T;
  } catch {
    // Try extracting outermost {...}
  }
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start >= 0 && end > start) {
    try {
      const sliced = JSON.parse(cleaned.slice(start, end + 1)) as unknown;
      if (sliced && typeof sliced === 'object') return sliced as T;
    } catch {
      return null;
    }
  }
  return null;
}

function formatFriendlyErrorMessage(status: number, fallbackMessage?: string): string {
  const cleaned = fallbackMessage?.trim() ?? '';
  if (cleaned) {
    return cleaned.includes(String(status)) ? cleaned : `${cleaned} (HTTP ${status})`;
  }
  if (status === 503) return MSG_503;
  if (status === 429) return MSG_429;
  if (status === 404) return MSG_STATIC_NO_KEY;
  if (status === 504) return MSG_TIMEOUT;
  return `Lỗi kết nối Gia sư AI (HTTP ${status}). Vui lòng thử lại.`;
}

function shouldTriggerDirectFallback(status: number): boolean {
  return status === 404 || status === 502 || status === 503 || status === 504;
}

async function callDirectGroq(params: {
  apiKey: string;
  model: string;
  prompt: string;
  systemPrompt?: string;
  messages?: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>;
  temperature?: number;
  maxTokens?: number;
  expectJson?: boolean;
  signal?: AbortSignal;
}): Promise<string> {
  const messages =
    params.messages ??
    [
      { role: 'system' as const, content: params.systemPrompt ?? DIRECT_SYSTEM_PROMPT },
      { role: 'user' as const, content: params.prompt },
    ];
  if (
    params.expectJson &&
    !messages.some((m) => m.content.toLowerCase().includes('json'))
  ) {
    messages.push({ role: 'system', content: 'Respond strictly with a valid JSON object.' });
  }

  const payload: Record<string, unknown> = {
    model: params.model,
    messages,
    temperature: typeof params.temperature === 'number' ? params.temperature : 0.2,
    max_tokens: typeof params.maxTokens === 'number' ? params.maxTokens : 650,
  };
  if (params.expectJson) {
    payload.response_format = { type: 'json_object' };
  }

  const res = await fetchWithTimeout(
    DIRECT_GROQ_URL,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${params.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
      signal: params.signal,
    },
    AI_FETCH_TIMEOUT_MS,
  );

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw Object.assign(new Error(`Groq HTTP ${res.status}: ${errText.slice(0, 160)}`), {
      status: res.status,
    });
  }

  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = data.choices?.[0]?.message?.content;
  return typeof content === 'string' ? content.trim() : '';
}

async function callDirectGemini(params: {
  apiKey: string;
  model: string;
  prompt: string;
  systemPrompt?: string;
  contents?: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }>;
  temperature?: number;
  maxTokens?: number;
  expectJson?: boolean;
  signal?: AbortSignal;
}): Promise<string> {
  const generationConfig: Record<string, unknown> = {
    maxOutputTokens: typeof params.maxTokens === 'number' ? params.maxTokens : 950,
  };
  if (!/^gemini-(4-|helium)/.test(params.model)) {
    generationConfig.temperature =
      typeof params.temperature === 'number' ? params.temperature : 0.2;
  }
  if (params.expectJson) {
    generationConfig.responseMimeType = 'application/json';
  }

  const body: Record<string, unknown> = {
    contents: params.contents ?? [{ role: 'user', parts: [{ text: params.prompt }] }],
    systemInstruction: { parts: [{ text: params.systemPrompt ?? DIRECT_SYSTEM_PROMPT }] },
    generationConfig,
  };

  const url = `${DIRECT_GEMINI_BASE}/${encodeURIComponent(params.model)}:generateContent?key=${encodeURIComponent(params.apiKey)}`;
  const res = await fetchWithTimeout(
    url,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: params.signal,
    },
    AI_FETCH_TIMEOUT_MS,
  );

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw Object.assign(new Error(`Gemini HTTP ${res.status}: ${errText.slice(0, 160)}`), {
      status: res.status,
    });
  }

  const data = (await res.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string; thought?: boolean }> };
    }>;
  };
  const parts = data.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts)) return '';
  return parts
    .filter((p) => p && !p.thought && typeof p.text === 'string')
    .map((p) => p.text as string)
    .join('')
    .trim();
}

async function runDirectBrowserCompletion(params: {
  prompt: string;
  messages?: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>;
  geminiContents?: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }>;
  temperature?: number;
  maxTokens?: number;
  expectJson?: boolean;
  signal?: AbortSignal;
}): Promise<{ text: string; model: string }> {
  const keys = readClientKeyPool();
  if (!keys.hasAnyKey) {
    throw new AiTutorError('NO_API_KEY', MSG_STATIC_NO_KEY);
  }

  let saw429 = false;
  let saw503 = false;
  let sawAuth = false;

  const trackErr = (err: unknown) => {
    const status =
      err && typeof err === 'object' && 'status' in err
        ? Number((err as { status?: unknown }).status)
        : NaN;
    if (status === 429) saw429 = true;
    else if (status === 503) saw503 = true;
    else if (status === 401 || status === 403) sawAuth = true;
  };

  // Groq direct first (fastest ~1s, immune to Google 503)
  for (const apiKey of keys.groqKeys) {
    for (const model of DIRECT_GROQ_MODELS) {
      if (params.signal?.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }
      try {
        const text = await callDirectGroq({
          apiKey,
          model,
          prompt: params.prompt,
          messages: params.messages,
          temperature: params.temperature,
          maxTokens: params.maxTokens,
          expectJson: params.expectJson,
          signal: params.signal,
        });
        if (text) return { text, model };
      } catch (err) {
        if (params.signal?.aborted) throw err;
        trackErr(err);
      }
    }
  }

  // Gemini direct fallback
  for (const apiKey of keys.geminiKeys) {
    for (const model of DIRECT_GEMINI_MODELS) {
      if (params.signal?.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }
      try {
        const text = await callDirectGemini({
          apiKey,
          model,
          prompt: params.prompt,
          contents: params.geminiContents,
          temperature: params.temperature,
          maxTokens: params.maxTokens,
          expectJson: params.expectJson,
          signal: params.signal,
        });
        if (text) return { text, model };
      } catch (err) {
        if (params.signal?.aborted) throw err;
        trackErr(err);
      }
    }
  }

  if (saw503) throw new AiTutorError('MODEL_ERROR', MSG_503, 503);
  if (saw429) throw new AiTutorError('RATE_LIMIT', MSG_429, 429);
  if (sawAuth) {
    throw new AiTutorError(
      'INVALID_KEY',
      'Khóa API không hợp lệ hoặc thiếu quyền (403). Vui lòng kiểm tra lại.',
      403,
    );
  }
  throw new AiTutorError('NETWORK', MSG_503, 503);
}

// ---------------- Key Normalization, Mini-RAG Sanitizer & In-flight Dedup ----------------

export function normalizeAiKey(text: string): string {
  const collapsed = text.trim().toLowerCase().replace(/\s+/g, ' ');
  if (!collapsed) return '';
  const stripped = collapsed.replace(
    /^[.,!?;:"'()[\]{}—–\-“”‘’]+|[.,!?;:"'()[\]{}—–\-“”‘’]+$/g,
    '',
  );
  return (stripped || collapsed).trim();
}

export function trimContextForLookup(
  contextSentence?: string,
  term?: string,
  maxLen: number = 260,
): string {
  const normalized = (contextSentence ?? '').trim().replace(/\s+/g, ' ');
  if (!normalized) return '';
  if (normalized.length <= maxLen) return normalized;

  const cleanTerm = (term ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
  const segments = normalized
    .split(/(?<=[.?!])\s+|\n+/)
    .map((s) => s.trim())
    .filter(Boolean);

  let chosen = normalized;
  if (cleanTerm) {
    const matched = segments.find((seg) => seg.toLowerCase().includes(cleanTerm));
    if (matched) chosen = matched;
  } else if (segments.length > 0) {
    chosen = segments[0];
  }

  if (chosen.length <= maxLen) return chosen;

  const safeBodyMax = Math.max(40, maxLen - 2);
  if (cleanTerm) {
    const idx = chosen.toLowerCase().indexOf(cleanTerm);
    if (idx !== -1) {
      const remaining = Math.max(0, safeBodyMax - cleanTerm.length);
      const before = Math.floor(remaining * 0.45);
      const after = remaining - before;
      let start = Math.max(0, idx - before);
      let end = Math.min(chosen.length, idx + cleanTerm.length + after);

      if (start > 0) {
        const spaceAfter = chosen.indexOf(' ', start);
        if (spaceAfter !== -1 && spaceAfter < idx) start = spaceAfter + 1;
      }
      if (end < chosen.length) {
        const spaceBefore = chosen.lastIndexOf(' ', end);
        if (spaceBefore > idx + cleanTerm.length) end = spaceBefore;
      }

      return `${start > 0 ? '…' : ''}${chosen.slice(start, end).trim()}${end < chosen.length ? '…' : ''}`;
    }
  }

  return `${chosen.slice(0, maxLen - 1).trimEnd()}…`;
}

function buildContextKeySuffix(contextSentence?: string): string {
  if (!contextSentence) return '';
  const norm = normalizeAiKey(contextSentence).slice(0, 100);
  return norm ? `::ctx::${norm}` : '';
}

function sanitizeVocabContext(
  ctx?: AiVocabContext,
  fallbackSentence?: string,
  focusTerm?: string,
): AiVocabContext | undefined {
  const rawSentence = ctx?.contextSentence ?? fallbackSentence ?? '';
  const contextSentence = trimContextForLookup(rawSentence, focusTerm, 260);

  const cefr = ctx?.cefr?.trim().slice(0, 20) ?? '';
  const wordGroup = ctx?.wordGroup?.trim().slice(0, 40) ?? '';
  const physicsTag = ctx?.physicsTag?.trim().slice(0, 40) ?? '';

  const confusionWords = Array.isArray(ctx?.confusionWords)
    ? Array.from(
        new Set(
          ctx.confusionWords
            .filter((w): w is string => typeof w === 'string')
            .map((w) => w.trim().replace(/\s+/g, ' ').slice(0, 80))
            .filter(Boolean),
        ),
      ).slice(0, 4)
    : [];

  const fsrsLapses =
    typeof ctx?.fsrsLapses === 'number' && Number.isFinite(ctx.fsrsLapses)
      ? Math.max(0, Math.trunc(ctx.fsrsLapses))
      : undefined;

  const cleaned: AiVocabContext = {};
  if (contextSentence) cleaned.contextSentence = contextSentence;
  if (cefr) cleaned.cefr = cefr;
  if (wordGroup) cleaned.wordGroup = wordGroup;
  if (confusionWords.length > 0) cleaned.confusionWords = confusionWords;
  if (fsrsLapses !== undefined && fsrsLapses > 0) cleaned.fsrsLapses = fsrsLapses;
  if (physicsTag && physicsTag !== 'NONE') cleaned.physicsTag = physicsTag;

  return Object.keys(cleaned).length > 0 ? cleaned : undefined;
}

const inFlightRequests = new Map<string, Promise<unknown>>();

function runDeduped<T>(key: string, factory: () => Promise<T>): Promise<T> {
  const existing = inFlightRequests.get(key);
  if (existing) {
    return existing as Promise<T>;
  }
  const promise = factory().finally(() => {
    if (inFlightRequests.get(key) === promise) {
      inFlightRequests.delete(key);
    }
  });
  inFlightRequests.set(key, promise);
  return promise;
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number = AI_FETCH_TIMEOUT_MS,
): Promise<Response> {
  const controller = new AbortController();
  let didTimeout = false;

  const timeoutId = globalThis.setTimeout(() => {
    didTimeout = true;
    controller.abort();
  }, timeoutMs);

  const externalSignal = init.signal;
  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      globalThis.clearTimeout(timeoutId);
      throw new DOMException('Aborted', 'AbortError');
    }
    externalSignal.addEventListener('abort', onExternalAbort, { once: true });
  }

  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (err) {
    if (didTimeout) {
      throw new AiTutorError('NETWORK', MSG_TIMEOUT, 504);
    }
    throw err;
  } finally {
    globalThis.clearTimeout(timeoutId);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }
}

// ---------------- Local LRU Cache ----------------

interface CachedLookupEntry {
  cacheKey: string;
  text: string;
  mode: AiLookupMode;
  content: string;
  quick?: AiQuickStructured;
  model: string;
  timestamp: number;
}

function makeCacheKey(
  text: string,
  mode: AiLookupMode,
  contextSentence?: string,
): string {
  return `${mode}::${normalizeAiKey(text)}${buildContextKeySuffix(contextSentence)}`;
}

function readCacheEntries(): CachedLookupEntry[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return [];
    const raw = window.localStorage.getItem(AI_CACHE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as CachedLookupEntry[]) : [];
  } catch {
    return [];
  }
}

function writeCacheEntries(entries: CachedLookupEntry[]): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(
      AI_CACHE_STORAGE_KEY,
      JSON.stringify(entries.slice(0, AI_CACHE_MAX_ENTRIES)),
    );
  } catch {
    // Ignore storage quota errors
  }
}

function isValidCachedText(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed) return false;
  if (/^Không thể (tra cứu|gửi câu hỏi|tạo|so sánh)/i.test(trimmed)) return false;
  if (trimmed.includes('(HTTP 200)')) return false;
  return true;
}

export function getCachedAiLookup(
  text: string,
  mode: AiLookupMode,
  contextSentence?: string,
): AiLookupResult | null {
  const key = makeCacheKey(text, mode, contextSentence);
  const entries = readCacheEntries();
  const idx = entries.findIndex((e) => e.cacheKey === key);
  if (idx === -1) return null;

  const entry = entries[idx];
  if (!isValidCachedText(entry.content)) {
    writeCacheEntries(entries.filter((_, i) => i !== idx));
    return null;
  }

  if (idx > 0) {
    writeCacheEntries([entry, ...entries.slice(0, idx), ...entries.slice(idx + 1)]);
  }

  return {
    text: entry.text,
    mode: entry.mode,
    content: entry.content,
    quick: entry.quick,
    model: entry.model,
    fromCache: true,
    timestamp: entry.timestamp,
  };
}

function saveCachedAiLookup(entry: CachedLookupEntry): void {
  if (!isValidCachedText(entry.content)) return;
  const entries = readCacheEntries().filter(
    (item) => item.cacheKey !== entry.cacheKey && isValidCachedText(item.content),
  );
  entries.unshift({ ...entry, content: entry.content.trim() });
  writeCacheEntries(entries.slice(0, AI_CACHE_MAX_ENTRIES));
}

// ---------------- Proxy Helpers & Direct Prompt Builders ----------------

interface ApiErrorPayload {
  code?: string;
  message?: string;
  finishReason?: string;
  blockReason?: string;
}

function normalizeErrorCode(code: unknown): AiTutorError['code'] {
  if (
    code === 'NO_API_KEY' ||
    code === 'INVALID_KEY' ||
    code === 'RATE_LIMIT' ||
    code === 'NETWORK' ||
    code === 'MODEL_ERROR'
  ) {
    return code;
  }
  return 'UNKNOWN';
}

function isHtmlPayload(res: Response, rawText: string): boolean {
  const contentType = (res.headers.get('content-type') ?? '').toLowerCase();
  if (contentType.includes('text/html')) return true;
  return /^\s*<!doctype\s+html|^\s*<html[\s>]/i.test(rawText);
}

async function parseServerJsonResponse<T extends ApiErrorPayload>(
  res: Response,
  actionLabel: string,
): Promise<{ data?: T; isStaticHtml?: boolean }> {
  const rawText = await res.text();
  if (isHtmlPayload(res, rawText)) {
    isStaticHost = true;
    return { isStaticHtml: true };
  }
  if (!rawText.trim()) {
    throw new AiTutorError(
      'MODEL_ERROR',
      formatFriendlyErrorMessage(res.status, `${actionLabel}: Phản hồi rỗng.`),
    );
  }
  try {
    const parsed = JSON.parse(rawText);
    if (!parsed || typeof parsed !== 'object') {
      throw new Error('Not an object');
    }
    return { data: parsed as T };
  } catch {
    throw new AiTutorError(
      'MODEL_ERROR',
      formatFriendlyErrorMessage(res.status, `${actionLabel}: Dữ liệu JSON chưa hợp lệ.`),
    );
  }
}

function buildDetailedApiErrorMessage(
  data: ApiErrorPayload,
  actionLabel: string,
  status: number,
): string {
  const baseMessage = typeof data.message === 'string' ? data.message.trim() : '';
  if (baseMessage) {
    if (status >= 400 && !baseMessage.includes(String(status))) {
      return `${baseMessage} (HTTP ${status})`;
    }
    return baseMessage;
  }
  if (status === 503) return MSG_503;
  if (status === 429) return MSG_429;
  if (status === 404) return MSG_STATIC_NO_KEY;
  if (status === 504) return MSG_TIMEOUT;
  if (status === 200) return `${actionLabel}: Gia sư AI trả về nội dung rỗng. Vui lòng thử lại.`;
  return `${actionLabel} (HTTP ${status}).`;
}

function buildDirectLookupPrompt(
  text: string,
  mode: AiLookupMode,
  contextSentence?: string,
): string {
  const ctx = contextSentence?.trim() ? `\nNgữ cảnh: "${contextSentence.trim()}"` : '';
  switch (mode) {
    case 'quick':
      return (
        `Tra nhanh "${text}".${ctx}\n` +
        `Chỉ trả JSON hợp lệ: {"ipa":"/…/","pos":"n|v|adj|adv|phrasal verb|idiom|collocation","cefr":"A2|B1|B2|C1|C2","contextMeaning":"nghĩa Việt sát ngữ cảnh","commonMeanings":["collocation/bẫy/nghĩa phụ 1","dòng 2"]}`
      );
    case 'detail':
      return (
        `Phân tích "${text}".${ctx}\n` +
        `**1. Nghĩa ngữ cảnh, Từ loại & IPA**\n**2. Collocation & Cảnh báo bẫy**\n**3. Đồng nghĩa – Trái nghĩa**\n**4. 1–2 ví dụ ngắn + dịch Việt**`
      );
    case 'family':
      return (
        `Họ từ & Collocation cho "${text}".${ctx}\n` +
        `**1. Word Family** (n / v / adj / adv chuẩn)\n**2. Giới từ & Collocation ăn điểm thi** (4–5 cụm kèm nghĩa ngắn).`
      );
    case 'exam':
      return (
        `Phân tích bẫy thi THPT GDPT 2018 cho "${text}".${ctx}\n` +
        `**1. CEFR & Tần suất ra thi**\n**2. Từ dễ nhầm (Confusion Set)**\n**3. Bẫy ngữ pháp & Giới từ**\n**4. Mẹo chốt nhanh phòng thi**.`
      );
  }
}

function parseDirectQuick(rawText: string): { quick?: AiQuickStructured; content: string } {
  const parsed = safeParseJson<Partial<AiQuickStructured>>(rawText);
  if (parsed) {
    const ipa = typeof parsed.ipa === 'string' ? parsed.ipa.trim() : '';
    const pos = typeof parsed.pos === 'string' ? parsed.pos.trim() : '';
    const rawCefr = typeof parsed.cefr === 'string' ? parsed.cefr.trim().toUpperCase() : '';
    const cefrMatch = rawCefr.match(/\b(A1|A2|B1|B2|C1|C2)\b/);
    const cefr = cefrMatch ? cefrMatch[1] : rawCefr.slice(0, 6);
    const contextMeaning =
      typeof parsed.contextMeaning === 'string' ? parsed.contextMeaning.trim() : '';
    const commonMeanings = Array.isArray(parsed.commonMeanings)
      ? parsed.commonMeanings
          .filter((m): m is string => typeof m === 'string' && m.trim().length > 0)
          .map((m) => m.trim())
          .slice(0, 4)
      : [];
    if (contextMeaning || commonMeanings.length > 0) {
      const quick: AiQuickStructured = {
        ipa: ipa || '—',
        pos: pos || 'phrase',
        cefr: cefr || 'B2',
        contextMeaning: contextMeaning || commonMeanings[0] || '',
        commonMeanings,
      };
      return {
        quick,
        content: [
          `${quick.ipa} (${quick.pos}) [${quick.cefr}]`,
          `Nghĩa sát ngữ cảnh: ${quick.contextMeaning}`,
          ...quick.commonMeanings.map((m) => `- ${m}`),
        ].join('\n'),
      };
    }
  }
  return { content: rawText.trim() };
}

function buildDirectCardFromJson(rawText: string, fallbackTerm: string): LexicalItem {
  const parsed = safeParseJson<Record<string, unknown>>(rawText);
  if (!parsed) throw new AiTutorError('MODEL_ERROR', 'Thẻ từ AI chưa đúng định dạng JSON.');

  const term =
    typeof parsed.term === 'string' && parsed.term.trim() ? parsed.term.trim() : fallbackTerm;
  const meaningCore =
    typeof parsed.meaning_vi === 'string' && parsed.meaning_vi.trim()
      ? parsed.meaning_vi.trim()
      : '';
  if (!meaningCore) throw new AiTutorError('MODEL_ERROR', 'AI chưa trả về nghĩa tiếng Việt.');

  const toArr = (v: unknown, lim: number): string[] =>
    Array.isArray(v)
      ? v.filter((x): x is string => typeof x === 'string' && x.trim().length > 0).map((x) => x.trim()).slice(0, lim)
      : [];

  const rawGroup = typeof parsed.group === 'string' ? parsed.group.trim().toUpperCase() : '';
  const group: LexicalItem['group'] =
    rawGroup === 'COLLOCATION' ||
    rawGroup === 'SINGLE_WORD' ||
    rawGroup === 'PHRASAL_VERB' ||
    rawGroup === 'IDIOM'
      ? rawGroup
      : term.includes(' ')
        ? 'COLLOCATION'
        : 'SINGLE_WORD';

  const rawCefr = typeof parsed.cefr === 'string' ? parsed.cefr.toUpperCase() : '';
  const cefr: LexicalItem['cefr'] = rawCefr.includes('C2')
    ? 'C2'
    : rawCefr.includes('C1')
      ? 'C1'
      : rawCefr.includes('B1')
        ? 'B1'
        : 'B2';

  const ex2 = typeof parsed.physics_example_en === 'string' ? parsed.physics_example_en.trim() : '';
  const rawTag = typeof parsed.physics_tag === 'string' ? parsed.physics_tag.trim() : '';
  const physicsTag: LexicalItem['physics_tag'] =
    ex2 && (rawTag === 'Nhiệt' || rawTag === 'Khí' || rawTag === 'Từ' || rawTag === 'Hạt nhân')
      ? rawTag
      : 'NONE';

  return {
    item_id: `CUSTOM_${Date.now()}`,
    stt: 2001,
    cd: 'Tự lưu AI',
    topic: 'Từ vựng lưu từ Gia sư AI',
    group,
    term,
    accepted_forms: [term],
    pos: typeof parsed.pos === 'string' && parsed.pos.trim() ? parsed.pos.trim() : 'phrase',
    cefr,
    meaning_vi_core: meaningCore,
    meaning_vi_nuance:
      typeof parsed.meaning_vi_nuance === 'string' && parsed.meaning_vi_nuance.trim()
        ? parsed.meaning_vi_nuance.trim()
        : meaningCore,
    synonyms: toArr(parsed.synonyms, 5),
    antonyms: toArr(parsed.antonyms, 4),
    ex1:
      typeof parsed.example_en === 'string' && parsed.example_en.trim()
        ? parsed.example_en.trim()
        : `We should use "${term}" properly in context.`,
    example_vi: typeof parsed.example_vi === 'string' && parsed.example_vi.trim() ? parsed.example_vi.trim() : undefined,
    physics_tag: physicsTag,
    ex2,
    physics_example_vi:
      typeof parsed.physics_example_vi === 'string' && parsed.physics_example_vi.trim()
        ? parsed.physics_example_vi.trim()
        : undefined,
    trap:
      typeof parsed.trap_note === 'string' && parsed.trap_note.trim()
        ? parsed.trap_note.trim()
        : 'Chú ý sắc thái nghĩa và giới từ chuẩn trong đề thi.',
    trap_type:
      typeof parsed.trap_type === 'string' && parsed.trap_type.trim()
        ? parsed.trap_type.trim()
        : 'AI_SAVED_TRAP',
    confusion_set_ids: [],
    ipa: typeof parsed.ipa === 'string' && parsed.ipa.trim() ? parsed.ipa.trim() : undefined,
    isCustom: true,
  };
}

// ---------------- Public API Functions ----------------

export async function inspectAiServerStatus(): Promise<{
  status: AiConnectionStatusKind;
  detail: string;
}> {
  const clientKeys = readClientKeyPool();
  if (isStaticHost && clientKeys.hasAnyKey) {
    return {
      status: 'ready',
      detail:
        clientKeys.groqKeys.length > 0
          ? 'Đã sẵn sàng gọi trực tiếp Groq từ trình duyệt (~1 giây).'
          : 'Đã sẵn sàng gọi trực tiếp Gemini từ trình duyệt.',
    };
  }

  try {
    const res = await fetchWithTimeout('/api/ai/status', {
      method: 'GET',
      cache: 'no-store',
    });
    if (!res.ok) {
      if (res.status === 404) isStaticHost = true;
      if (clientKeys.hasAnyKey) {
        return {
          status: 'ready',
          detail: 'Chế độ web tĩnh: sẽ gọi thẳng bằng API Key trong Cài đặt.',
        };
      }
      return {
        status: 'unconfigured',
        detail: res.status === 404 ? MSG_STATIC_NO_KEY : 'Chưa thể kiểm tra trạng thái máy chủ AI.',
      };
    }
    const rawText = await res.text();
    if (isHtmlPayload(res, rawText) || !rawText.trim()) {
      isStaticHost = true;
      if (clientKeys.hasAnyKey) {
        return {
          status: 'ready',
          detail: 'Chế độ web tĩnh: đã sẵn sàng gọi trực tiếp bằng API Key của bạn.',
        };
      }
      return { status: 'unconfigured', detail: MSG_STATIC_NO_KEY };
    }
    const data = JSON.parse(rawText) as { configured?: boolean };
    if (data.configured || clientKeys.hasAnyKey) {
      return {
        status: 'ready',
        detail: 'Gia sư AI đã sẵn sàng phục vụ.',
      };
    }
    return {
      status: 'unconfigured',
      detail: 'Chưa có khóa API. Vui lòng thêm key Groq (gsk_...) hoặc Gemini trong Cài đặt.',
    };
  } catch {
    if (clientKeys.hasAnyKey) {
      return {
        status: 'ready',
        detail: 'Không kết nối được server trung gian — sẽ dùng API Key trực tiếp.',
      };
    }
    return { status: 'unconfigured', detail: MSG_STATIC_NO_KEY };
  }
}

export async function lookupWithAiTutor(params: {
  text: string;
  mode: AiLookupMode;
  contextSentence?: string;
  vocabContext?: AiVocabContext;
  bypassCache?: boolean;
  signal?: AbortSignal;
}): Promise<AiLookupResult> {
  const cleanText = params.text.trim().replace(/\s+/g, ' ');
  if (!cleanText) {
    throw new AiTutorError('UNKNOWN', 'Chưa có từ hoặc cụm từ để tra cứu.');
  }

  const vocabContext = sanitizeVocabContext(
    params.vocabContext,
    params.contextSentence,
    cleanText,
  );
  const effectiveSentence = vocabContext?.contextSentence ?? '';
  const cacheKey = makeCacheKey(cleanText, params.mode, effectiveSentence);

  if (!params.bypassCache) {
    const cached = getCachedAiLookup(cleanText, params.mode, effectiveSentence);
    if (cached) return cached;
  }

  const dedupKey = `lookup::${cacheKey}::${(vocabContext?.confusionWords ?? []).join(',')}::${vocabContext?.fsrsLapses ?? 0}`;

  return runDeduped(dedupKey, async () => {
    const runDirect = async (): Promise<AiLookupResult> => {
      const prompt = buildDirectLookupPrompt(cleanText, params.mode, effectiveSentence);
      const { text, model } = await runDirectBrowserCompletion({
        prompt,
        temperature: 0.15,
        maxTokens: 700,
        expectJson: params.mode === 'quick',
        signal: params.signal,
      });
      const timestamp = Date.now();
      const parsed =
        params.mode === 'quick' ? parseDirectQuick(text) : { content: text, quick: undefined };
      saveCachedAiLookup({
        cacheKey,
        text: cleanText,
        mode: params.mode,
        content: parsed.content,
        quick: parsed.quick,
        model,
        timestamp,
      });
      return {
        text: cleanText,
        mode: params.mode,
        content: parsed.content,
        quick: parsed.quick,
        model,
        fromCache: false,
        timestamp,
      };
    };

    const clientKeys = readClientKeyPool();
    if (isStaticHost && clientKeys.groqKeys.length > 0) {
      return runDirect();
    }

    let res: Response | null = null;
    let proxyFailureStatus = 0;
    try {
      res = await fetchWithTimeout(
        '/api/ai/lookup',
        {
          method: 'POST',
          headers: buildProxyHeaders(),
          body: JSON.stringify({
            text: cleanText,
            mode: params.mode,
            contextSentence: effectiveSentence,
            ...(vocabContext ? { vocabContext } : {}),
          }),
          signal: params.signal,
        },
        AI_FETCH_TIMEOUT_MS,
      );
    } catch (err) {
      if (params.signal?.aborted || (err instanceof DOMException && err.name === 'AbortError')) {
        throw err;
      }
      if (clientKeys.hasAnyKey) {
        return runDirect();
      }
      throw err instanceof AiTutorError ? err : new AiTutorError('NETWORK', MSG_503);
    }

    if (res.status === 404) {
      isStaticHost = true;
      proxyFailureStatus = 404;
    } else if (shouldTriggerDirectFallback(res.status)) {
      proxyFailureStatus = res.status;
    }

    if (proxyFailureStatus > 0 && clientKeys.hasAnyKey) {
      return runDirect();
    }

    const parsedRes = await parseServerJsonResponse<
      ApiErrorPayload & {
        text?: string;
        mode?: AiLookupMode;
        content?: string;
        quick?: AiQuickStructured;
        model?: string;
      }
    >(res, 'Không thể tra cứu bằng Gia sư AI');

    if (parsedRes.isStaticHtml) {
      if (clientKeys.hasAnyKey) return runDirect();
      throw new AiTutorError('NO_API_KEY', MSG_STATIC_NO_KEY);
    }

    const data = parsedRes.data ?? {};
    const trimmedContent = typeof data.content === 'string' ? data.content.trim() : '';

    if (!res.ok || !trimmedContent) {
      throw new AiTutorError(
        res.status === 404
          ? 'NO_API_KEY'
          : normalizeErrorCode(data.code ?? (!trimmedContent ? 'MODEL_ERROR' : undefined)),
        buildDetailedApiErrorMessage(data, 'Không thể tra cứu bằng Gia sư AI', res.status),
        res.status,
      );
    }

    const timestamp = Date.now();
    const model = data.model ?? 'gemini-3.5-flash-lite';
    saveCachedAiLookup({
      cacheKey,
      text: cleanText,
      mode: params.mode,
      content: trimmedContent,
      quick: data.quick,
      model,
      timestamp,
    });

    return {
      text: cleanText,
      mode: params.mode,
      content: trimmedContent,
      quick: data.quick,
      model,
      fromCache: false,
      timestamp,
    };
  });
}

export async function askAiFollowUp(params: {
  text: string;
  contextSentence?: string;
  vocabContext?: AiVocabContext;
  lookupSummary?: string;
  history: readonly AiChatMessage[];
  question: string;
  signal?: AbortSignal;
}): Promise<{ answer: string; model: string }> {
  const question = params.question.trim();
  if (!question) {
    throw new AiTutorError('UNKNOWN', 'Vui lòng nhập câu hỏi ngắn.');
  }

  const cleanText = params.text.trim();
  const vocabContext = sanitizeVocabContext(
    params.vocabContext,
    params.contextSentence,
    cleanText,
  );
  const effectiveSentence = vocabContext?.contextSentence ?? '';
  const dedupKey = `chat::${normalizeAiKey(cleanText)}::${normalizeAiKey(question)}${buildContextKeySuffix(effectiveSentence)}`;

  return runDeduped(dedupKey, async () => {
    const runDirect = async () => {
      const ctxLines = [`Từ/cụm: "${cleanText}"`];
      if (effectiveSentence) ctxLines.push(`Ngữ cảnh: "${effectiveSentence}"`);
      if (params.lookupSummary) ctxLines.push(`Tóm tắt:\n${params.lookupSummary.slice(0, 600)}`);
      const messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [
        { role: 'system', content: DIRECT_SYSTEM_PROMPT },
        {
          role: 'user',
          content: `${ctxLines.join('\n')}\nTrả lời 3–5 ý gọn (in đậm **từ khóa/cấu trúc**), nêu rõ collocation/giới từ & bẫy THPT.`,
        },
        { role: 'assistant', content: 'Rõ ngữ cảnh.' },
        ...params.history.slice(-6).map((m) => ({
          role: (m.role === 'user' ? 'user' : 'assistant') as 'user' | 'assistant',
          content: m.text.slice(0, 700),
        })),
        { role: 'user', content: question },
      ];
      const geminiContents = [
        {
          role: 'user' as const,
          parts: [
            {
              text: `${ctxLines.join('\n')}\nTrả lời 3–5 ý gọn (in đậm **từ khóa/cấu trúc**), nêu rõ collocation/giới từ & bẫy THPT.`,
            },
          ],
        },
        { role: 'model' as const, parts: [{ text: 'Rõ ngữ cảnh.' }] },
        ...params.history.slice(-6).map((m) => ({
          role: (m.role === 'user' ? 'user' : 'model') as 'user' | 'model',
          parts: [{ text: m.text.slice(0, 700) }],
        })),
        { role: 'user' as const, parts: [{ text: question }] },
      ];
      const { text, model } = await runDirectBrowserCompletion({
        prompt: question,
        messages,
        geminiContents,
        temperature: 0.25,
        maxTokens: 950,
        signal: params.signal,
      });
      return { answer: text, model };
    };

    const clientKeys = readClientKeyPool();
    if (isStaticHost && clientKeys.groqKeys.length > 0) {
      return runDirect();
    }

    let res: Response;
    try {
      res = await fetchWithTimeout(
        '/api/ai/chat',
        {
          method: 'POST',
          headers: buildProxyHeaders(),
          body: JSON.stringify({
            text: cleanText,
            contextSentence: effectiveSentence,
            ...(vocabContext ? { vocabContext } : {}),
            lookupSummary: params.lookupSummary ?? '',
            history: params.history.slice(-6),
            question,
          }),
          signal: params.signal,
        },
        AI_FETCH_TIMEOUT_MS,
      );
    } catch (err) {
      if (params.signal?.aborted || (err instanceof DOMException && err.name === 'AbortError')) {
        throw err;
      }
      if (clientKeys.hasAnyKey) return runDirect();
      throw err instanceof AiTutorError ? err : new AiTutorError('NETWORK', MSG_503);
    }

    if (res.status === 404) isStaticHost = true;
    if (shouldTriggerDirectFallback(res.status) && clientKeys.hasAnyKey) {
      return runDirect();
    }

    const parsedRes = await parseServerJsonResponse<
      ApiErrorPayload & { answer?: string; model?: string }
    >(res, 'Không thể gửi câu hỏi tới Gia sư AI');

    if (parsedRes.isStaticHtml) {
      if (clientKeys.hasAnyKey) return runDirect();
      throw new AiTutorError('NO_API_KEY', MSG_STATIC_NO_KEY);
    }

    const data = parsedRes.data ?? {};
    const trimmedAnswer = typeof data.answer === 'string' ? data.answer.trim() : '';

    if (!res.ok || !trimmedAnswer) {
      throw new AiTutorError(
        res.status === 404
          ? 'NO_API_KEY'
          : normalizeErrorCode(data.code ?? (!trimmedAnswer ? 'MODEL_ERROR' : undefined)),
        buildDetailedApiErrorMessage(data, 'Không thể gửi câu hỏi tới Gia sư AI', res.status),
        res.status,
      );
    }

    return {
      answer: trimmedAnswer,
      model: data.model ?? 'gemini-3.5-flash-lite',
    };
  });
}

export async function streamAiChat(
  params: {
    text: string;
    contextSentence?: string;
    vocabContext?: AiVocabContext;
    lookupSummary?: string;
    history: readonly AiChatMessage[];
    question: string;
    signal?: AbortSignal;
  },
  onChunk: (fullTextSoFar: string) => void,
): Promise<{ answer: string; model: string; streamed: boolean }> {
  const question = params.question.trim();
  if (!question) {
    throw new AiTutorError('UNKNOWN', 'Vui lòng nhập câu hỏi ngắn.');
  }

  const cleanText = params.text.trim();
  const vocabContext = sanitizeVocabContext(
    params.vocabContext,
    params.contextSentence,
    cleanText,
  );
  const effectiveSentence = vocabContext?.contextSentence ?? '';

  const fallbackToStandardChat = async () => {
    const fallback = await askAiFollowUp({
      ...params,
      text: cleanText,
      contextSentence: effectiveSentence,
      vocabContext,
      question,
    });
    onChunk(fallback.answer);
    return { answer: fallback.answer, model: fallback.model, streamed: false };
  };

  if (isStaticHost && readClientKeyPool().groqKeys.length > 0) {
    return fallbackToStandardChat();
  }

  let emittedAny = false;
  try {
    const res = await fetchWithTimeout(
      '/api/ai/chat-stream',
      {
        method: 'POST',
        headers: buildProxyHeaders(),
        body: JSON.stringify({
          text: cleanText,
          contextSentence: effectiveSentence,
          ...(vocabContext ? { vocabContext } : {}),
          lookupSummary: params.lookupSummary ?? '',
          history: params.history.slice(-6),
          question,
        }),
        signal: params.signal,
      },
      AI_FETCH_TIMEOUT_MS,
    );

    const contentType = (res.headers.get('content-type') ?? '').toLowerCase();
    if (res.status === 404 || contentType.includes('text/html')) {
      isStaticHost = true;
    }
    if (
      !res.ok ||
      !res.body ||
      contentType.includes('text/html') ||
      contentType.includes('application/json')
    ) {
      if (params.signal?.aborted) throw new DOMException('Aborted', 'AbortError');
      return await fallbackToStandardChat();
    }

    const model = res.headers.get('x-ai-model') || 'gemini-3.5-flash-lite';
    const reader = res.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let fullText = '';

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (!value || value.byteLength === 0) continue;
        const decoded = decoder.decode(value, { stream: true });
        if (!decoded) continue;
        fullText += decoded;
        emittedAny = true;
        onChunk(fullText);
      }
      const flushed = decoder.decode();
      if (flushed) {
        fullText += flushed;
        emittedAny = true;
        onChunk(fullText);
      }
    } finally {
      reader.releaseLock();
    }

    const trimmed = fullText.trim();
    if (!trimmed) {
      if (params.signal?.aborted) throw new DOMException('Aborted', 'AbortError');
      return await fallbackToStandardChat();
    }
    return { answer: trimmed, model, streamed: true };
  } catch (err) {
    if (params.signal?.aborted || (err instanceof DOMException && err.name === 'AbortError')) {
      throw err;
    }
    if (!emittedAny) {
      return await fallbackToStandardChat();
    }
    throw err instanceof AiTutorError ? err : new AiTutorError('NETWORK', MSG_503);
  }
}

export async function testGeminiConnection(): Promise<{
  ok: boolean;
  model?: string;
  message: string;
}> {
  const clientKeys = readClientKeyPool();
  const runDirectTest = async () => {
    const { model } = await runDirectBrowserCompletion({
      prompt: 'Trả lời đúng 1 từ: OK',
      temperature: 0,
      maxTokens: 16,
    });
    return {
      ok: true,
      model,
      message: `Kết nối trực tiếp Gia sư AI thành công! (${model})`,
    };
  };

  if (isStaticHost && clientKeys.hasAnyKey) {
    try {
      return await runDirectTest();
    } catch (err) {
      return {
        ok: false,
        message: err instanceof AiTutorError ? err.message : MSG_STATIC_NO_KEY,
      };
    }
  }

  try {
    const res = await fetchWithTimeout(
      '/api/ai/test',
      {
        method: 'POST',
        headers: buildProxyHeaders(),
      },
      AI_FETCH_TIMEOUT_MS,
    );

    if (res.status === 404) isStaticHost = true;
    if (shouldTriggerDirectFallback(res.status) && clientKeys.hasAnyKey) {
      return await runDirectTest();
    }

    const parsedRes = await parseServerJsonResponse<
      ApiErrorPayload & { ok?: boolean; model?: string }
    >(res, 'Không thể kiểm tra kết nối Gia sư AI');

    if (parsedRes.isStaticHtml) {
      if (clientKeys.hasAnyKey) return await runDirectTest();
      return { ok: false, message: MSG_STATIC_NO_KEY };
    }

    const data = parsedRes.data ?? {};
    const ok = Boolean(res.ok && data.ok);
    return {
      ok,
      model: data.model,
      message: ok
        ? data.message ?? 'Kết nối Gia sư AI thành công!'
        : buildDetailedApiErrorMessage(data, 'Không thể kiểm tra kết nối Gia sư AI', res.status),
    };
  } catch (err) {
    if (clientKeys.hasAnyKey) {
      try {
        return await runDirectTest();
      } catch (directErr) {
        return {
          ok: false,
          message: directErr instanceof AiTutorError ? directErr.message : MSG_503,
        };
      }
    }
    return {
      ok: false,
      message: err instanceof AiTutorError ? err.message : MSG_STATIC_NO_KEY,
    };
  }
}

// ---------------- Feature 1: Generate Custom FSRS Vocab Card ----------------

const GENERATED_CARD_CACHE_MAX_ENTRIES = 120;
const GENERATED_CARD_CACHE_TTL_MS = 30 * 60 * 1000;

const generatedCardClientCache = new Map<
  string,
  { item: LexicalItem; model: string; timestamp: number }
>();

function getCachedGeneratedCard(
  key: string,
): { item: LexicalItem; model: string } | null {
  const entry = generatedCardClientCache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.timestamp > GENERATED_CARD_CACHE_TTL_MS) {
    generatedCardClientCache.delete(key);
    return null;
  }
  generatedCardClientCache.delete(key);
  generatedCardClientCache.set(key, entry);
  return { item: { ...entry.item, isCustom: true }, model: entry.model };
}

function setCachedGeneratedCard(
  key: string,
  value: { item: LexicalItem; model: string },
): void {
  if (generatedCardClientCache.has(key)) generatedCardClientCache.delete(key);
  while (generatedCardClientCache.size >= GENERATED_CARD_CACHE_MAX_ENTRIES) {
    const oldestKey = generatedCardClientCache.keys().next().value;
    if (oldestKey === undefined) break;
    generatedCardClientCache.delete(oldestKey);
  }
  generatedCardClientCache.set(key, {
    item: { ...value.item, isCustom: true },
    model: value.model,
    timestamp: Date.now(),
  });
}

export async function generateCustomVocabCard(params: {
  text: string;
  contextSentence?: string;
  signal?: AbortSignal;
}): Promise<{ item: LexicalItem; model: string }> {
  const cleanText = params.text.trim().replace(/\s+/g, ' ');
  if (!cleanText) {
    throw new AiTutorError('UNKNOWN', 'Chưa có từ hoặc cụm từ để tạo thẻ FSRS.');
  }

  const cleanSentence = trimContextForLookup(params.contextSentence, cleanText, 260);
  const cacheKey = `gen-card::${normalizeAiKey(cleanText)}${buildContextKeySuffix(cleanSentence)}`;
  const cached = getCachedGeneratedCard(cacheKey);
  if (cached) return cached;

  return runDeduped(cacheKey, async () => {
    const runDirect = async () => {
      const ctxLine = cleanSentence ? `\nNgữ cảnh: "${cleanSentence}"` : '';
      const prompt =
        `Tạo JSON thẻ từ vựng gọn cho "${cleanText}".${ctxLine}\n` +
        `Các trường bắt buộc (viết thật súc tích): term, ipa, pos, cefr (B1|B2|C1|C2), group (SINGLE_WORD|COLLOCATION|PHRASAL_VERB|IDIOM), meaning_vi, meaning_vi_nuance, example_en, example_vi, physics_example_en ("" nếu không có), physics_example_vi, physics_tag (Nhiệt|Khí|Từ|Hạt nhân|NONE), synonyms (mảng), antonyms (mảng), confusable (mảng), trap_note, trap_type.`;
      const { text, model } = await runDirectBrowserCompletion({
        prompt,
        temperature: 0.15,
        maxTokens: 700,
        expectJson: true,
        signal: params.signal,
      });
      const result = { item: buildDirectCardFromJson(text, cleanText), model };
      setCachedGeneratedCard(cacheKey, result);
      return result;
    };

    const clientKeys = readClientKeyPool();
    if (isStaticHost && clientKeys.groqKeys.length > 0) {
      return runDirect();
    }

    let res: Response;
    try {
      res = await fetchWithTimeout(
        '/api/ai/generate-card',
        {
          method: 'POST',
          headers: buildProxyHeaders(),
          body: JSON.stringify({ text: cleanText, contextSentence: cleanSentence }),
          signal: params.signal,
        },
        AI_FETCH_TIMEOUT_MS,
      );
    } catch (err) {
      if (params.signal?.aborted || (err instanceof DOMException && err.name === 'AbortError')) {
        throw err;
      }
      if (clientKeys.hasAnyKey) return runDirect();
      throw err instanceof AiTutorError ? err : new AiTutorError('NETWORK', MSG_503);
    }

    if (res.status === 404) isStaticHost = true;
    if (shouldTriggerDirectFallback(res.status) && clientKeys.hasAnyKey) {
      return runDirect();
    }

    const parsedRes = await parseServerJsonResponse<
      ApiErrorPayload & { item?: LexicalItem; model?: string }
    >(res, 'Không thể tạo thẻ từ FSRS');

    if (parsedRes.isStaticHtml) {
      if (clientKeys.hasAnyKey) return runDirect();
      throw new AiTutorError('NO_API_KEY', MSG_STATIC_NO_KEY);
    }

    const data = parsedRes.data ?? {};
    if (!res.ok || !data.item || typeof data.item.term !== 'string' || !data.item.term.trim()) {
      throw new AiTutorError(
        res.status === 404
          ? 'NO_API_KEY'
          : normalizeErrorCode(data.code ?? (!data.item ? 'MODEL_ERROR' : undefined)),
        buildDetailedApiErrorMessage(data, 'Không thể tạo thẻ từ FSRS', res.status),
        res.status,
      );
    }

    const result = {
      item: { ...data.item, isCustom: true },
      model: data.model ?? 'gemini-3.5-flash-lite',
    };
    setCachedGeneratedCard(cacheKey, result);
    return result;
  });
}

// ---------------- Feature 2: Cached X vs Y Pair Comparison ----------------

export interface AiComparisonStructured {
  nuanceDiff: string;
  collocations: string;
  examplePair: string;
}

export interface AiCompareResult {
  wrongTerm: string;
  correctTerm: string;
  comparison: AiComparisonStructured;
  model: string;
  fromCache: boolean;
  timestamp: number;
}

interface CachedCompareEntry {
  cacheKey: string;
  wrongTerm: string;
  correctTerm: string;
  comparison: AiComparisonStructured;
  model: string;
  timestamp: number;
}

function makeCompareCacheKey(
  wrongTerm: string,
  correctTerm: string,
  contextSentence?: string,
): string {
  return `${normalizeAiKey(wrongTerm)}::vs::${normalizeAiKey(correctTerm)}${buildContextKeySuffix(contextSentence)}`;
}

function isValidComparison(value: unknown): value is AiComparisonStructured {
  if (!value || typeof value !== 'object') return false;
  const c = value as Partial<AiComparisonStructured>;
  return (
    isValidCachedText(c.nuanceDiff) ||
    isValidCachedText(c.collocations) ||
    isValidCachedText(c.examplePair)
  );
}

function readCompareCacheEntries(): CachedCompareEntry[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return [];
    const raw = window.localStorage.getItem(AI_COMPARE_CACHE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as CachedCompareEntry[]) : [];
  } catch {
    return [];
  }
}

function writeCompareCacheEntries(entries: CachedCompareEntry[]): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(
      AI_COMPARE_CACHE_STORAGE_KEY,
      JSON.stringify(entries.slice(0, AI_COMPARE_CACHE_MAX_ENTRIES)),
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function getCachedTermComparison(
  wrongTerm: string,
  correctTerm: string,
  contextSentence?: string,
): AiCompareResult | null {
  const key = makeCompareCacheKey(wrongTerm, correctTerm, contextSentence);
  const reverseKey = makeCompareCacheKey(correctTerm, wrongTerm, contextSentence);
  const entries = readCompareCacheEntries();
  const idx = entries.findIndex((e) => e.cacheKey === key || e.cacheKey === reverseKey);
  if (idx === -1) return null;

  const entry = entries[idx];
  if (!isValidComparison(entry.comparison)) {
    writeCompareCacheEntries(entries.filter((_, i) => i !== idx));
    return null;
  }
  if (idx > 0) {
    writeCompareCacheEntries([entry, ...entries.slice(0, idx), ...entries.slice(idx + 1)]);
  }
  return {
    wrongTerm: entry.wrongTerm,
    correctTerm: entry.correctTerm,
    comparison: entry.comparison,
    model: entry.model,
    fromCache: true,
    timestamp: entry.timestamp,
  };
}

export async function compareConfusedTerms(params: {
  wrongTerm: string;
  correctTerm: string;
  contextSentence?: string;
  vocabContext?: AiVocabContext;
  bypassCache?: boolean;
  signal?: AbortSignal;
}): Promise<AiCompareResult> {
  const wrongTerm = params.wrongTerm.trim().replace(/\s+/g, ' ');
  const correctTerm = params.correctTerm.trim().replace(/\s+/g, ' ');
  if (!wrongTerm || !correctTerm) {
    throw new AiTutorError('UNKNOWN', 'Thiếu cặp từ để so sánh.');
  }

  const vocabContext = sanitizeVocabContext(
    params.vocabContext,
    params.contextSentence,
    correctTerm,
  );
  const effectiveSentence = vocabContext?.contextSentence ?? '';
  const cacheKey = makeCompareCacheKey(wrongTerm, correctTerm, effectiveSentence);

  if (!params.bypassCache) {
    const cached = getCachedTermComparison(wrongTerm, correctTerm, effectiveSentence);
    if (cached) return cached;
  }

  const dedupKey = `compare::${cacheKey}::${(vocabContext?.confusionWords ?? []).join(',')}::${vocabContext?.fsrsLapses ?? 0}`;

  return runDeduped(dedupKey, async () => {
    const saveAndReturn = (comparison: AiComparisonStructured, model: string): AiCompareResult => {
      const timestamp = Date.now();
      const existing = readCompareCacheEntries().filter(
        (item) => item.cacheKey !== cacheKey && isValidComparison(item.comparison),
      );
      existing.unshift({ cacheKey, wrongTerm, correctTerm, comparison, model, timestamp });
      writeCompareCacheEntries(existing);
      return { wrongTerm, correctTerm, comparison, model, fromCache: false, timestamp };
    };

    const runDirect = async () => {
      const ctxLine = effectiveSentence ? `\nCâu đang làm: "${effectiveSentence}"` : '';
      const prompt =
        `So sánh trực diện "${wrongTerm}" (nhầm) và "${correctTerm}" (đúng).${ctxLine}\n` +
        `Chỉ trả JSON: {"nuanceDiff":"khác sắc thái","collocations":"giới từ & collocation","examplePair":"1 câu ${wrongTerm} + dịch; 1 câu ${correctTerm} + dịch"}`;
      const { text, model } = await runDirectBrowserCompletion({
        prompt,
        temperature: 0.2,
        maxTokens: 950,
        expectJson: true,
        signal: params.signal,
      });
      const parsed = safeParseJson<Partial<AiComparisonStructured>>(text);
      const comparison: AiComparisonStructured = parsed
        ? {
            nuanceDiff: (parsed.nuanceDiff ?? '').trim() || text,
            collocations: (parsed.collocations ?? '').trim() || 'Chú ý giới từ và cụm đi kèm.',
            examplePair: (parsed.examplePair ?? '').trim() || text,
          }
        : {
            nuanceDiff: text,
            collocations: 'Chú ý giới từ và cụm từ đi kèm.',
            examplePair: 'Xem câu ngữ cảnh để đối chiếu trực diện.',
          };
      return saveAndReturn(comparison, model);
    };

    const clientKeys = readClientKeyPool();
    if (isStaticHost && clientKeys.groqKeys.length > 0) {
      return runDirect();
    }

    let res: Response;
    try {
      res = await fetchWithTimeout(
        '/api/ai/compare',
        {
          method: 'POST',
          headers: buildProxyHeaders(),
          body: JSON.stringify({
            wrongTerm,
            correctTerm,
            contextSentence: effectiveSentence,
            ...(vocabContext ? { vocabContext } : {}),
          }),
          signal: params.signal,
        },
        AI_FETCH_TIMEOUT_MS,
      );
    } catch (err) {
      if (params.signal?.aborted || (err instanceof DOMException && err.name === 'AbortError')) {
        throw err;
      }
      if (clientKeys.hasAnyKey) return runDirect();
      throw err instanceof AiTutorError ? err : new AiTutorError('NETWORK', MSG_503);
    }

    if (res.status === 404) isStaticHost = true;
    if (shouldTriggerDirectFallback(res.status) && clientKeys.hasAnyKey) {
      return runDirect();
    }

    const parsedRes = await parseServerJsonResponse<
      ApiErrorPayload & { comparison?: AiComparisonStructured; model?: string }
    >(res, 'Không thể so sánh cặp từ bằng AI');

    if (parsedRes.isStaticHtml) {
      if (clientKeys.hasAnyKey) return runDirect();
      throw new AiTutorError('NO_API_KEY', MSG_STATIC_NO_KEY);
    }

    const data = parsedRes.data ?? {};
    if (!res.ok || !isValidComparison(data.comparison)) {
      throw new AiTutorError(
        res.status === 404
          ? 'NO_API_KEY'
          : normalizeErrorCode(data.code ?? (!data.comparison ? 'MODEL_ERROR' : undefined)),
        buildDetailedApiErrorMessage(data, 'Không thể so sánh cặp từ bằng AI', res.status),
        res.status,
      );
    }

    return saveAndReturn(data.comparison, data.model ?? 'gemini-3.5-flash-lite');
  });
}

// ---------------- Feature 3: Emergency Leech Rescue AI Mnemonic ----------------

interface CachedMnemonicEntry {
  cacheKey: string;
  term: string;
  mnemonic: string;
  model: string;
  timestamp: number;
}

function makeMnemonicCacheKey(
  term: string,
  itemId?: string,
  contextSentence?: string,
): string {
  const idPart = normalizeAiKey(itemId ?? '');
  const ctxSuffix = buildContextKeySuffix(contextSentence);
  if (idPart) return `id::${idPart}${ctxSuffix}`;
  return `term::${normalizeAiKey(term)}${ctxSuffix}`;
}

function readMnemonicCacheEntries(): CachedMnemonicEntry[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return [];
    const raw = window.localStorage.getItem(AI_MNEMONIC_CACHE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (e): e is CachedMnemonicEntry =>
        Boolean(e) &&
        typeof e.cacheKey === 'string' &&
        typeof e.mnemonic === 'string' &&
        e.mnemonic.trim().length > 0,
    );
  } catch {
    return [];
  }
}

function writeMnemonicCacheEntries(entries: CachedMnemonicEntry[]): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(
      AI_MNEMONIC_CACHE_STORAGE_KEY,
      JSON.stringify(entries.slice(0, AI_MNEMONIC_CACHE_MAX_ENTRIES)),
    );
  } catch {
    // Ignore storage quota errors
  }
}

export async function generateAiMnemonic(params: {
  itemId?: string;
  term: string;
  meaning?: string;
  pos?: string;
  trap?: string;
  isLeech?: boolean;
  vocabContext?: AiVocabContext;
  bypassCache?: boolean;
  signal?: AbortSignal;
}): Promise<{ mnemonic: string; model: string; fromCache?: boolean }> {
  const term = params.term.trim().replace(/\s+/g, ' ');
  if (!term) {
    throw new AiTutorError('UNKNOWN', 'Chưa có từ để tạo mẹo nhớ AI.');
  }

  const vocabContext = sanitizeVocabContext(params.vocabContext, undefined, term);
  const cacheKey = makeMnemonicCacheKey(term, params.itemId, vocabContext?.contextSentence);
  if (!params.bypassCache) {
    const cached = readMnemonicCacheEntries().find((e) => e.cacheKey === cacheKey);
    if (cached && cached.mnemonic.trim()) {
      return {
        mnemonic: cached.mnemonic,
        model: cached.model || 'gemini-3.5-flash-lite',
        fromCache: true,
      };
    }
  }

  const dedupKey = `mnemonic::${cacheKey}::${params.isLeech ? '1' : '0'}::${vocabContext?.fsrsLapses ?? 0}`;

  return runDeduped(dedupKey, async () => {
    const saveAndReturn = (mnemonic: string, model: string) => {
      const existing = readMnemonicCacheEntries().filter((e) => e.cacheKey !== cacheKey);
      existing.unshift({ cacheKey, term, mnemonic, model, timestamp: Date.now() });
      writeMnemonicCacheEntries(existing);
      return { mnemonic, model, fromCache: false };
    };

    const runDirect = async () => {
      const prompt = [
        `Tạo 1 mẹo nhớ ngắn (2–3 câu tiếng Việt) cho "${term}"${params.pos ? ` (${params.pos})` : ''}.`,
        params.meaning ? `Nghĩa: ${params.meaning}` : '',
        params.trap ? `Bẫy: ${params.trap}` : '',
        params.isLeech ? 'Từ lì hay quên -> chiết tự gốc từ + liên tưởng đậm nét.' : '',
      ]
        .filter(Boolean)
        .join('\n');
      const { text, model } = await runDirectBrowserCompletion({
        prompt,
        temperature: 0.35,
        maxTokens: 700,
        signal: params.signal,
      });
      return saveAndReturn(text, model);
    };

    const clientKeys = readClientKeyPool();
    if (isStaticHost && clientKeys.groqKeys.length > 0) {
      return runDirect();
    }

    let res: Response;
    try {
      res = await fetchWithTimeout(
        '/api/ai/mnemonic',
        {
          method: 'POST',
          headers: buildProxyHeaders(),
          body: JSON.stringify({
            term,
            meaning: params.meaning ?? '',
            pos: params.pos ?? '',
            trap: params.trap ?? '',
            isLeech: Boolean(params.isLeech),
            ...(vocabContext ? { vocabContext } : {}),
          }),
          signal: params.signal,
        },
        AI_FETCH_TIMEOUT_MS,
      );
    } catch (err) {
      if (params.signal?.aborted || (err instanceof DOMException && err.name === 'AbortError')) {
        throw err;
      }
      if (clientKeys.hasAnyKey) return runDirect();
      throw err instanceof AiTutorError ? err : new AiTutorError('NETWORK', MSG_503);
    }

    if (res.status === 404) isStaticHost = true;
    if (shouldTriggerDirectFallback(res.status) && clientKeys.hasAnyKey) {
      return runDirect();
    }

    const parsedRes = await parseServerJsonResponse<
      ApiErrorPayload & { mnemonic?: string; model?: string }
    >(res, 'Không thể tạo mẹo nhớ AI');

    if (parsedRes.isStaticHtml) {
      if (clientKeys.hasAnyKey) return runDirect();
      throw new AiTutorError('NO_API_KEY', MSG_STATIC_NO_KEY);
    }

    const data = parsedRes.data ?? {};
    const trimmedMnemonic = typeof data.mnemonic === 'string' ? data.mnemonic.trim() : '';

    if (!res.ok || !trimmedMnemonic) {
      throw new AiTutorError(
        res.status === 404
          ? 'NO_API_KEY'
          : normalizeErrorCode(data.code ?? (!trimmedMnemonic ? 'MODEL_ERROR' : undefined)),
        buildDetailedApiErrorMessage(data, 'Không thể tạo mẹo nhớ AI', res.status),
        res.status,
      );
    }

    return saveAndReturn(trimmedMnemonic, data.model ?? 'gemini-3.5-flash-lite');
  });
}

// ---------------- Feature 4: Micro-Reading AI Lab & Offline 5-Passage History ----------------

const MICRO_READING_HISTORY_KEY = 'can3_micro_reading_history_v1';
const MICRO_READING_MAX_HISTORY = 5;

export type MicroReadingTopic =
  | 'Đời sống'
  | 'Công nghệ'
  | 'Khoa học – Vật lý'
  | 'Chuẩn đề đọc THPT';

export interface MicroReadingQuestion {
  question: string;
  options: string[];
  correctIndex: number;
  explanationVi: string;
}

export interface MicroReadingPassage {
  id: string;
  title: string;
  passage: string;
  translationVi: string;
  questions: MicroReadingQuestion[];
  targetWords: string[];
  topic: MicroReadingTopic;
  model: string;
  createdAt: number;
  userAnswers?: number[];
  submitted?: boolean;
  score?: number;
  xpAwarded?: boolean;
}

function isValidMicroReadingPassage(value: unknown): value is MicroReadingPassage {
  if (!value || typeof value !== 'object') return false;
  const p = value as Partial<MicroReadingPassage>;
  return (
    typeof p.id === 'string' &&
    p.id.trim().length > 0 &&
    typeof p.passage === 'string' &&
    p.passage.trim().length > 20 &&
    Array.isArray(p.questions) &&
    p.questions.length > 0
  );
}

export function loadMicroReadingHistory(): MicroReadingPassage[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return [];
    const raw = window.localStorage.getItem(MICRO_READING_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isValidMicroReadingPassage).slice(0, MICRO_READING_MAX_HISTORY);
  } catch {
    return [];
  }
}

export function saveMicroReadingHistory(
  passages: readonly MicroReadingPassage[],
): MicroReadingPassage[] {
  const cleaned = passages.filter(isValidMicroReadingPassage).slice(0, MICRO_READING_MAX_HISTORY);
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(MICRO_READING_HISTORY_KEY, JSON.stringify(cleaned));
    }
  } catch {
    // Ignore storage quota errors
  }
  return cleaned;
}

export function upsertMicroReadingHistory(
  passage: MicroReadingPassage,
): MicroReadingPassage[] {
  if (!isValidMicroReadingPassage(passage)) return loadMicroReadingHistory();
  const existing = loadMicroReadingHistory().filter((p) => p.id !== passage.id);
  return saveMicroReadingHistory([passage, ...existing]);
}

export async function generateMicroReadingPassage(params: {
  words: ReadonlyArray<{ term: string; meaning?: string; pos?: string }>;
  topic: MicroReadingTopic;
  levelLabel: string;
  signal?: AbortSignal;
}): Promise<MicroReadingPassage> {
  if (params.words.length < 3) {
    throw new AiTutorError(
      'UNKNOWN',
      'Vui lòng chọn ít nhất 3 từ mục tiêu (khuyến nghị 5–7 từ) trước khi tạo bài đọc.',
    );
  }

  const runDirect = async (): Promise<MicroReadingPassage> => {
    const wordList = params.words
      .map((w, i) => `${i + 1}. "${w.term}"${w.meaning ? ` (${w.meaning})` : ''}`)
      .join('\n');
    const prompt =
      `Tạo JSON Micro-Reading THPT (${params.topic}, ${params.levelLabel}) lồng ghép đủ các từ:\n${wordList}\n` +
      `Format JSON: {"title":"...","passage":"100-140 từ tiếng Anh, bọc từ mục tiêu bằng **...**","translationVi":"dịch Việt mượt","questions":[{"question":"...","options":["...","...","...","..."],"correctIndex":0,"explanationVi":"giải thích ngắn 1 câu"}]} (đúng 3 câu hỏi gài bẫy THPT).`;
    const { text, model } = await runDirectBrowserCompletion({
      prompt,
      temperature: 0.35,
      maxTokens: 1500,
      expectJson: true,
      signal: params.signal,
    });
    const parsed = safeParseJson<{
      title?: string;
      passage?: string;
      translationVi?: string;
      questions?: MicroReadingQuestion[];
    }>(text);
    if (!parsed || !parsed.passage || !Array.isArray(parsed.questions) || parsed.questions.length === 0) {
      throw new AiTutorError('MODEL_ERROR', 'Bài đọc AI trả về chưa hoàn chỉnh. Vui lòng thử lại.');
    }
    return {
      id: `mr_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      title: parsed.title?.trim() || `${params.topic} — Micro-Reading`,
      passage: parsed.passage.trim(),
      translationVi: parsed.translationVi?.trim() || '',
      questions: parsed.questions.slice(0, 3),
      targetWords: params.words.map((w) => w.term),
      topic: params.topic,
      model,
      createdAt: Date.now(),
      userAnswers: [],
      submitted: false,
      xpAwarded: false,
    };
  };

  const clientKeys = readClientKeyPool();
  if (isStaticHost && clientKeys.groqKeys.length > 0) {
    return runDirect();
  }

  let res: Response;
  try {
    res = await fetchWithTimeout(
      '/api/ai/micro-reading',
      {
        method: 'POST',
        headers: buildProxyHeaders(),
        body: JSON.stringify({
          words: params.words,
          topic: params.topic,
          levelLabel: params.levelLabel,
        }),
        signal: params.signal,
      },
      AI_FETCH_TIMEOUT_MS,
    );
  } catch (err) {
    if (params.signal?.aborted || (err instanceof DOMException && err.name === 'AbortError')) {
      throw err;
    }
    if (clientKeys.hasAnyKey) return runDirect();
    throw err instanceof AiTutorError ? err : new AiTutorError('NETWORK', MSG_503);
  }

  if (res.status === 404) isStaticHost = true;
  if (shouldTriggerDirectFallback(res.status) && clientKeys.hasAnyKey) {
    return runDirect();
  }

  const parsedRes = await parseServerJsonResponse<
    ApiErrorPayload & {
      title?: string;
      passage?: string;
      translationVi?: string;
      questions?: MicroReadingQuestion[];
      targetWords?: string[];
      topic?: MicroReadingTopic;
      model?: string;
    }
  >(res, 'Không thể tạo bài đọc hiểu AI');

  if (parsedRes.isStaticHtml) {
    if (clientKeys.hasAnyKey) return runDirect();
    throw new AiTutorError('NO_API_KEY', MSG_STATIC_NO_KEY);
  }

  const data = parsedRes.data ?? {};
  const passageText = typeof data.passage === 'string' ? data.passage.trim() : '';
  const questions = Array.isArray(data.questions) ? data.questions : [];

  if (!res.ok || !passageText || questions.length === 0) {
    throw new AiTutorError(
      res.status === 404
        ? 'NO_API_KEY'
        : normalizeErrorCode(
            data.code ?? (!passageText || questions.length === 0 ? 'MODEL_ERROR' : undefined),
          ),
      buildDetailedApiErrorMessage(data, 'Không thể tạo bài đọc hiểu AI', res.status),
      res.status,
    );
  }

  return {
    id: `mr_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    title:
      typeof data.title === 'string' && data.title.trim().length > 0
        ? data.title.trim()
        : `${params.topic} — Micro-Reading`,
    passage: passageText,
    translationVi: typeof data.translationVi === 'string' ? data.translationVi.trim() : '',
    questions: questions.slice(0, 3),
    targetWords:
      Array.isArray(data.targetWords) && data.targetWords.length > 0
        ? data.targetWords
        : params.words.map((w) => w.term),
    topic: params.topic,
    model: data.model ?? 'gemini-3.5-flash-lite',
    createdAt: Date.now(),
    userAnswers: [],
    submitted: false,
    xpAwarded: false,
  };
}

// ---------------- Feature 5: Sentence Grading & Hacker (C1+) Upgrade ----------------

export interface SentenceUpgradeEvaluation {
  score: number;
  feedbackVi: string;
  hasErrors: boolean;
  corrections: string;
  proVersion: string;
  hackerVersion: string;
  hackerNotes: string[];
}

export interface SentenceUpgradeResult {
  term: string;
  sentence: string;
  evaluation: SentenceUpgradeEvaluation;
  model: string;
  fromCache?: boolean;
}

interface CachedSentenceEntry {
  cacheKey: string;
  term: string;
  sentence: string;
  evaluation: SentenceUpgradeEvaluation;
  model: string;
  timestamp: number;
}

function makeSentenceCacheKey(term: string, sentence: string): string {
  return `${normalizeAiKey(term)}::${normalizeAiKey(sentence)}`;
}

function readSentenceCacheEntries(): CachedSentenceEntry[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return [];
    const raw = window.localStorage.getItem(AI_SENTENCE_CACHE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (e): e is CachedSentenceEntry =>
        Boolean(e) &&
        typeof e.cacheKey === 'string' &&
        Boolean(e.evaluation) &&
        typeof e.evaluation.proVersion === 'string' &&
        e.evaluation.proVersion.trim().length > 0 &&
        typeof e.evaluation.hackerVersion === 'string' &&
        e.evaluation.hackerVersion.trim().length > 0,
    );
  } catch {
    return [];
  }
}

function writeSentenceCacheEntries(entries: CachedSentenceEntry[]): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(
      AI_SENTENCE_CACHE_STORAGE_KEY,
      JSON.stringify(entries.slice(0, AI_SENTENCE_CACHE_MAX_ENTRIES)),
    );
  } catch {
    // Ignore storage quota errors
  }
}

export async function evaluateAndUpgradeSentence(params: {
  term: string;
  meaning?: string;
  pos?: string;
  sentence: string;
  bypassCache?: boolean;
  signal?: AbortSignal;
}): Promise<SentenceUpgradeResult> {
  const term = params.term.trim().replace(/\s+/g, ' ');
  const sentence = params.sentence.trim().replace(/\s+/g, ' ');

  if (!term) {
    throw new AiTutorError('UNKNOWN', 'Chưa chọn từ mục tiêu để đặt câu.');
  }
  if (sentence.length < 4) {
    throw new AiTutorError('UNKNOWN', 'Vui lòng viết 1 câu tiếng Anh hoàn chỉnh trước khi chấm.');
  }

  const cacheKey = makeSentenceCacheKey(term, sentence);
  if (!params.bypassCache) {
    const cached = readSentenceCacheEntries().find((e) => e.cacheKey === cacheKey);
    if (cached) {
      return {
        term,
        sentence,
        evaluation: cached.evaluation,
        model: cached.model || 'gemini-3.5-flash-lite',
        fromCache: true,
      };
    }
  }

  return runDeduped(`sentence::${cacheKey}`, async () => {
    const saveAndReturn = (evaluation: SentenceUpgradeEvaluation, model: string) => {
      const existing = readSentenceCacheEntries().filter((e) => e.cacheKey !== cacheKey);
      existing.unshift({ cacheKey, term, sentence, evaluation, model, timestamp: Date.now() });
      writeSentenceCacheEntries(existing);
      return { term, sentence, evaluation, model, fromCache: false };
    };

    const runDirect = async () => {
      const prompt =
        `Chấm & nâng cấp câu với từ "${term}"${params.pos ? ` (${params.pos})` : ''}${params.meaning ? ` — ${params.meaning}` : ''}.\n` +
        `Câu học sinh: "${sentence}"\n` +
        `Chỉ trả JSON: {"score":0-10,"feedbackVi":"1-2 câu","hasErrors":true|false,"corrections":"bản sửa + giải thích ngắn","proVersion":"câu B2 tự nhiên","hackerVersion":"câu C1-C2 học thuật","hackerNotes":["lý do 1","lý do 2"]}`;
      const { text, model } = await runDirectBrowserCompletion({
        prompt,
        temperature: 0.3,
        maxTokens: 950,
        expectJson: true,
        signal: params.signal,
      });
      const parsed = safeParseJson<Partial<SentenceUpgradeEvaluation>>(text);
      if (!parsed || !parsed.proVersion || !parsed.hackerVersion) {
        throw new AiTutorError('MODEL_ERROR', 'AI chưa tạo đủ bản nâng cấp Pro/Hacker. Vui lòng thử lại.');
      }
      const evaluation: SentenceUpgradeEvaluation = {
        score: Number.isFinite(Number(parsed.score))
          ? Math.max(0, Math.min(10, Math.round(Number(parsed.score))))
          : 6,
        feedbackVi: parsed.feedbackVi?.trim() || 'Câu rõ ý, có thể nâng cấp collocation tự nhiên hơn.',
        hasErrors: Boolean(parsed.hasErrors),
        corrections: parsed.corrections?.trim() || 'Câu đúng ngữ pháp.',
        proVersion: parsed.proVersion.trim(),
        hackerVersion: parsed.hackerVersion.trim(),
        hackerNotes: Array.isArray(parsed.hackerNotes)
          ? parsed.hackerNotes.filter((n): n is string => typeof n === 'string' && n.trim().length > 0).slice(0, 4)
          : ['Dùng cấu trúc học thuật chặt chẽ bậc C1–C2.'],
      };
      return saveAndReturn(evaluation, model);
    };

    const clientKeys = readClientKeyPool();
    if (isStaticHost && clientKeys.groqKeys.length > 0) {
      return runDirect();
    }

    let res: Response;
    try {
      res = await fetchWithTimeout(
        '/api/ai/sentence-upgrade',
        {
          method: 'POST',
          headers: buildProxyHeaders(),
          body: JSON.stringify({
            term,
            meaning: params.meaning ?? '',
            pos: params.pos ?? '',
            sentence,
          }),
          signal: params.signal,
        },
        AI_FETCH_TIMEOUT_MS,
      );
    } catch (err) {
      if (params.signal?.aborted || (err instanceof DOMException && err.name === 'AbortError')) {
        throw err;
      }
      if (clientKeys.hasAnyKey) return runDirect();
      throw err instanceof AiTutorError ? err : new AiTutorError('NETWORK', MSG_503);
    }

    if (res.status === 404) isStaticHost = true;
    if (shouldTriggerDirectFallback(res.status) && clientKeys.hasAnyKey) {
      return runDirect();
    }

    const parsedRes = await parseServerJsonResponse<
      ApiErrorPayload & {
        term?: string;
        sentence?: string;
        evaluation?: SentenceUpgradeEvaluation;
        model?: string;
      }
    >(res, 'Không thể chấm & nâng cấp câu bằng AI');

    if (parsedRes.isStaticHtml) {
      if (clientKeys.hasAnyKey) return runDirect();
      throw new AiTutorError('NO_API_KEY', MSG_STATIC_NO_KEY);
    }

    const data = parsedRes.data ?? {};
    const evalData = data.evaluation;
    if (
      !res.ok ||
      !evalData ||
      typeof evalData.proVersion !== 'string' ||
      !evalData.proVersion.trim() ||
      typeof evalData.hackerVersion !== 'string' ||
      !evalData.hackerVersion.trim()
    ) {
      throw new AiTutorError(
        res.status === 404
          ? 'NO_API_KEY'
          : normalizeErrorCode(data.code ?? (!evalData ? 'MODEL_ERROR' : undefined)),
        buildDetailedApiErrorMessage(data, 'Không thể chấm & nâng cấp câu bằng AI', res.status),
        res.status,
      );
    }

    return saveAndReturn(evalData, data.model ?? 'gemini-3.5-flash-lite');
  });
}
