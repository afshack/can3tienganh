import { FIREBASE_DB_URL, getNormalizedFirebaseDbUrl } from '../config';
import { loadCloudSession } from './cloudSync';
import type {
  ThptExamAnswerOption,
  ThptExamPassage,
  ThptExamPassageType,
  ThptExamQuestion,
  ThptExamRecord,
  ThptExamSet,
  ThptExamVocabRef,
} from '../types/thptExam';

export const THPT_EXAM_SETS_STORAGE_KEY = 'can3_thpt_exam_sets_v1';
export const THPT_EXAM_RECORDS_STORAGE_KEY = 'can3_thpt_exam_records_v1';

const VALID_OPTIONS: readonly ThptExamAnswerOption[] = ['A', 'B', 'C', 'D'];
const VALID_PASSAGE_TYPES: readonly ThptExamPassageType[] = [
  'advertisement',
  'leaflet',
  'gap_clause',
];

const DEFAULT_MINI_EXAM_SET: ThptExamSet = {
  id: 'thpt-sample-mini-01',
  title: 'Đề Mẫu Mini: Gap-Fill & Gap-Clause',
  level: '7.5-8.5',
  description:
    'Đề minh họa ngắn gồm 1 bài Advertisement (2 câu) và 1 bài Gap-Clause (2 câu) để kiểm tra nhanh định dạng làm bài và giải thích bẫy.',
  createdAt: '2026-01-01T00:00:00.000Z',
  passages: [
    {
      id: 'thpt-sample-mini-01-ad',
      type: 'advertisement',
      title: 'SMART STUDY RETREAT 2026',
      subtitle: 'Master Exam Strategies Without Burnout',
      content:
        'Preparing for the national entrance exam can leave many students feeling overwhelmed. At our weekend Smart Study Retreat, experienced mentors will help you (1) ________ full advantage of active recall techniques to retain vocabulary longer. You will also join workshops (2) ________ to sharpen your focus under strict time limits.',
      questions: [
        {
          number: 1,
          options: {
            A: 'take',
            B: 'make',
            C: 'put',
            D: 'bring',
          },
          answer: 'A',
          trapType: 'Collocation B2-C1',
          explanation:
            'Đáp án đúng là A. Cụm cố định "take (full) advantage of something" có nghĩa là tận dụng tối đa điều gì. Bẫy: B (make) thường đi với "make use of", dễ gây nhầm khi dịch nghĩa; C (put) và D (bring) không kết hợp với "advantage" trong ngữ cảnh này.',
          vocabRefs: [
            {
              stt: 1,
              term: 'take full advantage of',
              level: 'B2',
              note: 'tận dụng tối đa',
            },
            {
              stt: 2,
              term: 'active recall',
              level: 'B2',
              note: 'chủ động gợi nhớ',
            },
          ],
        },
        {
          number: 2,
          options: {
            A: 'designing',
            B: 'designed',
            C: 'to design',
            D: 'have designed',
          },
          answer: 'B',
          trapType: 'Rút gọn MĐQH',
          explanation:
            'Đáp án đúng là B. Danh từ "workshops" mang nghĩa bị động ("được thiết kế để..."), nên mệnh đề quan hệ "which are designed" được rút gọn thành quá khứ phân từ "designed". Bẫy: A (designing) là rút gọn chủ động; C (to design) sai sắc thái mục đích bị động; D (have designed) tạo thêm động từ chính trong cùng mệnh đề.',
          vocabRefs: [
            {
              stt: 3,
              term: 'sharpen your focus',
              level: 'B2',
              note: 'rèn giũa sự tập trung',
            },
          ],
        },
      ],
    },
    {
      id: 'thpt-sample-mini-01-gc',
      type: 'gap_clause',
      title: 'Urban Micro-Forests',
      subtitle: 'Restoring Biodiversity in Dense Cities',
      content:
        'As concrete rooftops continue to trap excessive summer heat, city planners are turning vacant lots into dense pockets of native greenery known as micro-forests. (3) ________. Within just three years, these compact ecosystems can grow up to ten times faster than conventional parks and require minimal watering once established. (4) ________, residents living nearby report lower ambient temperatures and noticeably cleaner air during peak traffic hours.',
      questions: [
        {
          number: 3,
          options: {
            A: 'Planted closely together in restored soil, native saplings compete gently for sunlight and develop deep roots.',
            B: 'Whereas conventional lawns need frequent mowing and chemical fertilizers, native saplings grow slowly in winter.',
            C: 'Many city residents still avoid walking past abandoned factories because of rising housing costs.',
            D: 'Having removed all the remaining trees, developers planned to expand the underground parking lot.',
          },
          answer: 'A',
          trapType: 'Liên kết logic',
          explanation:
            'Đáp án đúng là A. Câu (3) giải thích cơ chế giúp "micro-forests" phát triển nhanh gấp 10 lần và ít cần tưới ở câu liền sau. Bẫy: B nêu ý cây con mọc chậm (ngược nghĩa); C lạc đề sang chi phí nhà ở; D nói về việc chặt hết cây làm bãi đỗ xe, mâu thuẫn hoàn toàn với mạch văn.',
          vocabRefs: [
            {
              stt: 4,
              term: 'native greenery',
              level: 'B2',
              note: 'thảm thực vật bản địa',
            },
            {
              stt: 5,
              term: 'ambient temperature',
              level: 'C1',
              note: 'nhiệt độ môi trường xung quanh',
            },
          ],
        },
        {
          number: 4,
          options: {
            A: 'Nevertheless',
            B: 'Consequently',
            C: 'Otherwise',
            D: 'In contrast',
          },
          answer: 'B',
          trapType: 'Từ nối logic',
          explanation:
            'Đáp án đúng là B. "Consequently" (do đó / hệ quả là) nối trực tiếp kết quả tích cực ở mệnh đề sau với tốc độ sinh trưởng hiệu quả của rừng mini ở câu trước. Bẫy: A (Nevertheless) và D (In contrast) mang nghĩa tương phản; C (Otherwise) mang nghĩa điều kiện trái ngược ("nếu không thì").',
          vocabRefs: [
            {
              stt: 6,
              term: 'conventional',
              level: 'B2',
              note: 'truyền thống, thông thường',
            },
          ],
        },
      ],
    },
  ],
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function getStorage(): Storage | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return null;
    }
    return window.localStorage;
  } catch {
    return null;
  }
}

function stripMarkdownCodeFence(rawText: string): string {
  const cleaned = rawText.replace(/^\uFEFF/, '').trim();
  const fencedMatch = cleaned.match(/^```(?:json|JSON)?\s*\n([\s\S]*?)\n?```$/);
  if (fencedMatch && fencedMatch[1] !== undefined) {
    return fencedMatch[1].trim();
  }
  return cleaned;
}

function slugify(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
}

function generateSafeId(prefix: string, hint?: string): string {
  const slug = hint ? slugify(hint) : '';
  const timePart = Date.now().toString(36);
  const randPart = Math.random().toString(36).slice(2, 7);
  return [prefix, slug, `${timePart}-${randPart}`].filter(Boolean).join('-');
}

function normalizeVocabRefs(raw: unknown): ThptExamVocabRef[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const result: ThptExamVocabRef[] = [];
  for (const item of raw) {
    if (!isRecord(item)) continue;
    if (typeof item.term !== 'string' || !item.term.trim()) continue;
    const ref: ThptExamVocabRef = { term: item.term.trim() };
    if (typeof item.stt === 'number' && Number.isFinite(item.stt)) {
      ref.stt = item.stt;
    }
    if (typeof item.level === 'string' && item.level.trim()) {
      ref.level = item.level.trim();
    }
    if (typeof item.note === 'string' && item.note.trim()) {
      ref.note = item.note.trim();
    }
    result.push(ref);
  }
  return result.length > 0 ? result : undefined;
}

function validateQuestion(
  raw: unknown,
  context: string
): { ok: true; value: ThptExamQuestion } | { ok: false; error: string } {
  if (!isRecord(raw)) {
    return { ok: false, error: `${context}: câu hỏi phải là một object JSON.` };
  }

  const questionNumber = raw.number;
  if (typeof questionNumber !== 'number' || !Number.isFinite(questionNumber)) {
    return {
      ok: false,
      error: `${context}: thiếu hoặc sai trường "number" (phải là số nguyên, ví dụ 1, 2, 3...).`,
    };
  }

  if (!isRecord(raw.options)) {
    return {
      ok: false,
      error: `${context}, câu ${questionNumber}: thiếu object "options" chứa 4 phương án A, B, C, D.`,
    };
  }

  const normalizedOptions: Record<ThptExamAnswerOption, string> = {
    A: '',
    B: '',
    C: '',
    D: '',
  };

  for (const key of VALID_OPTIONS) {
    const val = raw.options[key];
    if (typeof val !== 'string' || !val.trim()) {
      return {
        ok: false,
        error: `${context}, câu ${questionNumber}: thiếu phương án "options.${key}" (phải là chuỗi không rỗng).`,
      };
    }
    normalizedOptions[key] = val.trim();
  }

  const rawAnswer =
    typeof raw.answer === 'string' ? raw.answer.trim().toUpperCase() : '';
  if (!VALID_OPTIONS.includes(rawAnswer as ThptExamAnswerOption)) {
    return {
      ok: false,
      error: `${context}, câu ${questionNumber}: trường "answer" không hợp lệ (chỉ chấp nhận "A", "B", "C" hoặc "D").`,
    };
  }

  const trapType =
    typeof raw.trapType === 'string' && raw.trapType.trim()
      ? raw.trapType.trim()
      : 'Tổng hợp';

  const explanation =
    typeof raw.explanation === 'string' ? raw.explanation.trim() : '';

  const vocabRefs = normalizeVocabRefs(raw.vocabRefs);

  const question: ThptExamQuestion = {
    number: Math.trunc(questionNumber),
    options: normalizedOptions,
    answer: rawAnswer as ThptExamAnswerOption,
    trapType,
    explanation,
  };
  if (vocabRefs) {
    question.vocabRefs = vocabRefs;
  }

  return { ok: true, value: question };
}

function validatePassage(
  raw: unknown,
  setLabel: string,
  passageIndex: number,
  parentId: string,
  usedIds: Set<string>
): { ok: true; value: ThptExamPassage } | { ok: false; error: string } {
  const context = `${setLabel}, đoạn #${passageIndex + 1}`;
  if (!isRecord(raw)) {
    return { ok: false, error: `${context}: đoạn văn phải là một object JSON.` };
  }

  const rawType = typeof raw.type === 'string' ? raw.type.trim() : '';
  if (!VALID_PASSAGE_TYPES.includes(rawType as ThptExamPassageType)) {
    return {
      ok: false,
      error: `${context}: trường "type" không hợp lệ (chỉ chấp nhận "advertisement", "leaflet" hoặc "gap_clause").`,
    };
  }

  const title =
    typeof raw.title === 'string' && raw.title.trim() ? raw.title.trim() : '';
  if (!title) {
    return {
      ok: false,
      error: `${context}: thiếu trường "title" (tiêu đề đoạn văn).`,
    };
  }

  const content =
    typeof raw.content === 'string' && raw.content.trim()
      ? raw.content.trim()
      : '';
  if (!content) {
    return {
      ok: false,
      error: `${context}: thiếu trường "content" (nội dung đoạn văn chứa chỗ trống).`,
    };
  }

  if (!Array.isArray(raw.questions) || raw.questions.length === 0) {
    return {
      ok: false,
      error: `${context}: thiếu mảng "questions" hoặc mảng đang rỗng.`,
    };
  }

  const questions: ThptExamQuestion[] = [];
  for (let i = 0; i < raw.questions.length; i += 1) {
    const qResult = validateQuestion(raw.questions[i], `${context}, mục #${i + 1}`);
    if (!qResult.ok) return qResult;
    questions.push(qResult.value);
  }

  let passageId =
    typeof raw.id === 'string' && raw.id.trim()
      ? raw.id.trim()
      : `${parentId}-p${passageIndex + 1}`;
  if (usedIds.has(passageId)) {
    passageId = generateSafeId(`${parentId}-p${passageIndex + 1}`);
  }
  usedIds.add(passageId);

  const passage: ThptExamPassage = {
    id: passageId,
    type: rawType as ThptExamPassageType,
    title,
    content,
    questions,
  };

  if (typeof raw.subtitle === 'string' && raw.subtitle.trim()) {
    passage.subtitle = raw.subtitle.trim();
  }

  return { ok: true, value: passage };
}

function validateExamSet(
  raw: unknown,
  setIndex: number
): { ok: true; value: ThptExamSet } | { ok: false; error: string } {
  const setLabel = `Đề #${setIndex + 1}`;
  if (!isRecord(raw)) {
    return { ok: false, error: `${setLabel}: mỗi đề thi phải là một object JSON.` };
  }

  const title =
    typeof raw.title === 'string' && raw.title.trim() ? raw.title.trim() : '';
  if (!title) {
    return {
      ok: false,
      error: `${setLabel}: thiếu trường "title" (tên bộ đề).`,
    };
  }

  if (!Array.isArray(raw.passages) || raw.passages.length === 0) {
    return {
      ok: false,
      error: `${setLabel} ("${title}"): thiếu mảng "passages" hoặc mảng đang rỗng.`,
    };
  }

  const id =
    typeof raw.id === 'string' && raw.id.trim()
      ? raw.id.trim()
      : generateSafeId('thpt-exam', title);

  const usedPassageIds = new Set<string>();
  const passages: ThptExamPassage[] = [];
  for (let i = 0; i < raw.passages.length; i += 1) {
    const pResult = validatePassage(
      raw.passages[i],
      `${setLabel} ("${title}")`,
      i,
      id,
      usedPassageIds
    );
    if (!pResult.ok) return pResult;
    passages.push(pResult.value);
  }

  const level =
    typeof raw.level === 'string' && raw.level.trim()
      ? raw.level.trim()
      : '7.5-8.5';

  const examSet: ThptExamSet = {
    id,
    title,
    level,
    passages,
  };

  if (typeof raw.description === 'string' && raw.description.trim()) {
    examSet.description = raw.description.trim();
  }
  if (typeof raw.createdAt === 'string' && raw.createdAt.trim()) {
    examSet.createdAt = raw.createdAt.trim();
  } else {
    examSet.createdAt = new Date().toISOString();
  }

  return { ok: true, value: examSet };
}

export function validateAndParseExamJson(
  rawText: string
): { ok: true; sets: ThptExamSet[] } | { ok: false; error: string } {
  if (typeof rawText !== 'string' || !rawText.trim()) {
    return { ok: false, error: 'Nội dung JSON đang trống. Vui lòng dán dữ liệu đề thi.' };
  }

  const jsonText = stripMarkdownCodeFence(rawText);
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch (err) {
    const detail = err instanceof Error ? err.message : 'cú pháp không hợp lệ';
    return {
      ok: false,
      error: `Không thể đọc JSON (${detail}). Vui lòng kiểm tra dấu ngoặc, dấu phẩy và dấu nháy kép.`,
    };
  }

  const items: unknown[] = Array.isArray(parsed)
    ? parsed
    : isRecord(parsed)
      ? [parsed]
      : [];

  if (items.length === 0) {
    return {
      ok: false,
      error:
        'Dữ liệu phải là một object đề thi hoặc mảng gồm ít nhất 1 đề thi hợp lệ.',
    };
  }

  const sets: ThptExamSet[] = [];
  for (let i = 0; i < items.length; i += 1) {
    const result = validateExamSet(items[i], i);
    if (!result.ok) return result;
    sets.push(result.value);
  }

  return { ok: true, sets };
}

function readUserExamSets(): ThptExamSet[] {
  const storage = getStorage();
  if (!storage) return [];
  try {
    const raw = storage.getItem(THPT_EXAM_SETS_STORAGE_KEY);
    if (!raw) return [];
    const result = validateAndParseExamJson(raw);
    return result.ok ? result.sets : [];
  } catch {
    return [];
  }
}

function writeUserExamSets(sets: ThptExamSet[]): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.setItem(THPT_EXAM_SETS_STORAGE_KEY, JSON.stringify(sets));
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

function mergeSetsById(groups: ThptExamSet[][]): ThptExamSet[] {
  const byId = new Map<string, ThptExamSet>();
  for (const group of groups) {
    for (const set of group) {
      byId.set(set.id, set);
    }
  }
  return Array.from(byId.values());
}

function cloneDefaultSampleSet(): ThptExamSet {
  return {
    ...DEFAULT_MINI_EXAM_SET,
    passages: DEFAULT_MINI_EXAM_SET.passages.map((passage) => ({
      ...passage,
      questions: passage.questions.map((question) => ({
        ...question,
        options: { ...question.options },
        vocabRefs: question.vocabRefs
          ? question.vocabRefs.map((ref) => ({ ...ref }))
          : undefined,
      })),
    })),
  };
}

export const DEFAULT_SAMPLE_EXAM_ID = DEFAULT_MINI_EXAM_SET.id;

export interface SharedExamFetchResult {
  sets: ThptExamSet[];
  error: string | null;
}

let lastCloudExamError: string | null = null;

export function getLastCloudExamError(): string | null {
  return lastCloudExamError;
}

function getSharedExamsReadEndpoint(): string {
  const baseUrl = FIREBASE_DB_URL.trim().replace(/\/+$/, '');
  if (!baseUrl) return '';
  return `${baseUrl}/shared_thpt_exams.json`;
}

function extractRawExamItemsFromFirebasePayload(data: unknown): unknown[] {
  if (data === null || data === undefined) {
    return [];
  }

  if (Array.isArray(data)) {
    return data.filter((item) => item !== null && item !== undefined);
  }

  if (!isRecord(data)) {
    return [];
  }

  // Shape: { sets: ThptExamSet[] | Record<string, ThptExamSet> }
  if ('sets' in data && data.sets !== null && data.sets !== undefined) {
    if (Array.isArray(data.sets)) {
      return data.sets.filter((item) => item !== null && item !== undefined);
    }
    if (isRecord(data.sets)) {
      return Object.values(data.sets).filter(
        (item) => item !== null && item !== undefined
      );
    }
  }

  // Shape: single exam object with passages array
  if (Array.isArray(data.passages)) {
    return [data];
  }

  // Shape: object map directly keyed by exam ID or numeric string keys
  return Object.values(data).filter(
    (item) => isRecord(item) && Array.isArray(item.passages)
  );
}

export async function fetchSharedExamSetsFromCloud(): Promise<SharedExamFetchResult> {
  const endpoint = getSharedExamsReadEndpoint();
  if (!endpoint) {
    const error = 'Chưa cấu hình FIREBASE_DB_URL để tải kho đề chung.';
    console.warn('[THPT Exam Storage]', error);
    return { sets: [], error };
  }

  try {
    // Do NOT attach ?auth=... on public GET read (.read: true);
    // an empty or expired token makes Firebase reject the request with 401.
    const response = await fetch(endpoint, {
      method: 'GET',
      cache: 'no-store',
    });

    if (!response.ok) {
      const error =
        response.status === 401 || response.status === 403
          ? `Firebase từ chối quyền đọc kho đề chung (HTTP ${response.status}). Kiểm tra lại Rules .read: true.`
          : `Không thể tải kho đề chung từ Firebase (HTTP ${response.status}).`;
      console.warn('[THPT Exam Storage]', error);
      return { sets: [], error };
    }

    const rawText = await response.text();
    const cleaned = rawText.replace(/^\uFEFF/, '').trim();
    if (!cleaned || cleaned === 'null') {
      return { sets: [], error: null };
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(cleaned);
    } catch (parseErr) {
      const detail =
        parseErr instanceof Error ? parseErr.message : 'JSON không hợp lệ';
      const error = `Dữ liệu kho đề chung không đúng định dạng JSON (${detail}).`;
      console.warn('[THPT Exam Storage]', error);
      return { sets: [], error };
    }

    const rawItems = extractRawExamItemsFromFirebasePayload(parsed);
    const validSets: ThptExamSet[] = [];

    for (let i = 0; i < rawItems.length; i += 1) {
      const validated = validateExamSet(rawItems[i], i);
      if (validated.ok) {
        if (validated.value.id !== DEFAULT_SAMPLE_EXAM_ID) {
          validSets.push(validated.value);
        }
      } else {
        console.warn(
          '[THPT Exam Storage] Bỏ qua 1 đề không hợp lệ từ kho chung:',
          validated.error
        );
      }
    }

    return { sets: validSets, error: null };
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    const error = `Lỗi mạng khi tải kho đề chung từ Firebase: ${detail}`;
    console.warn('[THPT Exam Storage]', error);
    return { sets: [], error };
  }
}

export async function loadAllExamSets(): Promise<ThptExamSet[]> {
  const [bundledSets, cloudResult] = await Promise.all([
    (async (): Promise<ThptExamSet[]> => {
      try {
        const response = await fetch('/data/thpt_exam_sets.json', {
          cache: 'no-store',
        });
        if (response.ok) {
          const text = await response.text();
          const parsed = validateAndParseExamJson(text);
          if (parsed.ok) {
            return parsed.sets;
          }
        }
      } catch {
        // Silent fallback when /data/thpt_exam_sets.json does not exist or fails
      }
      return [];
    })(),
    fetchSharedExamSetsFromCloud(),
  ]);

  lastCloudExamError = cloudResult.error;

  const userSets = readUserExamSets();
  const realSets = mergeSetsById([
    bundledSets,
    cloudResult.sets,
    userSets,
  ]).filter((set) => set.id !== DEFAULT_SAMPLE_EXAM_ID);

  if (realSets.length > 0) {
    return realSets;
  }

  return [cloneDefaultSampleSet()];
}

export async function exportExamSetsToFile(): Promise<number> {
  const allSets = await loadAllExamSets();
  const realSets = allSets.filter((set) => set.id !== DEFAULT_SAMPLE_EXAM_ID);

  if (realSets.length === 0) {
    return 0;
  }

  if (typeof document === 'undefined' || typeof URL === 'undefined') {
    return 0;
  }

  const jsonContent = JSON.stringify(realSets, null, 2);
  const blob = new Blob([jsonContent], {
    type: 'application/json;charset=utf-8',
  });
  const objectUrl = URL.createObjectURL(blob);

  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = 'thpt_exam_sets.json';
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);

  window.setTimeout(() => {
    URL.revokeObjectURL(objectUrl);
  }, 1000);

  return realSets.length;
}

export async function publishExamSetsToCloud(
  sets?: ThptExamSet[]
): Promise<{ count: number; updatedAt: string }> {
  const dbUrl = getNormalizedFirebaseDbUrl();
  if (!dbUrl) {
    throw new Error('Chưa cấu hình FIREBASE_DB_URL để đồng bộ kho chung.');
  }

  const candidateSets = sets ? sets : await loadAllExamSets();
  const localRealSets = mergeSetsById([candidateSets]).filter(
    (set) => set.id !== DEFAULT_SAMPLE_EXAM_ID
  );

  if (localRealSets.length === 0) {
    throw new Error('Chưa có đề thật nào để đẩy lên kho chung.');
  }

  const session = loadCloudSession();
  const authToken =
    session && session.idToken && session.expiresAt > Date.now()
      ? session.idToken
      : '';
  const writeEndpoint = authToken
    ? `${dbUrl}/shared_thpt_exams.json?auth=${encodeURIComponent(authToken)}`
    : `${dbUrl}/shared_thpt_exams.json`;

  const remoteResult = await fetchSharedExamSetsFromCloud();
  const remoteSets = remoteResult.sets;

  const mergedSets = mergeSetsById([remoteSets, localRealSets]).filter(
    (set) => set.id !== DEFAULT_SAMPLE_EXAM_ID
  );

  const putRes = await fetch(writeEndpoint, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(mergedSets, null, 2),
  });

  if (!putRes.ok) {
    if (putRes.status === 401 || putRes.status === 403) {
      throw new Error(
        'Không có quyền ghi lên kho chung Firebase (vui lòng đăng nhập hoặc kiểm tra Rules).'
      );
    }
    throw new Error(
      `Không thể đẩy đề lên kho chung (HTTP ${putRes.status}).`
    );
  }

  return {
    count: mergedSets.length,
    updatedAt: new Date().toISOString(),
  };
}

export function loadUserExamSets(): ThptExamSet[] {
  return readUserExamSets();
}

export function saveImportedExamSets(newSets: ThptExamSet[]): ThptExamSet[] {
  const existing = readUserExamSets();
  const merged = mergeSetsById([existing, newSets]);
  writeUserExamSets(merged);
  return merged;
}

export function deleteUserExamSet(examId: string): boolean {
  const existing = readUserExamSets();
  const next = existing.filter((set) => set.id !== examId);
  if (next.length === existing.length) {
    return false;
  }
  writeUserExamSets(next);
  return true;
}

export function loadExamRecords(): Record<string, ThptExamRecord> {
  const storage = getStorage();
  if (!storage) return {};
  try {
    const raw = storage.getItem(THPT_EXAM_RECORDS_STORAGE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) return {};

    const clean: Record<string, ThptExamRecord> = {};
    for (const [key, value] of Object.entries(parsed)) {
      if (!isRecord(value)) continue;
      if (typeof value.examId !== 'string') continue;
      clean[key] = {
        examId: value.examId,
        attempts:
          typeof value.attempts === 'number' && Number.isFinite(value.attempts)
            ? value.attempts
            : 0,
        bestCorrect:
          typeof value.bestCorrect === 'number' && Number.isFinite(value.bestCorrect)
            ? value.bestCorrect
            : 0,
        totalQuestions:
          typeof value.totalQuestions === 'number' &&
          Number.isFinite(value.totalQuestions)
            ? value.totalQuestions
            : 0,
        bestScore10:
          typeof value.bestScore10 === 'number' && Number.isFinite(value.bestScore10)
            ? value.bestScore10
            : 0,
        bestDurationSec:
          typeof value.bestDurationSec === 'number' &&
          Number.isFinite(value.bestDurationSec)
            ? value.bestDurationSec
            : 0,
        lastPlayedAt:
          typeof value.lastPlayedAt === 'string' ? value.lastPlayedAt : '',
        wrongQuestionNumbers: Array.isArray(value.wrongQuestionNumbers)
          ? value.wrongQuestionNumbers.filter(
              (n): n is number => typeof n === 'number' && Number.isFinite(n)
            )
          : [],
      };
    }
    return clean;
  } catch {
    return {};
  }
}

export interface SaveExamAttemptInput {
  examId: string;
  correctCount: number;
  totalQuestions: number;
  durationSec: number;
  wrongQuestionNumbers: number[];
  playedAt?: string;
}

export function saveExamAttemptRecord(
  input: SaveExamAttemptInput
): ThptExamRecord {
  const records = loadExamRecords();
  const prev = records[input.examId];
  const safeTotal = Math.max(0, Math.trunc(input.totalQuestions));
  const safeCorrect = Math.min(safeTotal, Math.max(0, Math.trunc(input.correctCount)));
  const safeDuration = Math.max(0, Math.round(input.durationSec));
  const score10 =
    safeTotal > 0 ? Math.round((safeCorrect / safeTotal) * 1000) / 100 : 0;

  const uniqueWrong = Array.from(
    new Set(
      input.wrongQuestionNumbers
        .filter((n) => typeof n === 'number' && Number.isFinite(n))
        .map((n) => Math.trunc(n))
    )
  ).sort((a, b) => a - b);

  const isBetterScore = !prev || score10 > prev.bestScore10;
  const isSameScoreFaster =
    Boolean(prev) &&
    score10 === prev.bestScore10 &&
    safeDuration < prev.bestDurationSec;

  const nextRecord: ThptExamRecord = {
    examId: input.examId,
    attempts: prev ? prev.attempts + 1 : 1,
    bestCorrect: prev ? Math.max(prev.bestCorrect, safeCorrect) : safeCorrect,
    totalQuestions: safeTotal,
    bestScore10: isBetterScore ? score10 : prev.bestScore10,
    bestDurationSec:
      isBetterScore || isSameScoreFaster ? safeDuration : prev.bestDurationSec,
    lastPlayedAt: input.playedAt ?? new Date().toISOString(),
    wrongQuestionNumbers: uniqueWrong,
  };

  records[input.examId] = nextRecord;

  const storage = getStorage();
  if (storage) {
    try {
      storage.setItem(THPT_EXAM_RECORDS_STORAGE_KEY, JSON.stringify(records));
    } catch {
      // Ignore storage quota or private browsing errors
    }
  }

  return nextRecord;
}

export function getExamJsonTemplate(): string {
  const template: ThptExamSet = {
    id: 'thpt-custom-01',
    title: 'Đề Luyện THPT Tự Nạp #01',
    level: '8.0-9.0',
    description: 'Mẫu chuẩn gồm 1 đoạn Advertisement và 1 đoạn Gap-Clause.',
    passages: [
      {
        id: 'thpt-custom-01-ad',
        type: 'advertisement',
        title: 'GREEN CAMPUS INITIATIVE',
        subtitle: 'Join Our Zero-Waste Week',
        content:
          'Ready to cut down on single-use plastic? Our student union invites you to (1) ________ part in the Zero-Waste Week starting this Monday. Bring a reusable bottle to receive discounts at the campus café.',
        questions: [
          {
            number: 1,
            options: {
              A: 'take',
              B: 'make',
              C: 'give',
              D: 'keep',
            },
            answer: 'A',
            trapType: 'Collocation',
            explanation:
              'Đáp án đúng là A. Cụm "take part in" nghĩa là tham gia vào. Các động từ make, give, keep không đi với "part in".',
            vocabRefs: [
              {
                stt: 1,
                term: 'take part in',
                level: 'B1',
                note: 'tham gia vào',
              },
            ],
          },
        ],
      },
      {
        id: 'thpt-custom-01-gc',
        type: 'gap_clause',
        title: 'Community Reading Corners',
        content:
          'Small neighborhood libraries are quietly reviving the habit of reading print books. (2) ________. As a result, more families spend their weekends swapping stories together.',
        questions: [
          {
            number: 2,
            options: {
              A: 'Stocked with donated novels and children’s magazines, these cozy corners welcome visitors free of charge.',
              B: 'Traffic congestion near the central station has doubled over the past decade.',
              C: 'Unlike paper dictionaries, most smartphones are charged every evening.',
              D: 'Closing public spaces early prevented residents from exercising outdoors.',
            },
            answer: 'A',
            trapType: 'Liên kết logic',
            explanation:
              'Đáp án đúng là A vì bổ sung thông tin trực tiếp về đặc điểm của các góc đọc sách cộng đồng, dẫn tới hệ quả ở câu sau.',
            vocabRefs: [
              {
                stt: 2,
                term: 'revive',
                level: 'B2',
                note: 'làm sống lại, khôi phục',
              },
            ],
          },
        ],
      },
    ],
  };

  return JSON.stringify(template, null, 2);
}
