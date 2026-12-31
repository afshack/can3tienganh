import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import { GoogleGenAI } from '@google/genai';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const PORT = Number(process.env.PORT) || 3000;

// Provider endpoints
const GROQ_API_URL = 'https://api.groq.com/openai/v1/chat/completions';

// Model chains (verified valid on current Gemini API)
const GROQ_MODELS = ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant'] as const;
const DEFAULT_FAST_GEMINI_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-helium',
] as const;
const DEFAULT_SMART_GEMINI_MODELS = [
  'gemini-helium',
  'gemini-3.5-flash-lite',
] as const;

// Timeouts & Circuit Breaker
const GROQ_ATTEMPT_TIMEOUT_MS = 8_000;
const GEMINI_ATTEMPT_TIMEOUT_MS = 12_000;
const GEMINI_THINKING_TIMEOUT_MS = 30_000;
const TOTAL_REQUEST_BUDGET_MS = 45_000;
const MIN_ATTEMPT_REMAINING_MS = 1_000;
const COOLDOWN_MS = 90_000;
const TRANSIENT_COOLDOWN_MS = 15_000;

// Token budgets (comfortable headroom to avoid mid-JSON truncation)
const TOKENS_FAST = 700;
const TOKENS_MEDIUM = 950;
const TOKENS_READING = 1500;

// In-memory LRU Cache (max 500 entries, TTL 24h)
const AI_RAM_CACHE_MAX_ENTRIES = 500;
const AI_RAM_CACHE_TTL_MS = 24 * 60 * 60 * 1000;

type AiProvider = 'groq' | 'gemini';
type AiLookupMode = 'quick' | 'detail' | 'family' | 'exam';

interface AiQuickStructured {
  ipa: string;
  pos: string;
  cefr: string;
  contextMeaning: string;
  commonMeanings: string[];
}

interface ChatHistoryItem {
  role: 'user' | 'assistant';
  text: string;
}

const VALID_MODES = new Set<AiLookupMode>(['quick', 'detail', 'family', 'exam']);

// Concise, high-signal academic system prompt (saves input tokens, speeds TTFT)
const ENGLISH_EXPERT_SYSTEM_INSTRUCTION =
  'Chuyên gia Tiếng Anh học thuật Oxford/Cambridge & THPT GDPT 2018 (B1–C2). ' +
  'Dịch sát ngữ cảnh trước (không dịch word-by-word); nêu chuẩn IPA, từ loại, giới từ/collocation bản xứ và bẫy nhầm lẫn thi THPT. ' +
  'Đi thẳng vào trọng tâm, câu ngắn gọn, không chào hỏi rào đón.';

// ---------------- Runtime Lexicon RAM Index (Zero Client Payload Overhead) ----------------
interface LexiconRamEntry {
  id: string;
  term: string;
  pos: string;
  cefr: string;
  meaning: string;
  trap: string;
  confusionIds: string[];
  confusionTerms: string[];
}

const lexiconById = new Map<string, LexiconRamEntry>();
const lexiconByTerm = new Map<string, LexiconRamEntry>();
let lexiconInitialized = false;

function normalizeLexiconKey(raw: string): string {
  return raw.trim().toLowerCase().replace(/\s+/g, ' ');
}

function readStringField(
  obj: Record<string, unknown>,
  keys: readonly string[],
): string {
  for (const key of keys) {
    const val = obj[key];
    if (typeof val === 'string' && val.trim().length > 0) {
      return val.trim().replace(/\s+/g, ' ');
    }
  }
  return '';
}

function readStringArrayField(
  obj: Record<string, unknown>,
  keys: readonly string[],
): string[] {
  for (const key of keys) {
    const val = obj[key];
    if (Array.isArray(val)) {
      return val
        .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
        .map((item) => item.trim());
    }
  }
  return [];
}

function initLexiconIndex(): void {
  if (lexiconInitialized) return;
  lexiconInitialized = true;

  try {
    const targetPath = path.resolve(process.cwd(), 'public', 'data', 'lexicon_bundle.json');
    if (!fs.existsSync(targetPath)) return;

    const rawText = fs.readFileSync(targetPath, 'utf-8');
    const parsed = JSON.parse(rawText) as unknown;

    let rows: unknown[] = [];
    if (Array.isArray(parsed)) {
      rows = parsed;
    } else if (parsed && typeof parsed === 'object') {
      const container = parsed as Record<string, unknown>;
      for (const key of ['items', 'lexicon', 'data', 'entries', 'words']) {
        if (Array.isArray(container[key])) {
          rows = container[key] as unknown[];
          break;
        }
      }
    }

    for (const row of rows) {
      if (!row || typeof row !== 'object' || Array.isArray(row)) continue;
      const obj = row as Record<string, unknown>;
      const term = readStringField(obj, ['term', 'word', 'headword', 'expression']);
      if (!term) continue;

      const id = readStringField(obj, ['item_id', 'id', 'code']);
      const pos = readStringField(obj, ['pos', 'part_of_speech', 'word_class']);
      const cefr = readStringField(obj, ['cefr', 'level']).toUpperCase();
      const meaning = readStringField(obj, [
        'meaning_vi_core',
        'meaning_vi',
        'meaning',
        'definition_vi',
        'definition',
      ]);
      const trap = readStringField(obj, ['trap', 'trap_note']);
      const confusionIds = readStringArrayField(obj, [
        'confusion_set_ids',
        'confusionSetIds',
      ]);

      const entry: LexiconRamEntry = {
        id,
        term,
        pos,
        cefr,
        meaning: meaning.slice(0, 160),
        trap: trap.slice(0, 140),
        confusionIds,
        confusionTerms: [],
      };

      if (id) lexiconById.set(id, entry);
      const normKey = normalizeLexiconKey(term);
      if (normKey && !lexiconByTerm.has(normKey)) {
        lexiconByTerm.set(normKey, entry);
      }
    }

    for (const entry of lexiconByTerm.values()) {
      if (entry.confusionIds.length === 0) continue;
      const resolved = new Set<string>();
      for (const cid of entry.confusionIds) {
        const peer = lexiconById.get(cid);
        if (peer && normalizeLexiconKey(peer.term) !== normalizeLexiconKey(entry.term)) {
          resolved.add(peer.term);
        }
      }
      entry.confusionTerms = Array.from(resolved).slice(0, 4);
    }
  } catch (err) {
    console.error('[lexicon] Không thể nạp lexicon_bundle.json ở runtime:', err instanceof Error ? err.message : String(err));
  }
}

function buildLexiconReferenceBlock(terms: readonly string[]): string {
  if (lexiconByTerm.size === 0 || terms.length === 0) return '';
  const matched: LexiconRamEntry[] = [];
  const seen = new Set<string>();

  for (const rawTerm of terms) {
    const norm = normalizeLexiconKey(rawTerm);
    if (!norm || seen.has(norm)) continue;
    const hit = lexiconByTerm.get(norm);
    if (hit) {
      seen.add(norm);
      matched.push(hit);
    }
    if (matched.length >= 2) break;
  }
  if (matched.length === 0) return '';

  const lines = matched.map((e) => {
    const meta = [e.cefr, e.pos].filter(Boolean).join('·');
    const parts = [`- ${e.term}${meta ? ` (${meta})` : ''}: ${e.meaning || 'xem ngữ cảnh'}.`];
    if (e.confusionTerms.length > 0) parts.push(`Nhầm: ${e.confusionTerms.join(', ')}.`);
    if (e.trap) parts.push(`Bẫy: ${e.trap}`);
    return parts.join(' ');
  });
  return `\n[LEXICON]\n${lines.join('\n')}`;
}

// ---------------- LRU RAM Cache ----------------
interface RamCacheEntry {
  payload: Record<string, unknown>;
  createdAt: number;
}

const aiRamCache = new Map<string, RamCacheEntry>();

function normalizeCachePart(raw: string): string {
  const collapsed = raw.trim().toLowerCase().replace(/\s+/g, ' ');
  if (!collapsed) return '';
  const stripped = collapsed.replace(/^[\p{P}\p{S}\s]+|[\p{P}\p{S}\s]+$/gu, '');
  return stripped || collapsed;
}

function makeServerCacheKey(prefix: string, parts: readonly string[]): string {
  return `${prefix}::${parts.map(normalizeCachePart).join('::')}`;
}

function getRamCache<T extends Record<string, unknown>>(key: string): T | null {
  const entry = aiRamCache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.createdAt > AI_RAM_CACHE_TTL_MS) {
    aiRamCache.delete(key);
    return null;
  }
  aiRamCache.delete(key);
  aiRamCache.set(key, entry);
  return entry.payload as T;
}

function setRamCache(key: string, payload: Record<string, unknown>): void {
  if (aiRamCache.has(key)) {
    aiRamCache.delete(key);
  }
  while (aiRamCache.size >= AI_RAM_CACHE_MAX_ENTRIES) {
    const oldestKey = aiRamCache.keys().next().value;
    if (oldestKey === undefined) break;
    aiRamCache.delete(oldestKey);
  }
  aiRamCache.set(key, { payload, createdAt: Date.now() });
}

// ---------------- Multi-Provider Key Classifier & Circuit Breaker ----------------
interface ClassifiedKeys {
  groqKeys: string[];
  geminiKeys: string[];
}

interface KeyPool extends ClassifiedKeys {
  hasAnyKey: boolean;
}

const cooldownUntil = new Map<string, number>();
const permanentlyDisabledModels = new Set<string>();
const geminiClientCache = new Map<string, GoogleGenAI>();
const roundRobinCursor = new Map<string, number>();

function getGeminiClient(apiKey: string): GoogleGenAI {
  const keyHash = hashApiKey(apiKey);
  const existing = geminiClientCache.get(keyHash);
  if (existing) return existing;
  const client = new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
  geminiClientCache.set(keyHash, client);
  return client;
}

function sanitizeLogError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  return raw
    .replace(/AIza[0-9A-Za-z_-]{20,}/g, 'AIza***')
    .replace(/gsk_[0-9A-Za-z_-]{16,}/g, 'gsk_***')
    .replace(/key=[^&\s"']+/gi, 'key=***')
    .slice(0, 260);
}

export function parseApiKeys(rawInput?: string): ClassifiedKeys {
  const groqSet = new Set<string>();
  const geminiSet = new Set<string>();
  if (!rawInput || typeof rawInput !== 'string') {
    return { groqKeys: [], geminiKeys: [] };
  }
  for (const piece of rawInput.split(/[,;\r\n]+/)) {
    const cleaned = piece.trim();
    if (cleaned.length < 10 || cleaned.length > 256) continue;
    if (cleaned.startsWith('gsk_')) {
      groqSet.add(cleaned);
    } else {
      geminiSet.add(cleaned);
    }
  }
  return {
    groqKeys: Array.from(groqSet),
    geminiKeys: Array.from(geminiSet),
  };
}

function hashApiKey(apiKey: string): string {
  return crypto.createHash('sha256').update(apiKey).digest('hex').slice(0, 10);
}

function extractClientRawKeys(req?: Request): string {
  if (!req) return '';
  const bodyObj =
    req.body && typeof req.body === 'object' && !Array.isArray(req.body)
      ? (req.body as Record<string, unknown>)
      : null;

  const chunks: string[] = [];
  for (const candidate of [
    req.headers['x-ai-api-key'],
    req.headers['x-groq-api-key'],
    req.headers['x-gemini-api-key'],
    bodyObj?.apiKey,
  ]) {
    if (Array.isArray(candidate)) {
      for (const item of candidate) {
        if (typeof item === 'string' && item.trim()) chunks.push(item.trim());
      }
    } else if (typeof candidate === 'string' && candidate.trim()) {
      chunks.push(candidate.trim());
    }
  }
  return chunks.join(',');
}

function resolveKeyPool(req?: Request): KeyPool {
  const clientParsed = parseApiKeys(extractClientRawKeys(req));
  const envGroqRaw = [process.env.GROQ_API_KEYS, process.env.GROQ_API_KEY]
    .filter(Boolean)
    .join(',');
  const envGeminiRaw = [
    process.env.GEMINI_API_KEYS,
    process.env.GEMINI_API_KEY,
    process.env.API_KEY,
  ]
    .filter(Boolean)
    .join(',');
  const envGroqParsed = parseApiKeys(envGroqRaw);
  const envGeminiParsed = parseApiKeys(envGeminiRaw);

  const groqSet = new Set<string>([
    ...clientParsed.groqKeys,
    ...envGroqParsed.groqKeys,
    ...envGeminiParsed.groqKeys,
  ]);
  const geminiSet = new Set<string>([
    ...clientParsed.geminiKeys,
    ...envGeminiParsed.geminiKeys,
    ...envGroqParsed.geminiKeys,
  ]);

  const groqKeys = Array.from(groqSet);
  const geminiKeys = Array.from(geminiSet);
  return {
    groqKeys,
    geminiKeys,
    hasAnyKey: groqKeys.length > 0 || geminiKeys.length > 0,
  };
}

function getGeminiModelChain(fastEndpoint: boolean): string[] {
  const envRaw = process.env.GEMINI_MODELS;
  const fromEnv = envRaw
    ? envRaw
        .split(/[,;\r\n]+/)
        .map((m) => m.trim())
        .filter(Boolean)
    : [];
  const defaults = fastEndpoint
    ? DEFAULT_FAST_GEMINI_MODELS
    : DEFAULT_SMART_GEMINI_MODELS;

  const unique: string[] = [];
  const seen = new Set<string>();
  for (const model of [...fromEnv, ...defaults]) {
    if (!model || seen.has(model)) continue;
    seen.add(model);
    if (permanentlyDisabledModels.has(`gemini:${model}`)) continue;
    unique.push(model);
  }
  return unique.length > 0 ? unique : ['gemini-3.5-flash-lite'];
}

function getGroqModelChain(): string[] {
  return GROQ_MODELS.filter((m) => !permanentlyDisabledModels.has(`groq:${m}`));
}

function getCooldownKey(provider: AiProvider, keyHash: string, model: string): string {
  return `${provider}:${keyHash}:${model}`;
}

function isCoolingDown(provider: AiProvider, keyHash: string, model: string): boolean {
  const key = getCooldownKey(provider, keyHash, model);
  const until = cooldownUntil.get(key);
  if (!until) return false;
  if (Date.now() >= until) {
    cooldownUntil.delete(key);
    return false;
  }
  return true;
}

function markCooldown(
  provider: AiProvider,
  keyHash: string,
  model: string,
  durationMs: number = COOLDOWN_MS,
): void {
  cooldownUntil.set(getCooldownKey(provider, keyHash, model), Date.now() + durationMs);
}

function markModelDisabled(provider: AiProvider, model: string): void {
  permanentlyDisabledModels.add(`${provider}:${model}`);
}

function rotateKeys(keys: readonly string[], slot: string): string[] {
  if (keys.length <= 1) return [...keys];
  const idx = (roundRobinCursor.get(slot) ?? 0) % keys.length;
  roundRobinCursor.set(slot, (idx + 1) % keys.length);
  return [...keys.slice(idx), ...keys.slice(0, idx)];
}

function getActiveCooldownLabels(): string[] {
  const now = Date.now();
  const labels: string[] = [];
  for (const [key, until] of cooldownUntil.entries()) {
    if (until <= now) {
      cooldownUntil.delete(key);
      continue;
    }
    const secLeft = Math.ceil((until - now) / 1000);
    // Mask keyHash down to short label; never reveal key values
    const parts = key.split(':');
    const provider = parts[0] ?? 'unknown';
    const model = parts.slice(2).join(':') || 'model';
    labels.push(`${provider}:${model} (${secLeft}s)`);
  }
  return labels;
}

// ---------------- Safe JSON Parsing ----------------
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

  const startIdx = cleaned.indexOf('{');
  const endIdx = cleaned.lastIndexOf('}');
  if (startIdx >= 0 && endIdx > startIdx) {
    try {
      const sliced = JSON.parse(cleaned.slice(startIdx, endIdx + 1)) as unknown;
      if (sliced && typeof sliced === 'object') return sliced as T;
    } catch {
      return null;
    }
  }
  return null;
}

// ---------------- Error Classification & Messages ----------------
type ErrorKind =
  | 'rate_limit'
  | 'overloaded'
  | 'not_found'
  | 'timeout'
  | 'auth'
  | 'thinking_config'
  | 'other';

function classifyError(err: unknown): ErrorKind {
  const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
  const status =
    err && typeof err === 'object' && 'status' in err
      ? Number((err as { status?: unknown }).status)
      : NaN;

  if (
    status === 400 &&
    (msg.includes('thinking') || msg.includes('budget') || msg.includes('thinkingconfig'))
  ) {
    return 'thinking_config';
  }
  if (status === 404 || msg.includes('not_found') || msg.includes('is not found')) {
    return 'not_found';
  }
  if (
    status === 401 ||
    status === 403 ||
    msg.includes('api_key_invalid') ||
    msg.includes('api key not valid') ||
    msg.includes('invalid api key') ||
    msg.includes('permission_denied') ||
    msg.includes('unauthenticated')
  ) {
    return 'auth';
  }
  if (
    status === 429 ||
    msg.includes('resource_exhausted') ||
    msg.includes('rate limit') ||
    msg.includes('quota')
  ) {
    return 'rate_limit';
  }
  if (
    status === 503 ||
    msg.includes('unavailable') ||
    msg.includes('overloaded') ||
    msg.includes('high demand')
  ) {
    return 'overloaded';
  }
  if (
    status === 504 ||
    msg.includes('model_timeout') ||
    msg.includes('aborted') ||
    msg.includes('abort') ||
    msg.includes('timeout') ||
    msg.includes('etimedout')
  ) {
    return 'timeout';
  }
  return 'other';
}

interface FailureSummary {
  saw429: boolean;
  saw503: boolean;
  sawTimeout: boolean;
  sawAuth: boolean;
  allCooledDown: boolean;
  lastErr: unknown;
}

function createFailureSummary(): FailureSummary {
  return {
    saw429: false,
    saw503: false,
    sawTimeout: false,
    sawAuth: false,
    allCooledDown: false,
    lastErr: null,
  };
}

function recordFailure(summary: FailureSummary, kind: ErrorKind, err: unknown): void {
  summary.lastErr = err;
  if (kind === 'rate_limit') summary.saw429 = true;
  else if (kind === 'overloaded') summary.saw503 = true;
  else if (kind === 'timeout') summary.sawTimeout = true;
  else if (kind === 'auth') summary.sawAuth = true;
}

class AiOrchestrationError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'AiOrchestrationError';
    this.status = status;
    this.code = code;
  }
}

const MSG_NO_KEY =
  'Chưa có khóa API AI (GEMINI_API_KEY / API_KEY / GROQ_API_KEY). Hãy cấu hình trong Settings > Secrets.';
const MSG_503 =
  'Máy chủ Gemini đang quá tải tạm thời (503). Vui lòng thử lại sau vài giây.';
const MSG_429 =
  'API Key đã hết hạn mức tạm thời (429). Vui lòng đợi 1 phút hoặc thêm key dự phòng.';
const MSG_TIMEOUT =
  'Gia sư AI phản hồi quá thời gian cho phép (Timeout). Vui lòng thử lại.';
const MSG_AUTH =
  'Khóa API không hợp lệ hoặc bị từ chối quyền (403). Vui lòng kiểm tra lại Settings > Secrets.';

function extractHttpStatus(err: unknown): number | null {
  if (err && typeof err === 'object' && 'status' in err) {
    const n = Number((err as { status?: unknown }).status);
    if (Number.isFinite(n) && n >= 100 && n <= 599) return n;
  }
  const msg = err instanceof Error ? err.message : String(err);
  const match = msg.match(/\bHTTP\s+(\d{3})\b/i) || msg.match(/\b(400|401|403|404|429|500|502|503|504)\b/);
  return match ? Number(match[1]) : null;
}

function buildExhaustedError(summary: FailureSummary): AiOrchestrationError {
  if (summary.saw503) {
    return new AiOrchestrationError(503, 'OVERLOADED', MSG_503);
  }
  if (summary.saw429) {
    return new AiOrchestrationError(429, 'RATE_LIMIT', MSG_429);
  }
  if (summary.sawTimeout) {
    return new AiOrchestrationError(504, 'TIMEOUT', MSG_TIMEOUT);
  }
  if (summary.allCooledDown) {
    return new AiOrchestrationError(503, 'OVERLOADED', MSG_503);
  }
  if (summary.sawAuth) {
    return new AiOrchestrationError(403, 'INVALID_KEY', MSG_AUTH);
  }
  const status = extractHttpStatus(summary.lastErr);
  const shortDetail = summary.lastErr ? sanitizeLogError(summary.lastErr) : '';
  return new AiOrchestrationError(
    status && status >= 400 && status <= 599 ? status : 502,
    'MODEL_ERROR',
    shortDetail
      ? `Lỗi kết nối Gia sư AI (${status ? `HTTP ${status}: ` : ''}${shortDetail})`
      : 'Không thể kết nối Gia sư AI lúc này. Vui lòng thử lại sau ít giây.',
  );
}

function mapServerAiError(err: unknown): {
  status: number;
  code: string;
  message: string;
} {
  if (err instanceof AiOrchestrationError) {
    return { status: err.status, code: err.code, message: err.message };
  }
  const kind = classifyError(err);
  if (kind === 'auth') return { status: 403, code: 'INVALID_KEY', message: MSG_AUTH };
  if (kind === 'rate_limit') return { status: 429, code: 'RATE_LIMIT', message: MSG_429 };
  if (kind === 'overloaded') return { status: 503, code: 'OVERLOADED', message: MSG_503 };
  if (kind === 'timeout') return { status: 504, code: 'TIMEOUT', message: MSG_TIMEOUT };
  const status = extractHttpStatus(err);
  const shortDetail = sanitizeLogError(err);
  return {
    status: status && status >= 400 && status <= 599 ? status : 502,
    code: 'MODEL_ERROR',
    message: shortDetail
      ? `Lỗi kết nối Gia sư AI (${status ? `HTTP ${status}: ` : ''}${shortDetail})`
      : 'Không thể kết nối Gia sư AI lúc này. Vui lòng thử lại sau ít giây.',
  };
}

// ---------------- Fetch Timeout Helper ----------------
async function withTimeoutPromise<T>(
  promise: Promise<T>,
  timeoutMs: number,
  label: string,
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(Object.assign(new Error(`MODEL_TIMEOUT (${label})`), { status: 504 }));
        }, timeoutMs);
      }),
    ]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

async function fetchWithAbort(
  url: string,
  init: RequestInit,
  timeoutMs: number,
): Promise<globalThis.Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (err) {
    if (controller.signal.aborted) {
      throw Object.assign(new Error('MODEL_TIMEOUT'), { status: 504 });
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

// ---------------- Vocab Context Sanitizer ----------------
interface AiVocabContext {
  contextSentence?: string;
  cefr?: string;
  wordGroup?: string;
  confusionWords?: string[];
  fsrsLapses?: number;
  physicsTag?: string;
}

function sanitizeServerVocabContext(
  raw: unknown,
  fallbackSentence?: string,
): AiVocabContext | undefined {
  const obj =
    raw && typeof raw === 'object' && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : null;

  const rawSentence =
    obj && typeof obj.contextSentence === 'string' && obj.contextSentence.trim()
      ? obj.contextSentence
      : fallbackSentence ?? '';
  const contextSentence = rawSentence.trim().replace(/\s+/g, ' ').slice(0, 260);

  const cefr =
    obj && typeof obj.cefr === 'string' ? obj.cefr.trim().slice(0, 20) : '';
  const wordGroup =
    obj && typeof obj.wordGroup === 'string' ? obj.wordGroup.trim().slice(0, 40) : '';
  const physicsTag =
    obj && typeof obj.physicsTag === 'string' ? obj.physicsTag.trim().slice(0, 40) : '';

  const confusionWords =
    obj && Array.isArray(obj.confusionWords)
      ? Array.from(
          new Set(
            obj.confusionWords
              .filter((w): w is string => typeof w === 'string')
              .map((w) => w.trim().replace(/\s+/g, ' ').slice(0, 80))
              .filter(Boolean),
          ),
        ).slice(0, 4)
      : [];

  const fsrsLapses =
    obj && typeof obj.fsrsLapses === 'number' && Number.isFinite(obj.fsrsLapses)
      ? Math.max(0, Math.trunc(obj.fsrsLapses))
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

function buildVocabContextBlock(ctx?: AiVocabContext): string {
  if (!ctx) return '';
  const lines: string[] = [];
  if (ctx.contextSentence) {
    lines.push(`- Câu ngữ cảnh: "${ctx.contextSentence}"`);
  }
  const meta: string[] = [];
  if (ctx.cefr) meta.push(`CEFR ${ctx.cefr}`);
  if (ctx.wordGroup) meta.push(ctx.wordGroup);
  if (ctx.physicsTag) meta.push(`Vật lý: ${ctx.physicsTag}`);
  if (meta.length > 0) lines.push(`- Thẻ: ${meta.join(' · ')}`);
  if (ctx.confusionWords?.length) {
    lines.push(`- Dễ nhầm: ${ctx.confusionWords.join(', ')}`);
  }
  if (typeof ctx.fsrsLapses === 'number' && ctx.fsrsLapses >= 2) {
    lines.push(`- Hay quên (${ctx.fsrsLapses} lần) -> ưu tiên mẹo nhớ sắc nét.`);
  }
  return lines.length > 0 ? `\n[NGỮ CẢNH]\n${lines.join('\n')}` : '';
}

function vocabContextCacheTag(ctx?: AiVocabContext): string {
  if (!ctx) return '';
  return [
    ctx.cefr ?? '',
    ctx.wordGroup ?? '',
    ctx.physicsTag ?? '',
    (ctx.confusionWords ?? []).join(','),
    typeof ctx.fsrsLapses === 'number' && ctx.fsrsLapses >= 2 ? `l${ctx.fsrsLapses}` : '',
  ].join('|');
}

// ---------------- Provider Request Builders ----------------
type AiContents =
  | string
  | Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }>;

interface ResilienceParams {
  contents: AiContents;
  systemInstruction?: string;
  temperature?: number;
  maxOutputTokens?: number;
  expectJson?: boolean;
  validateText?: (raw: string) => boolean;
  fastEndpoint?: boolean;
}

interface ExtractedModelOutput {
  text: string;
  finishReason?: string;
  blockReason?: string;
  model: string;
}

function toOpenAiMessages(
  contents: AiContents,
  systemInstruction?: string,
  requireJsonMention?: boolean,
): Array<{ role: 'system' | 'user' | 'assistant'; content: string }> {
  const messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [];
  if (systemInstruction) {
    messages.push({ role: 'system', content: systemInstruction });
  }
  if (typeof contents === 'string') {
    messages.push({ role: 'user', content: contents });
  } else {
    for (const item of contents) {
      const text = item.parts.map((p) => p.text).join('\n').trim();
      if (!text) continue;
      messages.push({
        role: item.role === 'model' ? 'assistant' : 'user',
        content: text,
      });
    }
  }
  if (requireJsonMention) {
    const hasJson = messages.some((m) => m.content.toLowerCase().includes('json'));
    if (!hasJson) {
      messages.push({
        role: 'system',
        content: 'Respond strictly with a valid JSON object.',
      });
    }
  }
  return messages;
}

function toGeminiContents(
  contents: AiContents,
): Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }> {
  if (typeof contents === 'string') {
    return [{ role: 'user', parts: [{ text: contents }] }];
  }
  return contents;
}

async function callGroqModel(
  apiKey: string,
  model: string,
  params: ResilienceParams,
  timeoutMs: number,
): Promise<ExtractedModelOutput> {
  const payload: Record<string, unknown> = {
    model,
    messages: toOpenAiMessages(
      params.contents,
      params.systemInstruction,
      params.expectJson,
    ),
    temperature: typeof params.temperature === 'number' ? params.temperature : 0.2,
    max_tokens:
      typeof params.maxOutputTokens === 'number'
        ? Math.max(32, Math.min(1200, params.maxOutputTokens))
        : TOKENS_FAST,
  };
  if (params.expectJson) {
    payload.response_format = { type: 'json_object' };
  }

  const res = await fetchWithAbort(
    GROQ_API_URL,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    },
    timeoutMs,
  );

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    const err = new Error(`Groq HTTP ${res.status}: ${errText.slice(0, 220)}`) as Error & {
      status?: number;
    };
    err.status = res.status;
    throw err;
  }

  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string }; finish_reason?: string }>;
  };
  const choice = data.choices?.[0];
  return {
    text: typeof choice?.message?.content === 'string' ? choice.message.content.trim() : '',
    finishReason: typeof choice?.finish_reason === 'string' ? choice.finish_reason : undefined,
    model,
  };
}

function extractGeminiSdkText(response: unknown): {
  text: string;
  finishReason?: string;
  blockReason?: string;
} {
  const r = response as {
    text?: string;
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string; thought?: boolean }> };
      finishReason?: string;
    }>;
    promptFeedback?: { blockReason?: string };
  };
  const first = r?.candidates?.[0];
  const parts = first?.content?.parts;
  let text = '';
  if (Array.isArray(parts)) {
    text = parts
      .filter((p) => p && !p.thought && typeof p.text === 'string')
      .map((p) => p.text as string)
      .join('')
      .trim();
  }
  if (!text && typeof r?.text === 'string') {
    text = r.text.trim();
  }
  return {
    text,
    finishReason: typeof first?.finishReason === 'string' ? first.finishReason : undefined,
    blockReason:
      typeof r?.promptFeedback?.blockReason === 'string'
        ? r.promptFeedback.blockReason
        : undefined,
  };
}

function isGeminiThinkingModel(model: string): boolean {
  return /^gemini-(4-|helium)/.test(model);
}

function getGeminiTimeoutCap(model: string): number {
  return isGeminiThinkingModel(model) ? GEMINI_THINKING_TIMEOUT_MS : GEMINI_ATTEMPT_TIMEOUT_MS;
}

function toInteractionInput(contents: AiContents): string {
  if (typeof contents === 'string') return contents;
  return contents
    .map((item) => {
      const text = item.parts.map((p) => p.text).join('\n').trim();
      if (!text) return '';
      if (contents.length === 1) return text;
      return item.role === 'model' ? `Gia sư: ${text}` : `Học viên: ${text}`;
    })
    .filter(Boolean)
    .join('\n\n');
}

async function callGeminiModel(
  apiKey: string,
  model: string,
  params: ResilienceParams,
  timeoutMs: number,
): Promise<ExtractedModelOutput> {
  const ai = getGeminiClient(apiKey);
  const thinkingLevel =
    model === 'gemini-helium' && params.fastEndpoint
      ? 'minimal'
      : isGeminiThinkingModel(model)
        ? 'low'
        : 'minimal';
  const payload: Record<string, unknown> = {
    model,
    input: toInteractionInput(params.contents),
    store: false,
    generation_config: {
      thinking_level: thinkingLevel,
    },
  };
  if (params.systemInstruction) {
    payload.system_instruction = params.systemInstruction;
  }
  if (params.expectJson) {
    payload.response_format = {
      type: 'text',
      mime_type: 'application/json',
    };
  }

  const interaction = await withTimeoutPromise(
    ai.interactions.create(payload as unknown as Parameters<typeof ai.interactions.create>[0]),
    timeoutMs,
    `gemini:${model}`,
  );

  const outputText =
    typeof (interaction as { output_text?: unknown })?.output_text === 'string'
      ? ((interaction as { output_text: string }).output_text).trim()
      : '';

  return {
    text: outputText,
    model,
  };
}

// ---------------- Multi-Layer Resilient Orchestrator (22s Hard Budget) ----------------
async function generateWithResilience(
  keyPool: KeyPool,
  params: ResilienceParams,
): Promise<ExtractedModelOutput> {
  const deadlineAt = Date.now() + TOTAL_REQUEST_BUDGET_MS;
  const summary = createFailureSummary();
  let lastInvalid = null as ExtractedModelOutput | null;

  const remainingTimeout = (capMs: number): number => {
    const rem = deadlineAt - Date.now();
    if (rem < MIN_ATTEMPT_REMAINING_MS) return 0;
    return Math.min(capMs, rem);
  };

  const runGroq = async (): Promise<ExtractedModelOutput | null> => {
  // Layer 1: Groq (priority when any gsk_ key is present — 8s cap per attempt)
  if (keyPool.groqKeys.length > 0) {
    const groqModels = getGroqModelChain();
    for (const model of groqModels) {
      if (permanentlyDisabledModels.has(`groq:${model}`)) continue;
      const orderedKeys = rotateKeys(keyPool.groqKeys, `groq:${model}`);
      for (const apiKey of orderedKeys) {
        const timeoutMs = remainingTimeout(GROQ_ATTEMPT_TIMEOUT_MS);
        if (timeoutMs === 0) {
          summary.sawTimeout = true;
          break;
        }
        const keyHash = hashApiKey(apiKey);
        if (isCoolingDown('groq', keyHash, model)) {
          summary.allCooledDown = true;
          continue;
        }
        try {
          const result = await callGroqModel(apiKey, model, params, timeoutMs);
          if (result.text && (!params.validateText || params.validateText(result.text))) {
            return result;
          }
          lastInvalid = result;
        } catch (err) {
          const kind = classifyError(err);
          console.error(`[AI] Groq failed (${model}, ${kind}):`, sanitizeLogError(err));
          recordFailure(summary, kind, err);
          if (kind === 'not_found') {
            markModelDisabled('groq', model);
            break;
          }
          if (kind === 'rate_limit') {
            markCooldown('groq', keyHash, model, COOLDOWN_MS);
          } else if (kind === 'overloaded' || kind === 'timeout') {
            markCooldown('groq', keyHash, model, TRANSIENT_COOLDOWN_MS);
          }
          // 0ms immediate failover
        }
      }
      if (remainingTimeout(GROQ_ATTEMPT_TIMEOUT_MS) === 0) break;
    }
  }
    return null;
  };

  const runGemini = async (): Promise<ExtractedModelOutput | null> => {
  // Layer 2: Gemini SDK (12s cap per attempt across every key x stable model chain)
  if (keyPool.geminiKeys.length > 0) {
    const geminiModels = getGeminiModelChain(Boolean(params.fastEndpoint));
    let triedAnyGemini = false;
    for (const model of geminiModels) {
      if (permanentlyDisabledModels.has(`gemini:${model}`)) continue;
      const orderedKeys = rotateKeys(keyPool.geminiKeys, `gemini:${model}`);
      for (const apiKey of orderedKeys) {
        const timeoutMs = remainingTimeout(getGeminiTimeoutCap(model));
        if (timeoutMs === 0) {
          summary.sawTimeout = true;
          break;
        }
        const keyHash = hashApiKey(apiKey);
        if (isCoolingDown('gemini', keyHash, model)) {
          summary.allCooledDown = true;
          continue;
        }
        triedAnyGemini = true;
        try {
          const result = await callGeminiModel(apiKey, model, params, timeoutMs);
          if (result.text && (!params.validateText || params.validateText(result.text))) {
            return result;
          }
          lastInvalid = result;
        } catch (err) {
          const kind = classifyError(err);
          console.error(`[AI] Gemini failed (${model}, ${kind}):`, sanitizeLogError(err));
          recordFailure(summary, kind, err);
          if (kind === 'not_found') {
            markModelDisabled('gemini', model);
            break;
          }
          if (kind === 'rate_limit') {
            markCooldown('gemini', keyHash, model, COOLDOWN_MS);
          } else if (kind === 'overloaded' || kind === 'timeout') {
            markCooldown('gemini', keyHash, model, TRANSIENT_COOLDOWN_MS);
          }
          // 0ms immediate failover
        }
        if (permanentlyDisabledModels.has(`gemini:${model}`)) break;
      }
      if (remainingTimeout(GEMINI_ATTEMPT_TIMEOUT_MS) === 0) break;
    }

    // If all Gemini keys/models were in cooldown, make 1 fresh probe on primary model
    if (!triedAnyGemini && summary.allCooledDown && geminiModels.length > 0) {
      const fallbackModel = geminiModels[0];
      const timeoutMs = remainingTimeout(getGeminiTimeoutCap(fallbackModel));
      if (timeoutMs > 0) {
        const fallbackKey = keyPool.geminiKeys[0];
        try {
          const result = await callGeminiModel(fallbackKey, fallbackModel, params, timeoutMs);
          if (result.text && (!params.validateText || params.validateText(result.text))) {
            cooldownUntil.delete(getCooldownKey('gemini', hashApiKey(fallbackKey), fallbackModel));
            return result;
          }
          lastInvalid = result;
        } catch (err) {
          const kind = classifyError(err);
          console.error(`[AI] Gemini probe failed (${fallbackModel}, ${kind}):`, sanitizeLogError(err));
          recordFailure(summary, kind, err);
        }
      }
    }
  }
    return null;
  };

  const layers = params.fastEndpoint ? [runGroq, runGemini] : [runGemini, runGroq];
  for (const run of layers) {
    const result = await run();
    if (result) return result;
  }

  if (lastInvalid?.text) {
    return lastInvalid;
  }
  throw buildExhaustedError(summary);
}

// ---------------- Streaming Helpers ----------------
async function streamGroqToResponse(
  apiKey: string,
  model: string,
  contents: AiContents,
  systemInstruction: string,
  timeoutMs: number,
  isClientClosed: () => boolean,
  onChunk: (chunkText: string, model: string) => void,
): Promise<boolean> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let emitted = false;
  try {
    const res = await fetch(GROQ_API_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model,
        messages: toOpenAiMessages(contents, systemInstruction, false),
        temperature: 0.25,
        max_tokens: TOKENS_MEDIUM,
        stream: true,
      }),
      signal: controller.signal,
    });
    if (!res.ok || !res.body) {
      const errText = await res.text().catch(() => '');
      const err = new Error(`Groq stream HTTP ${res.status}: ${errText.slice(0, 180)}`) as Error & {
        status?: number;
      };
      err.status = res.status;
      throw err;
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    while (!isClientClosed()) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';
      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line.startsWith('data:')) continue;
        const dataStr = line.slice(5).trim();
        if (!dataStr || dataStr === '[DONE]') continue;
        const parsed = safeParseJson<{ choices?: Array<{ delta?: { content?: string } }> }>(
          dataStr,
        );
        const piece = parsed?.choices?.[0]?.delta?.content;
        if (typeof piece === 'string' && piece.length > 0) {
          onChunk(piece, model);
          emitted = true;
        }
      }
    }
    return emitted;
  } finally {
    clearTimeout(timer);
  }
}

async function streamGeminiToResponse(
  apiKey: string,
  model: string,
  contents: AiContents,
  systemInstruction: string,
  timeoutMs: number,
  isClientClosed: () => boolean,
  onChunk: (chunkText: string, model: string) => void,
): Promise<boolean> {
  const ai = getGeminiClient(apiKey);
  const thinkingLevel = isGeminiThinkingModel(model) ? 'low' : 'minimal';
  const payload: Record<string, unknown> = {
    model,
    input: toInteractionInput(contents),
    system_instruction: systemInstruction,
    generation_config: { thinking_level: thinkingLevel },
    stream: true,
    store: false,
  };

  const stream = (await withTimeoutPromise(
    ai.interactions.create(payload as unknown as Parameters<typeof ai.interactions.create>[0]),
    timeoutMs,
    `gemini-stream:${model}`,
  )) as AsyncIterable<{
    event_type?: string;
    delta?: { type?: string; text?: string };
  }>;

  let emitted = false;
  for await (const event of stream) {
    if (isClientClosed()) break;
    if (
      event?.event_type === 'step.delta' &&
      event.delta?.type === 'text' &&
      typeof event.delta.text === 'string' &&
      event.delta.text.length > 0
    ) {
      onChunk(event.delta.text, model);
      emitted = true;
    }
  }
  return emitted;
}

// ---------------- Prompts & Parsers ----------------
function formatEmptyOutputMessage(finishReason?: string, blockReason?: string): string {
  const reasons: string[] = [];
  if (blockReason) reasons.push(`blockReason: ${blockReason}`);
  if (finishReason) reasons.push(`finishReason: ${finishReason}`);
  const detail = reasons.length > 0 ? ` (${reasons.join(', ')})` : '';
  return `Gia sư AI không trả về nội dung${detail}. Vui lòng thử lại.`;
}

function buildModePrompt(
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

function parseQuickJson(rawText: string): {
  quick?: AiQuickStructured;
  fallbackText: string;
} {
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
      const summary = [
        `${quick.ipa} (${quick.pos}) [${quick.cefr}]`,
        `Nghĩa sát ngữ cảnh: ${quick.contextMeaning}`,
        ...quick.commonMeanings.map((m) => `- ${m}`),
      ].join('\n');
      return { quick, fallbackText: summary };
    }
  }
  return { fallbackText: rawText };
}

type ValidLexicalGroup = 'COLLOCATION' | 'SINGLE_WORD' | 'PHRASAL_VERB' | 'IDIOM';
type ValidCefrLevel = 'B1' | 'B2' | 'C1' | 'C2';
type ValidPhysicsTag = 'Nhiệt' | 'Khí' | 'Từ' | 'Hạt nhân' | 'NONE';

interface RawGeneratedCard {
  term?: unknown;
  ipa?: unknown;
  pos?: unknown;
  cefr?: unknown;
  meaning_vi?: unknown;
  meaning_vi_nuance?: unknown;
  group?: unknown;
  example_en?: unknown;
  example_vi?: unknown;
  physics_example_en?: unknown;
  physics_example_vi?: unknown;
  physics_tag?: unknown;
  synonyms?: unknown;
  antonyms?: unknown;
  confusable?: unknown;
  trap_note?: unknown;
  trap_type?: unknown;
}

function normalizeLexicalGroup(raw: unknown, term: string): ValidLexicalGroup {
  const upper = typeof raw === 'string' ? raw.trim().toUpperCase() : '';
  if (
    upper === 'COLLOCATION' ||
    upper === 'SINGLE_WORD' ||
    upper === 'PHRASAL_VERB' ||
    upper === 'IDIOM'
  ) {
    return upper;
  }
  const words = term.trim().split(/\s+/).filter(Boolean);
  if (words.length === 1) return 'SINGLE_WORD';
  if (words.length <= 3) return 'COLLOCATION';
  return 'IDIOM';
}

function normalizeCefr(raw: unknown): ValidCefrLevel {
  const upper = typeof raw === 'string' ? raw.trim().toUpperCase() : '';
  if (upper.includes('C2')) return 'C2';
  if (upper.includes('C1')) return 'C1';
  if (upper.includes('B1') || upper.includes('A2') || upper.includes('A1')) return 'B1';
  return 'B2';
}

function normalizePhysicsTag(raw: unknown): ValidPhysicsTag {
  const val = typeof raw === 'string' ? raw.trim() : '';
  if (val === 'Nhiệt' || val === 'Khí' || val === 'Từ' || val === 'Hạt nhân') return val;
  return 'NONE';
}

function toCleanStringArray(raw: unknown, limit: number = 6): string[] {
  if (Array.isArray(raw)) {
    return raw
      .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
      .map((x) => x.trim())
      .slice(0, limit);
  }
  if (typeof raw === 'string' && raw.trim().length > 0) {
    return raw
      .split(/[,;/]+/)
      .map((x) => x.trim())
      .filter(Boolean)
      .slice(0, limit);
  }
  return [];
}

function parseGeneratedCardJson(rawText: string, fallbackTerm: string) {
  const parsed = safeParseJson<RawGeneratedCard>(rawText);
  if (!parsed) throw new Error('INVALID_JSON_CARD');

  const term =
    typeof parsed.term === 'string' && parsed.term.trim().length > 0
      ? parsed.term.trim()
      : fallbackTerm;
  const ipa = typeof parsed.ipa === 'string' ? parsed.ipa.trim() : '';
  const pos =
    typeof parsed.pos === 'string' && parsed.pos.trim().length > 0
      ? parsed.pos.trim()
      : 'phrase';
  const cefr = normalizeCefr(parsed.cefr);
  const group = normalizeLexicalGroup(parsed.group, term);
  const meaningCore =
    typeof parsed.meaning_vi === 'string' && parsed.meaning_vi.trim().length > 0
      ? parsed.meaning_vi.trim()
      : '';
  if (!meaningCore) throw new Error('MISSING_MEANING_VI');

  const meaningNuance =
    typeof parsed.meaning_vi_nuance === 'string' && parsed.meaning_vi_nuance.trim().length > 0
      ? parsed.meaning_vi_nuance.trim()
      : meaningCore;
  const ex1 =
    typeof parsed.example_en === 'string' && parsed.example_en.trim().length > 0
      ? parsed.example_en.trim()
      : `We need to use "${term}" accurately in context.`;
  const exampleVi = typeof parsed.example_vi === 'string' ? parsed.example_vi.trim() : '';
  const ex2 =
    typeof parsed.physics_example_en === 'string' ? parsed.physics_example_en.trim() : '';
  const physicsExampleVi =
    typeof parsed.physics_example_vi === 'string' ? parsed.physics_example_vi.trim() : '';
  const physicsTag = ex2 ? normalizePhysicsTag(parsed.physics_tag) : 'NONE';

  const synonyms = toCleanStringArray(parsed.synonyms, 5);
  const antonyms = toCleanStringArray(parsed.antonyms, 4);
  const confusableList = toCleanStringArray(parsed.confusable, 4);
  const rawTrapNote = typeof parsed.trap_note === 'string' ? parsed.trap_note.trim() : '';
  const trap =
    rawTrapNote ||
    (confusableList.length > 0
      ? `Dễ nhầm với: ${confusableList.join(', ')}. Chú ý ngữ cảnh và giới từ.`
      : 'Chú ý sắc thái nghĩa, loại từ và giới từ chuẩn trong đề thi.');
  const fullTrap =
    confusableList.length > 0 && !trap.toLowerCase().includes(confusableList[0].toLowerCase())
      ? `${trap} (Dễ nhầm: ${confusableList.join(', ')})`
      : trap;

  return {
    item_id: `CUSTOM_${Date.now()}`,
    stt: 2001,
    cd: 'Tự lưu AI',
    topic: 'Từ vựng lưu từ Gia sư AI',
    group,
    term,
    accepted_forms: [term],
    pos,
    cefr,
    meaning_vi_core: meaningCore,
    meaning_vi_nuance: meaningNuance,
    synonyms,
    antonyms,
    ex1,
    example_vi: exampleVi || undefined,
    physics_tag: physicsTag,
    ex2,
    physics_example_vi: physicsExampleVi || undefined,
    trap: fullTrap,
    trap_type:
      typeof parsed.trap_type === 'string' && parsed.trap_type.trim().length > 0
        ? parsed.trap_type.trim()
        : 'AI_SAVED_TRAP',
    confusion_set_ids: [],
    ipa: ipa || undefined,
    isCustom: true,
  };
}

interface ComparisonStructured {
  nuanceDiff: string;
  collocations: string;
  examplePair: string;
}

function parseComparisonJson(rawText: string): ComparisonStructured {
  const parsed = safeParseJson<Partial<ComparisonStructured>>(rawText);
  if (parsed) {
    const nuanceDiff =
      typeof parsed.nuanceDiff === 'string' ? parsed.nuanceDiff.trim() : '';
    const collocations =
      typeof parsed.collocations === 'string' ? parsed.collocations.trim() : '';
    const examplePair =
      typeof parsed.examplePair === 'string' ? parsed.examplePair.trim() : '';
    if (nuanceDiff || collocations || examplePair) {
      return {
        nuanceDiff: nuanceDiff || 'Khác nhau ở sắc thái và đối tượng tác động.',
        collocations: collocations || 'Kiểm tra giới từ và cụm từ đi kèm chuẩn.',
        examplePair: examplePair || rawText,
      };
    }
  }
  return {
    nuanceDiff: rawText.trim(),
    collocations: 'Chú ý giới từ và cấu trúc đi kèm đặc trưng của từng từ.',
    examplePair: 'Xem câu ngữ cảnh để đối chiếu trực diện.',
  };
}

// ---------------- Express App ----------------
async function startServer() {
  initLexiconIndex();

  const app = express();
  app.use(express.json({ limit: '64kb' }));

  // 1. AI Tutor server status (preserved contract)
  app.get('/api/ai/status', (_req: Request, res: Response) => {
    const keyPool = resolveKeyPool();
    const fastChain = getGeminiModelChain(true);
    const smartChain = getGeminiModelChain(false);
    const activeGroq = getGroqModelChain();
    res.json({
      configured: keyPool.hasAnyKey,
      model:
        keyPool.groqKeys.length > 0
          ? activeGroq[0] ?? 'llama-3.3-70b-versatile'
          : smartChain[0] ?? 'gemini-3.5-flash-lite',
      fastModel: fastChain[0] ?? 'gemini-3.5-flash-lite',
      smartModel: smartChain[0] ?? 'gemini-3.5-flash-lite',
    });
  });

  // 1b. Lightweight diagnostic health endpoint (NEVER exposes real API keys)
  app.get('/api/ai/health', (req: Request, res: Response) => {
    const keyPool = resolveKeyPool(req);
    res.json({
      ok: keyPool.hasAnyKey,
      geminiKeyCount: keyPool.geminiKeys.length,
      groqKeyCount: keyPool.groqKeys.length,
      cooldowns: getActiveCooldownLabels(),
      disabledModels: Array.from(permanentlyDisabledModels),
      cacheSize: aiRamCache.size,
      cacheMax: AI_RAM_CACHE_MAX_ENTRIES,
      maxBudgetMs: TOTAL_REQUEST_BUDGET_MS,
      geminiTimeoutMs: GEMINI_ATTEMPT_TIMEOUT_MS,
      groqTimeoutMs: GROQ_ATTEMPT_TIMEOUT_MS,
    });
  });

  // 2. Smart Selection & Word Lookup
  app.post('/api/ai/lookup', async (req: Request, res: Response) => {
    const body = req.body as {
      text?: unknown;
      mode?: unknown;
      contextSentence?: unknown;
      vocabContext?: unknown;
    };

    const text =
      typeof body?.text === 'string' ? body.text.trim().replace(/\s+/g, ' ') : '';
    const mode =
      typeof body?.mode === 'string' && VALID_MODES.has(body.mode as AiLookupMode)
        ? (body.mode as AiLookupMode)
        : null;
    const rawContextSentence =
      typeof body?.contextSentence === 'string'
        ? body.contextSentence.trim().slice(0, 500)
        : '';
    const vocabContext = sanitizeServerVocabContext(
      body?.vocabContext,
      rawContextSentence,
    );
    const contextSentence = vocabContext?.contextSentence ?? rawContextSentence;

    if (!text || text.length > 200) {
      res.status(400).json({
        code: 'INVALID_INPUT',
        message: 'Từ hoặc cụm từ tra cứu không hợp lệ (1–200 ký tự).',
      });
      return;
    }
    if (!mode) {
      res.status(400).json({
        code: 'INVALID_INPUT',
        message: 'Chế độ tra cứu AI không hợp lệ.',
      });
      return;
    }

    const cacheKey = makeServerCacheKey('lookup', [
      mode,
      text,
      contextSentence,
      vocabContextCacheTag(vocabContext),
    ]);
    const cached = getRamCache<{
      text: string;
      mode: AiLookupMode;
      content: string;
      quick?: AiQuickStructured;
      model: string;
    }>(cacheKey);
    if (cached) {
      res.setHeader('X-AI-Cache', 'HIT');
      res.setHeader('X-AI-Model-Used', cached.model);
      res.json(cached);
      return;
    }

    const keyPool = resolveKeyPool(req);
    if (!keyPool.hasAnyKey) {
      res.status(503).json({ code: 'NO_API_KEY', message: MSG_NO_KEY });
      return;
    }

    try {
      const prompt =
        buildModePrompt(text, mode, contextSentence) +
        buildVocabContextBlock(vocabContext) +
        buildLexiconReferenceBlock([text]);

      const generated = await generateWithResilience(keyPool, {
        fastEndpoint: true,
        contents: prompt,
        systemInstruction: ENGLISH_EXPERT_SYSTEM_INSTRUCTION,
        temperature: 0.15,
        maxOutputTokens: TOKENS_FAST,
        expectJson: mode === 'quick',
      });

      if (!generated.text) {
        res.status(502).json({
          code: 'MODEL_ERROR',
          finishReason: generated.finishReason,
          blockReason: generated.blockReason,
          message: formatEmptyOutputMessage(generated.finishReason, generated.blockReason),
        });
        return;
      }

      if (mode === 'quick') {
        const parsed = parseQuickJson(generated.text);
        const payload = {
          text,
          mode,
          content: parsed.fallbackText,
          quick: parsed.quick,
          model: generated.model,
        };
        if (parsed.quick) setRamCache(cacheKey, payload);
        res.setHeader('X-AI-Cache', 'MISS');
        res.setHeader('X-AI-Model-Used', generated.model);
        res.json(payload);
        return;
      }

      const payload = { text, mode, content: generated.text, model: generated.model };
      setRamCache(cacheKey, payload);
      res.setHeader('X-AI-Cache', 'MISS');
      res.setHeader('X-AI-Model-Used', generated.model);
      res.json(payload);
    } catch (err) {
      console.error('[POST /api/ai/lookup]', sanitizeLogError(err));
      const mapped = mapServerAiError(err);
      res.status(mapped.status).json({ code: mapped.code, message: mapped.message });
    }
  });

  // 3. Follow-up Mini Chat
  app.post('/api/ai/chat', async (req: Request, res: Response) => {
    const body = req.body as {
      text?: unknown;
      contextSentence?: unknown;
      vocabContext?: unknown;
      lookupSummary?: unknown;
      history?: unknown;
      question?: unknown;
    };

    const text =
      typeof body?.text === 'string' ? body.text.trim().replace(/\s+/g, ' ') : '';
    const question = typeof body?.question === 'string' ? body.question.trim() : '';
    const rawContextSentence =
      typeof body?.contextSentence === 'string'
        ? body.contextSentence.trim().slice(0, 500)
        : '';
    const vocabContext = sanitizeServerVocabContext(
      body?.vocabContext,
      rawContextSentence,
    );
    const contextSentence = vocabContext?.contextSentence ?? rawContextSentence;
    const lookupSummary =
      typeof body?.lookupSummary === 'string' ? body.lookupSummary.trim().slice(0, 700) : '';

    if (!text || text.length > 200 || !question || question.length > 400) {
      res.status(400).json({
        code: 'INVALID_INPUT',
        message: 'Vui lòng nhập câu hỏi ngắn hợp lệ (tối đa 400 ký tự).',
      });
      return;
    }

    const rawHistory = Array.isArray(body?.history) ? body.history : [];
    const safeHistory: ChatHistoryItem[] = rawHistory
      .filter(
        (item): item is ChatHistoryItem =>
          Boolean(item) &&
          typeof item === 'object' &&
          ((item as ChatHistoryItem).role === 'user' ||
            (item as ChatHistoryItem).role === 'assistant') &&
          typeof (item as ChatHistoryItem).text === 'string' &&
          (item as ChatHistoryItem).text.trim().length > 0,
      )
      .slice(-6)
      .map((item) => ({ role: item.role, text: item.text.trim().slice(0, 800) }));

    const keyPool = resolveKeyPool(req);
    if (!keyPool.hasAnyKey) {
      res.status(503).json({ code: 'NO_API_KEY', message: MSG_NO_KEY });
      return;
    }

    try {
      const ctxParts = [`Từ/cụm: "${text}"`];
      if (contextSentence) ctxParts.push(`Ngữ cảnh: "${contextSentence}"`);
      if (lookupSummary) ctxParts.push(`Tóm tắt đã tra:\n${lookupSummary}`);

      const contents: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }> = [
        {
          role: 'user',
          parts: [
            {
              text:
                `${ctxParts.join('\n')}${buildVocabContextBlock(vocabContext)}${buildLexiconReferenceBlock([text])}\n` +
                'Trả lời 3–5 ý gọn (in đậm **từ khóa/cấu trúc**), nêu rõ collocation/giới từ & bẫy THPT. Nếu nhờ dịch, đưa bản dịch mượt lên đầu.',
            },
          ],
        },
        { role: 'model', parts: [{ text: 'Rõ ngữ cảnh.' }] },
        ...safeHistory.map((msg) => ({
          role: (msg.role === 'user' ? 'user' : 'model') as 'user' | 'model',
          parts: [{ text: msg.text }],
        })),
        { role: 'user', parts: [{ text: question }] },
      ];

      const generated = await generateWithResilience(keyPool, {
        fastEndpoint: false,
        contents,
        systemInstruction: ENGLISH_EXPERT_SYSTEM_INSTRUCTION,
        temperature: 0.25,
        maxOutputTokens: TOKENS_MEDIUM,
      });

      if (!generated.text) {
        res.status(502).json({
          code: 'MODEL_ERROR',
          finishReason: generated.finishReason,
          blockReason: generated.blockReason,
          message: formatEmptyOutputMessage(generated.finishReason, generated.blockReason),
        });
        return;
      }

      res.setHeader('X-AI-Model-Used', generated.model);
      res.json({ answer: generated.text, model: generated.model });
    } catch (err) {
      console.error('[POST /api/ai/chat]', sanitizeLogError(err));
      const mapped = mapServerAiError(err);
      res.status(mapped.status).json({ code: mapped.code, message: mapped.message });
    }
  });

  // 3b. Follow-up Mini Chat (Streaming with 14s budget)
  app.post('/api/ai/chat-stream', async (req: Request, res: Response) => {
    const body = req.body as {
      text?: unknown;
      contextSentence?: unknown;
      vocabContext?: unknown;
      lookupSummary?: unknown;
      history?: unknown;
      question?: unknown;
    };

    const text =
      typeof body?.text === 'string' ? body.text.trim().replace(/\s+/g, ' ') : '';
    const question = typeof body?.question === 'string' ? body.question.trim() : '';
    const rawContextSentence =
      typeof body?.contextSentence === 'string'
        ? body.contextSentence.trim().slice(0, 500)
        : '';
    const vocabContext = sanitizeServerVocabContext(
      body?.vocabContext,
      rawContextSentence,
    );
    const contextSentence = vocabContext?.contextSentence ?? rawContextSentence;
    const lookupSummary =
      typeof body?.lookupSummary === 'string' ? body.lookupSummary.trim().slice(0, 700) : '';

    if (!text || text.length > 200 || !question || question.length > 400) {
      res.status(400).json({
        code: 'INVALID_INPUT',
        message: 'Vui lòng nhập câu hỏi ngắn hợp lệ (tối đa 400 ký tự).',
      });
      return;
    }

    const rawHistory = Array.isArray(body?.history) ? body.history : [];
    const safeHistory: ChatHistoryItem[] = rawHistory
      .filter(
        (item): item is ChatHistoryItem =>
          Boolean(item) &&
          typeof item === 'object' &&
          ((item as ChatHistoryItem).role === 'user' ||
            (item as ChatHistoryItem).role === 'assistant') &&
          typeof (item as ChatHistoryItem).text === 'string' &&
          (item as ChatHistoryItem).text.trim().length > 0,
      )
      .slice(-6)
      .map((item) => ({ role: item.role, text: item.text.trim().slice(0, 800) }));

    const keyPool = resolveKeyPool(req);
    if (!keyPool.hasAnyKey) {
      res.status(503).json({ code: 'NO_API_KEY', message: MSG_NO_KEY });
      return;
    }

    const ctxParts = [`Từ/cụm: "${text}"`];
    if (contextSentence) ctxParts.push(`Ngữ cảnh: "${contextSentence}"`);
    if (lookupSummary) ctxParts.push(`Tóm tắt đã tra:\n${lookupSummary}`);

    const contents: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }> = [
      {
        role: 'user',
        parts: [
          {
            text:
              `${ctxParts.join('\n')}${buildVocabContextBlock(vocabContext)}${buildLexiconReferenceBlock([text])}\n` +
              'Trả lời 3–5 ý gọn (in đậm **từ khóa/cấu trúc**), nêu rõ collocation/giới từ & bẫy THPT. Nếu nhờ dịch, đưa bản dịch mượt lên đầu.',
          },
        ],
      },
      { role: 'model', parts: [{ text: 'Rõ ngữ cảnh.' }] },
      ...safeHistory.map((msg) => ({
        role: (msg.role === 'user' ? 'user' : 'model') as 'user' | 'model',
        parts: [{ text: msg.text }],
      })),
      { role: 'user', parts: [{ text: question }] },
    ];

    let clientClosed = false;
    res.on('close', () => {
      if (!res.writableEnded) clientClosed = true;
    });

    let headersSent = false;
    let emittedAny = false;
    const deadlineAt = Date.now() + TOTAL_REQUEST_BUDGET_MS;
    const summary = createFailureSummary();

    const remaining = (capMs: number) => {
      const rem = deadlineAt - Date.now();
      return rem >= MIN_ATTEMPT_REMAINING_MS ? Math.min(capMs, rem) : 0;
    };

    const emitChunk = (chunkText: string, modelUsed: string) => {
      if (!headersSent) {
        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache');
        res.setHeader('Connection', 'keep-alive');
        res.setHeader('X-Accel-Buffering', 'no');
        res.setHeader('X-AI-Model', modelUsed);
        res.setHeader('X-AI-Model-Used', modelUsed);
        res.flushHeaders?.();
        headersSent = true;
      }
      res.write(chunkText);
      emittedAny = true;
    };

    // Gemini streaming first
    if (!clientClosed && keyPool.geminiKeys.length > 0) {
      for (const model of getGeminiModelChain(false)) {
        if (clientClosed) break;
        for (const apiKey of rotateKeys(keyPool.geminiKeys, `gemini-s:${model}`)) {
          const timeoutMs = remaining(getGeminiTimeoutCap(model));
          if (timeoutMs === 0 || clientClosed) break;
          const keyHash = hashApiKey(apiKey);
          if (isCoolingDown('gemini', keyHash, model)) {
            summary.allCooledDown = true;
            continue;
          }
          try {
            const sent = await streamGeminiToResponse(
              apiKey,
              model,
              contents,
              ENGLISH_EXPERT_SYSTEM_INSTRUCTION,
              timeoutMs,
              () => clientClosed,
              emitChunk,
            );
            if (sent || clientClosed) {
              if (!res.writableEnded) res.end();
              return;
            }
          } catch (err) {
            if (emittedAny || clientClosed) {
              if (!res.writableEnded) res.end();
              return;
            }
            const kind = classifyError(err);
            console.error(`[AI Stream] Gemini failed (${model}, ${kind}):`, sanitizeLogError(err));
            recordFailure(summary, kind, err);
            if (kind === 'not_found') {
              markModelDisabled('gemini', model);
              break;
            }
            if (kind === 'rate_limit' || kind === 'overloaded' || kind === 'timeout') {
              markCooldown('gemini', keyHash, model);
            }
          }
        }
      }
    }

    // Groq streaming fallback
    if (keyPool.groqKeys.length > 0) {
      for (const model of getGroqModelChain()) {
        if (clientClosed) break;
        for (const apiKey of rotateKeys(keyPool.groqKeys, `groq-s:${model}`)) {
          const timeoutMs = remaining(GROQ_ATTEMPT_TIMEOUT_MS);
          if (timeoutMs === 0 || clientClosed) break;
          const keyHash = hashApiKey(apiKey);
          if (isCoolingDown('groq', keyHash, model)) {
            summary.allCooledDown = true;
            continue;
          }
          try {
            const sent = await streamGroqToResponse(
              apiKey,
              model,
              contents,
              ENGLISH_EXPERT_SYSTEM_INSTRUCTION,
              timeoutMs,
              () => clientClosed,
              emitChunk,
            );
            if (sent || clientClosed) {
              if (!res.writableEnded) res.end();
              return;
            }
          } catch (err) {
            if (emittedAny || clientClosed) {
              if (!res.writableEnded) res.end();
              return;
            }
            const kind = classifyError(err);
            console.error(`[AI Stream] Groq failed (${model}, ${kind}):`, sanitizeLogError(err));
            recordFailure(summary, kind, err);
            if (kind === 'not_found') {
              markModelDisabled('groq', model);
              break;
            }
            if (kind === 'rate_limit' || kind === 'overloaded' || kind === 'timeout') {
              markCooldown('groq', keyHash, model);
            }
          }
        }
      }
    }


    if (clientClosed || res.writableEnded) return;
    if (summary.lastErr || summary.allCooledDown) {
      const mapped = mapServerAiError(buildExhaustedError(summary));
      res.status(mapped.status).json({ code: mapped.code, message: mapped.message });
      return;
    }
    res.status(502).json({ code: 'MODEL_ERROR', message: formatEmptyOutputMessage() });
  });

  // 4. Connection Health Test
  app.post('/api/ai/test', async (req: Request, res: Response) => {
    const keyPool = resolveKeyPool(req);
    if (!keyPool.hasAnyKey) {
      res.status(503).json({ ok: false, message: MSG_NO_KEY });
      return;
    }
    try {
      const generated = await generateWithResilience(keyPool, {
        fastEndpoint: true,
        contents: 'Trả lời đúng 1 từ: OK',
        temperature: 0,
        maxOutputTokens: 128,
      });
      if (!generated.text) {
        res.status(502).json({
          ok: false,
          finishReason: generated.finishReason,
          blockReason: generated.blockReason,
          message: formatEmptyOutputMessage(generated.finishReason, generated.blockReason),
        });
        return;
      }
      res.setHeader('X-AI-Model-Used', generated.model);
      res.json({
        ok: true,
        model: generated.model,
        message: `Kết nối Gia sư AI thành công! (${generated.model})`,
      });
    } catch (err) {
      console.error('[POST /api/ai/test]', sanitizeLogError(err));
      const mapped = mapServerAiError(err);
      res.status(mapped.status).json({ ok: false, code: mapped.code, message: mapped.message });
    }
  });

  // 5. Generate 1 custom FSRS LexicalItem card
  app.post('/api/ai/generate-card', async (req: Request, res: Response) => {
    const body = req.body as { text?: unknown; contextSentence?: unknown };
    const text =
      typeof body?.text === 'string' ? body.text.trim().replace(/\s+/g, ' ') : '';
    const contextSentence =
      typeof body?.contextSentence === 'string'
        ? body.contextSentence.trim().replace(/\s+/g, ' ').slice(0, 260)
        : '';

    if (!text || text.length > 160) {
      res.status(400).json({
        code: 'INVALID_INPUT',
        message: 'Từ hoặc cụm từ cần lưu không hợp lệ (1–160 ký tự).',
      });
      return;
    }

    const cacheKey = makeServerCacheKey('generate-card', [text, contextSentence]);
    const cachedCard = getRamCache<{
      item: ReturnType<typeof parseGeneratedCardJson>;
      model: string;
    }>(cacheKey);
    if (cachedCard) {
      res.setHeader('X-AI-Cache', 'HIT');
      res.setHeader('X-AI-Model-Used', cachedCard.model);
      res.json(cachedCard);
      return;
    }

    const keyPool = resolveKeyPool(req);
    if (!keyPool.hasAnyKey) {
      res.status(503).json({ code: 'NO_API_KEY', message: MSG_NO_KEY });
      return;
    }

    try {
      const ctxLine = contextSentence ? `\nNgữ cảnh: "${contextSentence}"` : '';
      const prompt =
        `Tạo JSON thẻ từ vựng gọn cho "${text}".${ctxLine}\n` +
        `Các trường bắt buộc (viết thật súc tích): term, ipa, pos, cefr (B1|B2|C1|C2), group (SINGLE_WORD|COLLOCATION|PHRASAL_VERB|IDIOM), meaning_vi (1 dòng ngắn), meaning_vi_nuance (<=70 ký tự), example_en (10–15 từ), example_vi, physics_example_en (ngắn hoặc ""), physics_example_vi ("" nếu không có), physics_tag (Nhiệt|Khí|Từ|Hạt nhân|NONE), synonyms (mảng 2–3), antonyms (mảng 0–2), confusable (mảng 1–2), trap_note (1 câu ngắn), trap_type.`;

      const generated = await generateWithResilience(keyPool, {
        fastEndpoint: false,
        contents: prompt,
        systemInstruction: ENGLISH_EXPERT_SYSTEM_INSTRUCTION,
        temperature: 0.15,
        maxOutputTokens: TOKENS_FAST,
        expectJson: true,
        validateText: (raw) => {
          try {
            parseGeneratedCardJson(raw, text);
            return true;
          } catch {
            return false;
          }
        },
      });

      if (!generated.text) {
        res.status(502).json({
          code: 'MODEL_ERROR',
          finishReason: generated.finishReason,
          blockReason: generated.blockReason,
          message: formatEmptyOutputMessage(generated.finishReason, generated.blockReason),
        });
        return;
      }

      const item = parseGeneratedCardJson(generated.text, text);
      const payload = { item, model: generated.model };
      setRamCache(cacheKey, payload);
      res.setHeader('X-AI-Cache', 'MISS');
      res.setHeader('X-AI-Model-Used', generated.model);
      res.json(payload);
    } catch (err) {
      if (
        err instanceof Error &&
        (err.message === 'INVALID_JSON_CARD' || err.message === 'MISSING_MEANING_VI')
      ) {
        res.status(502).json({
          code: 'MODEL_ERROR',
          message: 'Dữ liệu thẻ AI trả về chưa hoàn chỉnh. Vui lòng bấm lưu lại lần nữa.',
        });
        return;
      }
      console.error('[POST /api/ai/generate-card]', sanitizeLogError(err));
      const mapped = mapServerAiError(err);
      res.status(mapped.status).json({ code: mapped.code, message: mapped.message });
    }
  });

  // 6. Compare confused pair
  app.post('/api/ai/compare', async (req: Request, res: Response) => {
    const body = req.body as {
      wrongTerm?: unknown;
      correctTerm?: unknown;
      contextSentence?: unknown;
      vocabContext?: unknown;
    };

    const wrongTerm =
      typeof body?.wrongTerm === 'string'
        ? body.wrongTerm.trim().replace(/\s+/g, ' ')
        : '';
    const correctTerm =
      typeof body?.correctTerm === 'string'
        ? body.correctTerm.trim().replace(/\s+/g, ' ')
        : '';
    const rawContextSentence =
      typeof body?.contextSentence === 'string'
        ? body.contextSentence.trim().slice(0, 500)
        : '';
    const vocabContext = sanitizeServerVocabContext(
      body?.vocabContext,
      rawContextSentence,
    );
    const contextSentence = vocabContext?.contextSentence ?? rawContextSentence;

    if (!wrongTerm || !correctTerm || wrongTerm.length > 160 || correctTerm.length > 160) {
      res.status(400).json({
        code: 'INVALID_INPUT',
        message: 'Cặp từ cần so sánh không hợp lệ.',
      });
      return;
    }

    const cacheKey = makeServerCacheKey('compare', [
      wrongTerm,
      correctTerm,
      contextSentence,
      vocabContextCacheTag(vocabContext),
    ]);
    const cachedCompare = getRamCache<{
      wrongTerm: string;
      correctTerm: string;
      comparison: ComparisonStructured;
      model: string;
    }>(cacheKey);
    if (cachedCompare) {
      res.setHeader('X-AI-Cache', 'HIT');
      res.setHeader('X-AI-Model-Used', cachedCompare.model);
      res.json(cachedCompare);
      return;
    }

    const keyPool = resolveKeyPool(req);
    if (!keyPool.hasAnyKey) {
      res.status(503).json({ code: 'NO_API_KEY', message: MSG_NO_KEY });
      return;
    }

    try {
      const ctxLine = contextSentence ? `\nCâu đang làm: "${contextSentence}"` : '';
      const prompt =
        `So sánh trực diện "${wrongTerm}" (chọn nhầm) và "${correctTerm}" (đáp án đúng).${ctxLine}\n` +
        `Chỉ trả JSON: {"nuanceDiff":"khác sắc thái/ngữ cảnh","collocations":"giới từ & collocation khác nhau","examplePair":"1 câu ví dụ ${wrongTerm} + dịch; 1 câu ${correctTerm} + dịch"}` +
        buildVocabContextBlock(vocabContext) +
        buildLexiconReferenceBlock([correctTerm, wrongTerm]);

      const generated = await generateWithResilience(keyPool, {
        fastEndpoint: false,
        contents: prompt,
        systemInstruction: ENGLISH_EXPERT_SYSTEM_INSTRUCTION,
        temperature: 0.2,
        maxOutputTokens: TOKENS_MEDIUM,
        expectJson: true,
      });

      if (!generated.text) {
        res.status(502).json({
          code: 'MODEL_ERROR',
          finishReason: generated.finishReason,
          blockReason: generated.blockReason,
          message: formatEmptyOutputMessage(generated.finishReason, generated.blockReason),
        });
        return;
      }

      const comparison = parseComparisonJson(generated.text);
      const payload = { wrongTerm, correctTerm, comparison, model: generated.model };
      setRamCache(cacheKey, payload);
      res.setHeader('X-AI-Cache', 'MISS');
      res.setHeader('X-AI-Model-Used', generated.model);
      res.json(payload);
    } catch (err) {
      console.error('[POST /api/ai/compare]', sanitizeLogError(err));
      const mapped = mapServerAiError(err);
      res.status(mapped.status).json({ code: mapped.code, message: mapped.message });
    }
  });

  // 7. Leech Rescue Mnemonic Generator
  app.post('/api/ai/mnemonic', async (req: Request, res: Response) => {
    const body = req.body as {
      term?: unknown;
      meaning?: unknown;
      pos?: unknown;
      trap?: unknown;
      isLeech?: unknown;
      vocabContext?: unknown;
    };

    const term =
      typeof body?.term === 'string' ? body.term.trim().replace(/\s+/g, ' ') : '';
    const meaning =
      typeof body?.meaning === 'string' ? body.meaning.trim().slice(0, 300) : '';
    const pos = typeof body?.pos === 'string' ? body.pos.trim().slice(0, 60) : '';
    const trap = typeof body?.trap === 'string' ? body.trap.trim().slice(0, 300) : '';
    const isLeech = Boolean(body?.isLeech);
    const vocabContext = sanitizeServerVocabContext(body?.vocabContext);

    if (!term || term.length > 160) {
      res.status(400).json({
        code: 'INVALID_INPUT',
        message: 'Từ cần tạo mẹo nhớ không hợp lệ.',
      });
      return;
    }

    const cacheKey = makeServerCacheKey('mnemonic', [
      term,
      meaning,
      pos,
      trap,
      isLeech ? '1' : '0',
      vocabContext?.contextSentence ?? '',
      vocabContextCacheTag(vocabContext),
    ]);
    const cachedMnemonic = getRamCache<{
      term: string;
      mnemonic: string;
      model: string;
    }>(cacheKey);
    if (cachedMnemonic) {
      res.setHeader('X-AI-Cache', 'HIT');
      res.setHeader('X-AI-Model-Used', cachedMnemonic.model);
      res.json(cachedMnemonic);
      return;
    }

    const keyPool = resolveKeyPool(req);
    if (!keyPool.hasAnyKey) {
      res.status(503).json({ code: 'NO_API_KEY', message: MSG_NO_KEY });
      return;
    }

    try {
      const prompt = [
        `Tạo 1 mẹo nhớ ngắn (2–3 câu tiếng Việt) cho "${term}"${pos ? ` (${pos})` : ''}.`,
        meaning ? `Nghĩa: ${meaning}` : '',
        trap ? `Bẫy: ${trap}` : '',
        isLeech ? 'Từ lì hay quên -> chiết tự gốc từ + liên tưởng thật đậm nét.' : 'Ưu tiên chiết tự gốc từ/logic cụm từ + liên tưởng ngắn.',
      ]
        .filter(Boolean)
        .join('\n') + buildVocabContextBlock(vocabContext);

      const generated = await generateWithResilience(keyPool, {
        fastEndpoint: true,
        contents: prompt,
        systemInstruction: ENGLISH_EXPERT_SYSTEM_INSTRUCTION,
        temperature: 0.35,
        maxOutputTokens: TOKENS_FAST,
      });

      if (!generated.text) {
        res.status(502).json({
          code: 'MODEL_ERROR',
          finishReason: generated.finishReason,
          blockReason: generated.blockReason,
          message: formatEmptyOutputMessage(generated.finishReason, generated.blockReason),
        });
        return;
      }

      const payload = { term, mnemonic: generated.text, model: generated.model };
      setRamCache(cacheKey, payload);
      res.setHeader('X-AI-Cache', 'MISS');
      res.setHeader('X-AI-Model-Used', generated.model);
      res.json(payload);
    } catch (err) {
      console.error('[POST /api/ai/mnemonic]', sanitizeLogError(err));
      const mapped = mapServerAiError(err);
      res.status(mapped.status).json({ code: mapped.code, message: mapped.message });
    }
  });

  // 8. Micro-Reading AI Passage Generator
  app.post('/api/ai/micro-reading', async (req: Request, res: Response) => {
    const body = req.body as {
      words?: unknown;
      topic?: unknown;
      levelLabel?: unknown;
    };

    const rawWords = Array.isArray(body?.words) ? body.words : [];
    const words = rawWords
      .filter(
        (w): w is { term: string; meaning?: string; pos?: string } =>
          Boolean(w) &&
          typeof w === 'object' &&
          typeof (w as { term?: unknown }).term === 'string',
      )
      .map((w) => ({
        term: w.term.trim().replace(/\s+/g, ' ').slice(0, 80),
        meaning: typeof w.meaning === 'string' ? w.meaning.trim().slice(0, 120) : '',
        pos: typeof w.pos === 'string' ? w.pos.trim().slice(0, 30) : '',
      }))
      .filter((w) => w.term.length > 0)
      .slice(0, 8);

    const topic =
      typeof body?.topic === 'string' && body.topic.trim().length > 0
        ? body.topic.trim().slice(0, 80)
        : 'Chuẩn đề đọc THPT';
    const levelLabel =
      typeof body?.levelLabel === 'string' && body.levelLabel.trim().length > 0
        ? body.levelLabel.trim().slice(0, 40)
        : 'B2–C1';

    if (words.length < 3) {
      res.status(400).json({
        code: 'INVALID_INPUT',
        message: 'Vui lòng chọn ít nhất 3 từ mục tiêu trước khi tạo bài đọc.',
      });
      return;
    }

    const keyPool = resolveKeyPool(req);
    if (!keyPool.hasAnyKey) {
      res.status(503).json({ code: 'NO_API_KEY', message: MSG_NO_KEY });
      return;
    }

    try {
      const wordListPrompt = words
        .map((w, i) => `${i + 1}. "${w.term}"${w.meaning ? ` (${w.meaning})` : ''}`)
        .join('\n');

      const prompt =
        `Tạo JSON Micro-Reading THPT (${topic}, ${levelLabel}) lồng ghép đủ các từ:\n${wordListPrompt}\n` +
        `Format JSON: {"title":"...","passage":"100-140 từ tiếng Anh, bọc từ mục tiêu bằng **...**","translationVi":"dịch Việt mượt","questions":[{"question":"...","options":["...","...","...","..."],"correctIndex":0,"explanationVi":"giải thích ngắn 1 câu"}]} (đúng 3 câu hỏi gài bẫy THPT).`;

      const generated = await generateWithResilience(keyPool, {
        fastEndpoint: false,
        contents: prompt,
        systemInstruction: ENGLISH_EXPERT_SYSTEM_INSTRUCTION,
        temperature: 0.35,
        maxOutputTokens: TOKENS_READING,
        expectJson: true,
        validateText: (raw) => {
          const obj = safeParseJson<{ passage?: unknown; questions?: unknown }>(raw);
          return Boolean(
            obj &&
              typeof obj.passage === 'string' &&
              obj.passage.trim().length > 40 &&
              Array.isArray(obj.questions) &&
              obj.questions.length > 0,
          );
        },
      });

      if (!generated.text) {
        res.status(502).json({
          code: 'MODEL_ERROR',
          finishReason: generated.finishReason,
          blockReason: generated.blockReason,
          message: formatEmptyOutputMessage(generated.finishReason, generated.blockReason),
        });
        return;
      }

      const parsed = safeParseJson<{
        title?: unknown;
        passage?: unknown;
        translationVi?: unknown;
        questions?: unknown;
      }>(generated.text);
      if (!parsed) {
        res.status(502).json({
          code: 'MODEL_ERROR',
          message: 'Bài đọc AI trả về chưa đúng cấu trúc JSON. Vui lòng thử tạo lại.',
        });
        return;
      }

      const title =
        typeof parsed.title === 'string' && parsed.title.trim().length > 0
          ? parsed.title.trim()
          : `${topic} — Micro-Reading`;
      const passage = typeof parsed.passage === 'string' ? parsed.passage.trim() : '';
      const translationVi =
        typeof parsed.translationVi === 'string' ? parsed.translationVi.trim() : '';

      const rawQuestions = Array.isArray(parsed.questions) ? parsed.questions : [];
      const questions = rawQuestions
        .map((q) => {
          if (!q || typeof q !== 'object') return null;
          const obj = q as {
            question?: unknown;
            options?: unknown;
            correctIndex?: unknown;
            explanationVi?: unknown;
          };
          const qText = typeof obj.question === 'string' ? obj.question.trim() : '';
          const opts = Array.isArray(obj.options)
            ? obj.options
                .filter((o): o is string => typeof o === 'string' && o.trim().length > 0)
                .map((o) => o.trim().replace(/^[A-D][.)]\s+/i, ''))
                .slice(0, 4)
            : [];
          const idxNum = Number(obj.correctIndex);
          const correctIndex =
            Number.isInteger(idxNum) && idxNum >= 0 && idxNum < opts.length ? idxNum : 0;
          const explanationVi =
            typeof obj.explanationVi === 'string' && obj.explanationVi.trim().length > 0
              ? obj.explanationVi.trim()
              : 'Đối chiếu trực tiếp với ý chính trong đoạn văn.';
          if (!qText || opts.length < 2) return null;
          return { question: qText, options: opts, correctIndex, explanationVi };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null)
        .slice(0, 3);

      if (!passage || questions.length === 0) {
        res.status(502).json({
          code: 'MODEL_ERROR',
          finishReason: generated.finishReason,
          blockReason: generated.blockReason,
          message: 'Bài đọc AI trả về thiếu nội dung hoặc câu hỏi. Vui lòng bấm tạo lại.',
        });
        return;
      }

      res.setHeader('X-AI-Model-Used', generated.model);
      res.json({
        title,
        passage,
        translationVi,
        questions,
        targetWords: words.map((w) => w.term),
        topic,
        model: generated.model,
      });
    } catch (err) {
      console.error('[POST /api/ai/micro-reading]', sanitizeLogError(err));
      const mapped = mapServerAiError(err);
      res.status(mapped.status).json({ code: mapped.code, message: mapped.message });
    }
  });

  // 9. Sentence Grading & Upgrade
  app.post('/api/ai/sentence-upgrade', async (req: Request, res: Response) => {
    const body = req.body as {
      term?: unknown;
      meaning?: unknown;
      pos?: unknown;
      sentence?: unknown;
    };

    const term =
      typeof body?.term === 'string' ? body.term.trim().replace(/\s+/g, ' ').slice(0, 120) : '';
    const meaning =
      typeof body?.meaning === 'string' ? body.meaning.trim().slice(0, 200) : '';
    const pos = typeof body?.pos === 'string' ? body.pos.trim().slice(0, 40) : '';
    const sentence =
      typeof body?.sentence === 'string'
        ? body.sentence.trim().replace(/\s+/g, ' ').slice(0, 500)
        : '';

    if (!term || !sentence || sentence.length < 4) {
      res.status(400).json({
        code: 'INVALID_INPUT',
        message: 'Vui lòng nhập một câu tiếng Anh hoàn chỉnh chứa từ mục tiêu.',
      });
      return;
    }

    const keyPool = resolveKeyPool(req);
    if (!keyPool.hasAnyKey) {
      res.status(503).json({ code: 'NO_API_KEY', message: MSG_NO_KEY });
      return;
    }

    try {
      const prompt =
        `Chấm & nâng cấp câu với từ "${term}"${pos ? ` (${pos})` : ''}${meaning ? ` — ${meaning}` : ''}.\n` +
        `Câu học sinh: "${sentence}"\n` +
        `Chỉ trả JSON: {"score":0-10,"feedbackVi":"1-2 câu","hasErrors":true|false,"corrections":"bản sửa + giải thích ngắn","proVersion":"câu B2 tự nhiên giữ từ mục tiêu","hackerVersion":"câu C1-C2 học thuật giữ từ mục tiêu","hackerNotes":["lý do 1","lý do 2"]}`;

      const generated = await generateWithResilience(keyPool, {
        fastEndpoint: false,
        contents: prompt,
        systemInstruction: ENGLISH_EXPERT_SYSTEM_INSTRUCTION,
        temperature: 0.3,
        maxOutputTokens: TOKENS_MEDIUM,
        expectJson: true,
        validateText: (raw) => {
          const obj = safeParseJson<{ proVersion?: unknown; hackerVersion?: unknown }>(raw);
          return Boolean(
            obj &&
              typeof obj.proVersion === 'string' &&
              obj.proVersion.trim().length > 3 &&
              typeof obj.hackerVersion === 'string' &&
              obj.hackerVersion.trim().length > 3,
          );
        },
      });

      if (!generated.text) {
        res.status(502).json({
          code: 'MODEL_ERROR',
          finishReason: generated.finishReason,
          blockReason: generated.blockReason,
          message: formatEmptyOutputMessage(generated.finishReason, generated.blockReason),
        });
        return;
      }

      const parsed = safeParseJson<{
        score?: unknown;
        feedbackVi?: unknown;
        hasErrors?: unknown;
        corrections?: unknown;
        proVersion?: unknown;
        hackerVersion?: unknown;
        hackerNotes?: unknown;
      }>(generated.text);
      if (!parsed) {
        res.status(502).json({
          code: 'MODEL_ERROR',
          message: 'Phản hồi chấm câu AI chưa đúng định dạng JSON. Vui lòng thử lại.',
        });
        return;
      }

      const rawScore = Number(parsed.score);
      const score = Number.isFinite(rawScore) ? Math.max(0, Math.min(10, Math.round(rawScore))) : 6;
      const feedbackVi =
        typeof parsed.feedbackVi === 'string' && parsed.feedbackVi.trim().length > 0
          ? parsed.feedbackVi.trim()
          : 'Câu có ý rõ ràng, có thể trau chuốt thêm collocation để tự nhiên hơn.';
      const hasErrors = Boolean(parsed.hasErrors);
      const corrections =
        typeof parsed.corrections === 'string' && parsed.corrections.trim().length > 0
          ? parsed.corrections.trim()
          : hasErrors
            ? 'Kiểm tra lại giới từ, chia động từ và collocation đi kèm.'
            : 'Câu đúng ngữ pháp và dùng đúng ngữ cảnh, không có lỗi cần sửa.';
      const proVersion = typeof parsed.proVersion === 'string' ? parsed.proVersion.trim() : '';
      const hackerVersion =
        typeof parsed.hackerVersion === 'string' ? parsed.hackerVersion.trim() : '';
      const hackerNotes = toCleanStringArray(parsed.hackerNotes, 4);

      if (!proVersion || !hackerVersion) {
        res.status(502).json({
          code: 'MODEL_ERROR',
          finishReason: generated.finishReason,
          blockReason: generated.blockReason,
          message: 'AI chưa tạo đủ bản nâng cấp Pro/Hacker. Vui lòng thử lại.',
        });
        return;
      }

      res.setHeader('X-AI-Model-Used', generated.model);
      res.json({
        term,
        sentence,
        evaluation: {
          score,
          feedbackVi,
          hasErrors,
          corrections,
          proVersion,
          hackerVersion,
          hackerNotes:
            hackerNotes.length > 0
              ? hackerNotes
              : ['Sử dụng cấu trúc học thuật chặt chẽ và collocation tự nhiên bậc C1–C2.'],
        },
        model: generated.model,
      });
    } catch (err) {
      console.error('[POST /api/ai/sentence-upgrade]', sanitizeLogError(err));
      const mapped = mapServerAiError(err);
      res.status(mapped.status).json({ code: mapped.code, message: mapped.message });
    }
  });

  // Reject unknown /api/* routes cleanly as JSON
  app.all('/api/*', (_req: Request, res: Response) => {
    res.status(404).json({ code: 'NOT_FOUND', message: 'API route not found.' });
  });

  // Global Express JSON error handler (never crash or hang on unexpected exceptions)
  app.use((err: unknown, req: Request, res: Response, _next: NextFunction) => {
    console.error(`[Express Error] ${req.method} ${req.path}:`, sanitizeLogError(err));
    if (res.headersSent) return;
    if (req.path.startsWith('/api/')) {
      const status = extractHttpStatus(err) ?? 500;
      res.status(status).json({
        code: 'SERVER_ERROR',
        message: `Lỗi máy chủ (HTTP ${status}): ${sanitizeLogError(err)}`,
      });
      return;
    }
    res.status(500).send('Internal Server Error');
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
