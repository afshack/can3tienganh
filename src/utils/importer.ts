import JSZip from 'jszip';
import type {
  CefrLevel,
  LexicalGroup,
  LexicalItem,
  PhysicsTag,
} from '../types';

export type ImportFileFormat = 'docx' | 'html' | 'json';

export interface ImportedFileStat {
  fileName: string;
  format: ImportFileFormat;
  parsedCount: number;
  error?: string;
}

export interface ImportPreviewReport {
  items: LexicalItem[];
  totalRawRows: number;
  uniqueCount: number;
  duplicateCount: number;
  filesProcessed: ImportedFileStat[];
  cefrDistribution: Record<CefrLevel, number>;
  groupDistribution: Record<LexicalGroup, number>;
  physicsDistribution: Record<PhysicsTag, number>;
}

export interface CanonicalTopicDef {
  num: number;
  cd: string;
  topic: string;
  ranges: ReadonlyArray<readonly [number, number]>;
}

/**
 * 10 unified Vietnamese thematic fields for the 001–2000 vocabulary decks
 * (Pack 1: 001–1000 & Pack 2: 1001–2000 = 2 volumes × 10 topics × 50 entries).
 */
export const CANONICAL_TOPICS: readonly CanonicalTopicDef[] = [
  {
    num: 1,
    cd: 'CĐ 1',
    topic: 'Môi trường & Chính sách Khí hậu',
    ranges: [
      [1, 60],
      [521, 568],
      [1001, 1050],
      [1501, 1550],
    ],
  },
  {
    num: 2,
    cd: 'CĐ 2',
    topic: 'Công nghệ, AI & Đạo đức Thuật toán',
    ranges: [
      [61, 120],
      [569, 616],
      [1051, 1100],
      [1551, 1600],
    ],
  },
  {
    num: 3,
    cd: 'CĐ 3',
    topic: 'Tài chính Cá nhân & Kinh tế Hành vi',
    ranges: [
      [121, 180],
      [617, 664],
      [1101, 1150],
      [1601, 1650],
    ],
  },
  {
    num: 4,
    cd: 'CĐ 4',
    topic: 'Giáo dục & Khoa học Nhận thức',
    ranges: [
      [181, 240],
      [665, 712],
      [1151, 1200],
      [1651, 1700],
    ],
  },
  {
    num: 5,
    cd: 'CĐ 5',
    topic: 'Truyền thông, Mạng xã hội & Tin tức',
    ranges: [
      [241, 290],
      [713, 760],
      [1201, 1250],
      [1701, 1750],
    ],
  },
  {
    num: 6,
    cd: 'CĐ 6',
    topic: 'Sức khỏe, Nhịp sinh học & Tâm lý',
    ranges: [
      [291, 340],
      [761, 808],
      [1251, 1300],
      [1751, 1800],
    ],
  },
  {
    num: 7,
    cd: 'CĐ 7',
    topic: 'Nghề nghiệp, Lao động & Năng suất',
    ranges: [
      [341, 390],
      [809, 856],
      [1301, 1350],
      [1801, 1850],
    ],
  },
  {
    num: 8,
    cd: 'CĐ 8',
    topic: 'Đô thị hóa, Giao thông & Cộng đồng',
    ranges: [
      [391, 440],
      [857, 904],
      [1351, 1400],
      [1851, 1900],
    ],
  },
  {
    num: 9,
    cd: 'CĐ 9',
    topic: 'Khoa học, Nghiên cứu & Đạo đức Sinh học',
    ranges: [
      [441, 480],
      [905, 952],
      [1401, 1450],
      [1901, 1950],
    ],
  },
  {
    num: 10,
    cd: 'CĐ 10',
    topic: 'Văn hóa, Du lịch & Ngoại giao Toàn cầu',
    ranges: [
      [481, 520],
      [953, 1000],
      [1451, 1500],
      [1951, 2000],
    ],
  },
] as const;

export function getCanonicalTopicByCdNumber(
  num: number,
): { cd: string; topic: string } | null {
  const found = CANONICAL_TOPICS.find((t) => t.num === num);
  return found ? { cd: found.cd, topic: found.topic } : null;
}

export function getCanonicalTopicByStt(
  stt: number,
): { cd: string; topic: string } | null {
  if (!Number.isFinite(stt) || stt < 1 || stt > 2000) return null;
  for (const def of CANONICAL_TOPICS) {
    for (const [start, end] of def.ranges) {
      if (stt >= start && stt <= end) {
        return { cd: def.cd, topic: def.topic };
      }
    }
  }
  return null;
}

/**
 * Resolves unified cd/topic:
 * - If detected heading matches CĐ 1..10, maps cleanly to the 10 canonical Vietnamese fields.
 * - For 001–2000 items without a detected heading, falls back to the STT range table.
 * - For future decks (STT > 2000 and CĐ > 10): preserves the exact heading extracted from the file.
 */
export function resolveTopicForItem(
  stt: number,
  detected: { num: number; cd: string; topic: string } | null,
): { cd: string; topic: string } {
  if (detected && detected.num >= 1 && detected.num <= 10) {
    const byCd = getCanonicalTopicByCdNumber(detected.num);
    if (byCd) return byCd;
  }

  if (stt >= 1 && stt <= 2000) {
    const byStt = getCanonicalTopicByStt(stt);
    if (byStt) return byStt;
  }

  if (detected) {
    return {
      cd: detected.cd,
      topic: detected.topic,
    };
  }

  return {
    cd: 'CĐ 1',
    topic: CANONICAL_TOPICS[0].topic,
  };
}

const VALID_CEFR = new Set<CefrLevel>(['B1', 'B2', 'C1', 'C2']);
const PHYSICS_CANONICAL: Record<string, PhysicsTag> = {
  nhiệt: 'Nhiệt',
  khí: 'Khí',
  từ: 'Từ',
  'hạt nhân': 'Hạt nhân',
};

const OPTIONAL_PREPOSITION_TOKENS = new Set([
  'on',
  'of',
  'to',
  'with',
  'for',
  'about',
  'in',
  'into',
  'at',
  'from',
  'by',
  'over',
  'up',
  'out',
  'off',
  'down',
  'against',
  'under',
  'through',
  'as',
  'between',
  'among',
  'around',
  'upon',
  'toward',
  'towards',
  'onto',
]);

const UK_US_EXACT_PAIRS: ReadonlyArray<readonly [string, string]> = [
  ['color', 'colour'],
  ['colors', 'colours'],
  ['colored', 'coloured'],
  ['coloring', 'colouring'],
  ['colorful', 'colourful'],
  ['labor', 'labour'],
  ['labors', 'labours'],
  ['labored', 'laboured'],
  ['laboring', 'labouring'],
  ['fiber', 'fibre'],
  ['fibers', 'fibres'],
  ['behavior', 'behaviour'],
  ['behaviors', 'behaviours'],
  ['behavioral', 'behavioural'],
  ['favor', 'favour'],
  ['favors', 'favours'],
  ['favorable', 'favourable'],
  ['honor', 'honour'],
  ['center', 'centre'],
  ['centers', 'centres'],
  ['meter', 'metre'],
  ['meters', 'metres'],
  ['defense', 'defence'],
  ['offense', 'offence'],
  ['license', 'licence'],
  ['analyze', 'analyse'],
  ['analyzes', 'analyses'],
  ['analyzed', 'analysed'],
  ['analyzing', 'analysing'],
  ['catalyze', 'catalyse'],
  ['program', 'programme'],
  ['gray', 'grey'],
  ['neighbor', 'neighbour'],
  ['neighborhood', 'neighbourhood'],
  ['vapor', 'vapour'],
  ['aluminum', 'aluminium'],
];

const NO_ANTONYM_PATTERN =
  /không\s+có\s+trái\s+nghĩa|không\s+có\s+tn|none|n\/a|^[-–—]+$/i;

function cleanWhitespace(text: string): string {
  return text
    .replace(/\u00A0/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/\s*\n\s*/g, '\n')
    .trim();
}

function cleanSingleLine(text: string): string {
  return text
    .replace(/\u00A0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Generates UK/US spelling variants (-ize/-ise, color/colour, labor/labour, fiber/fibre, etc.)
 */
export function expandSpellingVariants(forms: readonly string[]): string[] {
  const result = new Set<string>();

  const addWithVariants = (phrase: string) => {
    const clean = cleanSingleLine(phrase);
    if (!clean) return;
    result.add(clean);

    let swappedToUk = clean;
    let swappedToUs = clean;
    for (const [us, uk] of UK_US_EXACT_PAIRS) {
      const usRe = new RegExp(`\\b${us}\\b`, 'gi');
      const ukRe = new RegExp(`\\b${uk}\\b`, 'gi');
      swappedToUk = swappedToUk.replace(usRe, (m) =>
        m[0] === m[0].toUpperCase() ? uk[0].toUpperCase() + uk.slice(1) : uk,
      );
      swappedToUs = swappedToUs.replace(ukRe, (m) =>
        m[0] === m[0].toUpperCase() ? us[0].toUpperCase() + us.slice(1) : us,
      );
    }
    if (swappedToUk !== clean) result.add(swappedToUk);
    if (swappedToUs !== clean) result.add(swappedToUs);

    const suffixes: ReadonlyArray<readonly [RegExp, string, RegExp, string]> = [
      [/([a-z]{3,})ize\b/gi, '$1ise', /([a-z]{3,})ise\b/gi, '$1ize'],
      [/([a-z]{3,})izes\b/gi, '$1ises', /([a-z]{3,})ises\b/gi, '$1izes'],
      [/([a-z]{3,})ized\b/gi, '$1ised', /([a-z]{3,})ised\b/gi, '$1ized'],
      [/([a-z]{3,})izing\b/gi, '$1ising', /([a-z]{3,})ising\b/gi, '$1izing'],
      [
        /([a-z]{3,})ization\b/gi,
        '$1isation',
        /([a-z]{3,})isation\b/gi,
        '$1ization',
      ],
      [
        /([a-z]{3,})izations\b/gi,
        '$1isations',
        /([a-z]{3,})isations\b/gi,
        '$1izations',
      ],
    ];

    const currentSnapshot = Array.from(result);
    for (const base of currentSnapshot) {
      for (const [usRe, ukRep, ukRe, usRep] of suffixes) {
        if (usRe.test(base)) {
          result.add(base.replace(usRe, ukRep));
        }
        if (ukRe.test(base)) {
          result.add(base.replace(ukRe, usRep));
        }
      }
    }
  };

  for (const f of forms) {
    addWithVariants(f);
  }

  return Array.from(result);
}

function mapPosToGroup(posRaw: string): LexicalGroup {
  const norm = posRaw.trim().toLowerCase();
  if (norm === 'collocation' || norm.includes('colloc')) return 'COLLOCATION';
  if (norm === 'phrasal verb' || norm.includes('phrasal')) return 'PHRASAL_VERB';
  if (norm === 'idiom') return 'IDIOM';
  return 'SINGLE_WORD';
}

function parseCol1TermMeta(col1Text: string): {
  term: string;
  accepted_forms: string[];
  pos: string;
  cefr: CefrLevel;
  group: LexicalGroup;
} {
  let working = cleanSingleLine(col1Text);
  let pos = 'v';
  let cefr: CefrLevel = 'B2';
  let group: LexicalGroup = 'SINGLE_WORD';

  const trailingMetaRegex =
    /\((collocation|phrasal verb|idiom|n|v|adj|adv)\s*,\s*(B1|B2|C1|C2)\)\s*$/i;
  const metaMatch = working.match(trailingMetaRegex);

  if (metaMatch) {
    pos = metaMatch[1].toLowerCase().trim();
    const matchedCefr = metaMatch[2].toUpperCase() as CefrLevel;
    cefr = VALID_CEFR.has(matchedCefr) ? matchedCefr : 'B2';
    group = mapPosToGroup(pos);
    working = working.slice(0, metaMatch.index).trim();
  }

  const baseForms: string[] = [];

  const optPrepMatch = working.match(/\s*\(([^()]+)\)\s*$/);
  if (optPrepMatch) {
    const inside = optPrepMatch[1].trim();
    const parts = inside
      .split(/[/,|]/)
      .map((p) => p.trim().toLowerCase())
      .filter(Boolean);
    const isOptionalPreposition =
      parts.length > 0 &&
      parts.every((part) =>
        part
          .split(/\s+/)
          .every((token) => OPTIONAL_PREPOSITION_TOKENS.has(token)),
      );

    if (isOptionalPreposition) {
      const beforeParen = working.slice(0, optPrepMatch.index).trim();
      working = beforeParen;
      baseForms.push(working);
      for (const prep of parts) {
        baseForms.push(`${working} ${prep}`);
      }
    }
  }

  if (baseForms.length === 0 && working) {
    baseForms.push(working);
  }

  const expandedInitial: string[] = [];
  for (const f of baseForms) {
    expandedInitial.push(f);
    if (f.includes('/')) {
      for (const piece of f.split('/')) {
        const cleaned = cleanSingleLine(piece);
        if (cleaned) expandedInitial.push(cleaned);
      }
    }
  }

  const term = cleanSingleLine(working);
  const accepted_forms = expandSpellingVariants(
    expandedInitial.length > 0 ? expandedInitial : [term],
  );

  return { term, accepted_forms, pos, cefr, group };
}

function splitListTerms(raw: string): string[] {
  if (!raw) return [];
  return raw
    .split(/[,;\n]/)
    .map((s) =>
      s
        .replace(/^\s*[-•·]\s*/, '')
        .replace(/[.。]+$/, '')
        .trim(),
    )
    .filter((s) => s.length > 0);
}

function parseCol2Meaning(col2Text: string): {
  meaning_vi_core: string;
  meaning_vi_nuance: string;
  synonyms: string[];
  antonyms: string[];
} {
  const text = cleanWhitespace(col2Text);

  const dnRegex = /(?:^|[\s\n])ĐN\s*:/i;
  const tnRegex = /(?:^|[\s\n])TN\s*:/i;

  const dnMatch = text.match(dnRegex);
  const tnMatch = text.match(tnRegex);

  const dnIdx = dnMatch?.index ?? -1;
  const tnIdx = tnMatch?.index ?? -1;

  let meaningEnd = text.length;
  if (dnIdx !== -1 && (tnIdx === -1 || dnIdx < tnIdx)) {
    meaningEnd = dnIdx;
  } else if (tnIdx !== -1) {
    meaningEnd = tnIdx;
  }

  const meaningSection = cleanSingleLine(text.slice(0, meaningEnd)).replace(
    /[;,.]+$/,
    '',
  );
  const meaning_vi_nuance = meaningSection;

  const firstParenIdx = meaningSection.indexOf('(');
  const coreCandidate =
    firstParenIdx > 0
      ? meaningSection.slice(0, firstParenIdx).trim()
      : meaningSection;
  const meaning_vi_core =
    coreCandidate.replace(/[;,.:–—-]+$/, '').trim() || meaning_vi_nuance;

  let synRaw = '';
  if (dnIdx !== -1) {
    const start = dnIdx + (dnMatch ? dnMatch[0].length : 3);
    const end = tnIdx !== -1 && tnIdx > dnIdx ? tnIdx : text.length;
    synRaw = text.slice(start, end).trim();
  }

  let antRaw = '';
  if (tnIdx !== -1) {
    const start = tnIdx + (tnMatch ? tnMatch[0].length : 3);
    const end = dnIdx !== -1 && dnIdx > tnIdx ? dnIdx : text.length;
    antRaw = text.slice(start, end).trim();
  }

  const synonyms = splitListTerms(synRaw).filter(
    (s) => !NO_ANTONYM_PATTERN.test(s),
  );
  const antonyms = NO_ANTONYM_PATTERN.test(antRaw)
    ? []
    : splitListTerms(antRaw).filter((s) => !NO_ANTONYM_PATTERN.test(s));

  return {
    meaning_vi_core,
    meaning_vi_nuance,
    synonyms,
    antonyms,
  };
}

function parseCol4Physics(col4Text: string): {
  physics_tag: PhysicsTag;
  ex2: string;
} {
  const cleaned = cleanSingleLine(col4Text);
  const tagMatch = cleaned.match(/^\[(Nhiệt|Khí|Từ|Hạt nhân)\]\s*/i);
  if (tagMatch) {
    const key = tagMatch[1].toLowerCase();
    const physics_tag = PHYSICS_CANONICAL[key] ?? 'Nhiệt';
    const ex2 = cleaned.slice(tagMatch[0].length).trim();
    return { physics_tag, ex2 };
  }

  const lower = cleaned.toLowerCase();
  if (
    lower.includes('nuclear') ||
    lower.includes('fission') ||
    lower.includes('reactor') ||
    lower.includes('hạt nhân')
  ) {
    return { physics_tag: 'Hạt nhân', ex2: cleaned };
  }
  if (
    lower.includes('magnetic') ||
    lower.includes('coil') ||
    lower.includes('flux') ||
    lower.includes('từ trường')
  ) {
    return { physics_tag: 'Từ', ex2: cleaned };
  }
  if (
    lower.includes('gas') ||
    lower.includes('pressure') ||
    lower.includes('isothermal') ||
    lower.includes('khí lý tưởng')
  ) {
    return { physics_tag: 'Khí', ex2: cleaned };
  }
  return { physics_tag: 'Nhiệt', ex2: cleaned };
}

export function classifyTrapType(trapText: string): string {
  const lower = trapText.toLowerCase();
  const matched: string[] = [];

  if (lower.includes('giới từ') || lower.includes('preposition')) {
    matched.push('Giới từ');
  }
  if (lower.includes('không đếm được') || lower.includes('uncountable')) {
    matched.push('Không đếm được');
  }
  if (lower.includes('chính tả') || lower.includes('spelling')) {
    matched.push('Chính tả');
  }
  if (
    lower.includes('phát âm') ||
    lower.includes('trọng âm') ||
    lower.includes('pronunciation')
  ) {
    matched.push('Phát âm');
  }
  if (lower.includes('đa nghĩa') || lower.includes('polysemy')) {
    matched.push('Đa nghĩa');
  }
  if (lower.includes('collocation') || lower.includes('kết hợp từ')) {
    matched.push('Collocation');
  }

  if (matched.length === 0) {
    return 'Phân biệt ngữ nghĩa';
  }
  return matched.join(' · ');
}

function getLocalName(node: Element): string {
  return node.localName || node.tagName.replace(/^.*:/, '');
}

function extractWordParagraphText(pNode: Element): string {
  const parts: string[] = [];

  const walk = (node: Node) => {
    if (node.nodeType !== 1) return;
    const el = node as Element;
    const name = getLocalName(el);

    if (name === 't' || name === 'delText') {
      if (el.textContent) {
        parts.push(el.textContent);
      }
      return;
    }
    if (name === 'br' || name === 'cr') {
      parts.push('\n');
      return;
    }
    if (name === 'tab') {
      parts.push(' ');
      return;
    }

    for (let i = 0; i < el.childNodes.length; i++) {
      walk(el.childNodes[i]);
    }
  };

  walk(pNode);
  return parts.join('');
}

function extractWordCellText(tcNode: Element): string {
  const paragraphs: string[] = [];
  for (let i = 0; i < tcNode.childNodes.length; i++) {
    const child = tcNode.childNodes[i];
    if (child.nodeType === 1 && getLocalName(child as Element) === 'p') {
      const pText = extractWordParagraphText(child as Element).trim();
      if (pText) {
        paragraphs.push(pText);
      }
    }
  }
  return cleanWhitespace(paragraphs.join('\n'));
}

function extractWordTablePlainText(tblNode: Element): string {
  const lines: string[] = [];
  const paragraphs = tblNode.getElementsByTagNameNS('*', 'p');
  for (let i = 0; i < paragraphs.length; i++) {
    const txt = cleanSingleLine(extractWordParagraphText(paragraphs[i]));
    if (txt) lines.push(txt);
  }
  return lines.join('\n');
}

/**
 * Matches CHỦ ĐỀ <number> or CĐ <number> (including banner boxes, multi-line cells,
 * "CHỦ ĐỀ 1 NÂNG CAO...", "CĐ 1 CHUYÊN SÂU:...", "CĐ 10 CHUYÊN SÂU (TẬP 2):...").
 */
export function parseTopicHeading(
  text: string,
): { num: number; cd: string; topic: string } | null {
  const lines = text
    .split(/\n+/)
    .map((line) => cleanSingleLine(line))
    .filter(Boolean);

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    // Skip TOC rows ending with dotted page numbers or prose range summaries ("từ CĐ 1 đến CĐ 10")
    if (/\.{3,}\s*\d+\s*$/.test(line)) continue;
    if (/(?:từ|gồm)\s+(?:chủ\s*đề|cđ)\s*\d+\s*(?:đến|tới|[-–—])/i.test(line)) {
      continue;
    }

    const match = line.match(
      /(?:^|[^\p{L}\p{N}])(?:CHỦ\s*ĐỀ|CĐ)\s*(\d{1,2})\b(.*)$/iu,
    );
    if (!match) continue;

    const num = parseInt(match[1], 10);
    if (!Number.isFinite(num) || num <= 0) continue;

    let rawRest = match[2]
      .replace(/^[\s:–—.|/-]+/, '')
      .replace(/\s*\(\s*\d+\s*[-–—]\s*\d+\s*\)\s*$/g, '')
      .replace(/\s+/g, ' ')
      .trim();

    // If heading banner splits title onto the next line inside the banner box
    if (!rawRest && i + 1 < lines.length && lines[i + 1].length <= 120) {
      rawRest = lines[i + 1].trim();
    }

    const cd = `CĐ ${num}`;
    const canonical = getCanonicalTopicByCdNumber(num);
    const topic = canonical ? canonical.topic : rawRest || `Chủ đề ${num}`;
    return { num, cd, topic };
  }

  return null;
}

/**
 * Parses a .docx vocabulary file using JSZip + DOMParser on word/document.xml.
 * Scans both <w:p> paragraphs AND non-6-column banner <w:tbl> tables for CHỦ ĐỀ 1..10+.
 */
export async function parseDocxBuffer(
  buffer: ArrayBuffer,
): Promise<LexicalItem[]> {
  const zip = await JSZip.loadAsync(buffer);
  const docFile = zip.file('word/document.xml');
  if (!docFile) {
    throw new Error('Không tìm thấy word/document.xml trong tệp .docx');
  }

  const xmlText = await docFile.async('string');
  const parser = new DOMParser();
  const xmlDoc = parser.parseFromString(xmlText, 'application/xml');

  const parseErr = xmlDoc.getElementsByTagName('parsererror');
  if (parseErr.length > 0) {
    throw new Error('Lỗi phân tích XML của word/document.xml');
  }

  const bodies = xmlDoc.getElementsByTagNameNS('*', 'body');
  const body = bodies[0] ?? xmlDoc.getElementsByTagName('w:body')[0];
  if (!body) {
    throw new Error('Không tìm thấy thẻ <w:body> trong tệp .docx');
  }

  let detectedHeading: { num: number; cd: string; topic: string } | null = null;
  const items: LexicalItem[] = [];

  for (let i = 0; i < body.childNodes.length; i++) {
    const child = body.childNodes[i];
    if (child.nodeType !== 1) continue;
    const el = child as Element;
    const local = getLocalName(el);

    if (local === 'p') {
      const pText = extractWordParagraphText(el);
      const heading = parseTopicHeading(pText);
      if (heading) {
        detectedHeading = heading;
      }
      continue;
    }

    if (local === 'tbl') {
      // Collect direct <w:tr> rows first to inspect whether this is a 6-col vocab table or a banner table
      const rows: Element[] = [];
      for (let r = 0; r < el.childNodes.length; r++) {
        const rowNode = el.childNodes[r];
        if (rowNode.nodeType === 1 && getLocalName(rowNode as Element) === 'tr') {
          rows.push(rowNode as Element);
        }
      }

      let hasSixColVocabRows = false;
      for (const rowEl of rows) {
        const cells: Element[] = [];
        for (let c = 0; c < rowEl.childNodes.length; c++) {
          const cellNode = rowEl.childNodes[c];
          if (
            cellNode.nodeType === 1 &&
            getLocalName(cellNode as Element) === 'tc'
          ) {
            cells.push(cellNode as Element);
          }
        }
        if (cells.length === 6) {
          const col0 = cleanSingleLine(extractWordCellText(cells[0]));
          if (/^\d{1,5}$/.test(col0)) {
            hasSixColVocabRows = true;
            break;
          }
        }
      }

      // Non-6-column table -> scan banner text for CHỦ ĐỀ / CĐ 1..10+
      if (!hasSixColVocabRows) {
        const bannerText = extractWordTablePlainText(el);
        const heading = parseTopicHeading(bannerText);
        if (heading) {
          detectedHeading = heading;
        }
        continue;
      }

      // 6-column vocab table -> parse valid rows AND check any non-6-cell merged section rows
      for (const rowEl of rows) {
        const cells: Element[] = [];
        for (let c = 0; c < rowEl.childNodes.length; c++) {
          const cellNode = rowEl.childNodes[c];
          if (
            cellNode.nodeType === 1 &&
            getLocalName(cellNode as Element) === 'tc'
          ) {
            cells.push(cellNode as Element);
          }
        }

        if (cells.length !== 6) {
          const rowText = cells.map((cell) => extractWordCellText(cell)).join('\n');
          const heading = parseTopicHeading(rowText);
          if (heading) {
            detectedHeading = heading;
          }
          continue;
        }

        const col0 = cleanSingleLine(extractWordCellText(cells[0]));
        if (!/^\d{1,5}$/.test(col0)) continue;

        const stt = parseInt(col0, 10);
        const item_id = `V${String(stt).padStart(4, '0')}`;

        const col1Text = extractWordCellText(cells[1]);
        const col2Text = extractWordCellText(cells[2]);
        const col3Text = cleanSingleLine(extractWordCellText(cells[3]));
        const col4Text = extractWordCellText(cells[4]);
        const col5Text = cleanSingleLine(extractWordCellText(cells[5]));

        const { term, accepted_forms, pos, cefr, group } =
          parseCol1TermMeta(col1Text);
        if (!term) continue;

        const { meaning_vi_core, meaning_vi_nuance, synonyms, antonyms } =
          parseCol2Meaning(col2Text);
        const { physics_tag, ex2 } = parseCol4Physics(col4Text);
        const trap = col5Text;
        const trap_type = classifyTrapType(trap);

        const resolvedTopic = resolveTopicForItem(stt, detectedHeading);

        items.push({
          item_id,
          stt,
          cd: resolvedTopic.cd,
          topic: resolvedTopic.topic,
          group,
          term,
          accepted_forms,
          pos,
          cefr,
          meaning_vi_core,
          meaning_vi_nuance,
          synonyms,
          antonyms,
          ex1: col3Text,
          physics_tag,
          ex2,
          trap,
          trap_type,
          confusion_set_ids: [],
        });
      }
    }
  }

  return items;
}

/**
 * Normalizes any raw JSON card record (from Flashcard Offline .html or .json) into LexicalItem.
 */
function normalizeRawRecord(
  raw: Record<string, unknown>,
  fallbackIndex: number,
): LexicalItem | null {
  const sttRaw =
    raw.stt ?? raw.index ?? raw.no ?? raw.num ?? raw.id ?? fallbackIndex + 1;
  let stt =
    typeof sttRaw === 'number'
      ? Math.round(sttRaw)
      : parseInt(String(sttRaw).replace(/^\D+/, ''), 10);
  if (!Number.isFinite(stt) || stt <= 0) {
    stt = fallbackIndex + 1;
  }

  const item_id =
    typeof raw.item_id === 'string' && /^V\d{1,6}$/i.test(raw.item_id.trim())
      ? raw.item_id.trim().toUpperCase()
      : `V${String(stt).padStart(4, '0')}`;

  const rawTermField = String(
    raw.term ?? raw.word ?? raw.front ?? raw.vocab ?? raw.expression ?? '',
  ).trim();
  if (!rawTermField) return null;

  const parsedCol1 = parseCol1TermMeta(rawTermField);

  const explicitPos =
    typeof raw.pos === 'string' && raw.pos.trim()
      ? raw.pos.trim().toLowerCase()
      : parsedCol1.pos;

  const rawCefr = String(raw.cefr ?? raw.level ?? parsedCol1.cefr)
    .trim()
    .toUpperCase() as CefrLevel;
  const cefr: CefrLevel = VALID_CEFR.has(rawCefr) ? rawCefr : parsedCol1.cefr;

  let group: LexicalGroup = parsedCol1.group;
  if (typeof raw.group === 'string' && raw.group.trim()) {
    const gUp = raw.group.trim().toUpperCase();
    if (
      gUp === 'COLLOCATION' ||
      gUp === 'SINGLE_WORD' ||
      gUp === 'PHRASAL_VERB' ||
      gUp === 'IDIOM'
    ) {
      group = gUp;
    } else {
      group = mapPosToGroup(raw.group);
    }
  } else if (typeof raw.pos === 'string' && raw.pos.trim()) {
    group = mapPosToGroup(raw.pos);
  }

  const existingForms = Array.isArray(raw.accepted_forms)
    ? raw.accepted_forms.map((v) => String(v))
    : [];
  const accepted_forms = expandSpellingVariants([
    parsedCol1.term,
    ...parsedCol1.accepted_forms,
    ...existingForms,
  ]);

  let meaning_vi_core = '';
  let meaning_vi_nuance = '';
  let synonyms: string[] = [];
  let antonyms: string[] = [];

  if (
    typeof raw.meaning_vi_core === 'string' &&
    raw.meaning_vi_core.trim().length > 0
  ) {
    meaning_vi_core = cleanSingleLine(raw.meaning_vi_core);
    meaning_vi_nuance =
      typeof raw.meaning_vi_nuance === 'string' && raw.meaning_vi_nuance.trim()
        ? cleanSingleLine(raw.meaning_vi_nuance)
        : meaning_vi_core;
  } else {
    const combinedMeaning = String(
      raw.meaning ?? raw.meaning_vi ?? raw.back ?? raw.definition ?? '',
    );
    const parsedM = parseCol2Meaning(combinedMeaning);
    meaning_vi_core = parsedM.meaning_vi_core;
    meaning_vi_nuance = parsedM.meaning_vi_nuance;
    synonyms = parsedM.synonyms;
    antonyms = parsedM.antonyms;
  }

  if (Array.isArray(raw.synonyms)) {
    synonyms = raw.synonyms
      .map((s) => cleanSingleLine(String(s)))
      .filter((s) => s && !NO_ANTONYM_PATTERN.test(s));
  } else if (typeof raw.synonyms === 'string' && raw.synonyms.trim()) {
    synonyms = splitListTerms(raw.synonyms).filter(
      (s) => !NO_ANTONYM_PATTERN.test(s),
    );
  } else if (typeof raw.dn === 'string' && raw.dn.trim()) {
    synonyms = splitListTerms(raw.dn).filter((s) => !NO_ANTONYM_PATTERN.test(s));
  }

  if (Array.isArray(raw.antonyms)) {
    antonyms = raw.antonyms
      .map((s) => cleanSingleLine(String(s)))
      .filter((s) => s && !NO_ANTONYM_PATTERN.test(s));
  } else if (typeof raw.antonyms === 'string' && raw.antonyms.trim()) {
    antonyms = NO_ANTONYM_PATTERN.test(raw.antonyms)
      ? []
      : splitListTerms(raw.antonyms).filter((s) => !NO_ANTONYM_PATTERN.test(s));
  } else if (typeof raw.tn === 'string' && raw.tn.trim()) {
    antonyms = NO_ANTONYM_PATTERN.test(raw.tn)
      ? []
      : splitListTerms(raw.tn).filter((s) => !NO_ANTONYM_PATTERN.test(s));
  }

  const ex1 = cleanSingleLine(
    String(raw.ex1 ?? raw.example1 ?? raw.example ?? ''),
  );

  const rawEx2 = String(
    raw.ex2 ?? raw.example2 ?? raw.physics_example ?? raw.physics_ex ?? '',
  );
  const parsedPhys = parseCol4Physics(rawEx2);
  let physics_tag: PhysicsTag = parsedPhys.physics_tag;
  if (typeof raw.physics_tag === 'string' && raw.physics_tag.trim()) {
    const key = raw.physics_tag.trim().replace(/^\[|\]$/g, '').toLowerCase();
    if (PHYSICS_CANONICAL[key]) {
      physics_tag = PHYSICS_CANONICAL[key];
    }
  } else if (typeof raw.physics === 'string' && raw.physics.trim()) {
    const key = raw.physics.trim().replace(/^\[|\]$/g, '').toLowerCase();
    if (PHYSICS_CANONICAL[key]) {
      physics_tag = PHYSICS_CANONICAL[key];
    }
  }
  const ex2 = parsedPhys.ex2;

  const trap = cleanSingleLine(
    String(raw.trap ?? raw.note ?? raw.warning ?? ''),
  );
  const trap_type =
    typeof raw.trap_type === 'string' && raw.trap_type.trim()
      ? cleanSingleLine(raw.trap_type)
      : classifyTrapType(trap);

  // Unified topic resolution (canonical 10 topics for 001..2000, preserve custom topics for STT > 2000)
  let detected: { num: number; cd: string; topic: string } | null = null;
  let cdNumFromRaw: number | null = null;

  if (typeof raw.cd === 'number' && Number.isFinite(raw.cd)) {
    cdNumFromRaw = Math.round(raw.cd);
  } else if (typeof raw.cd === 'string' && raw.cd.trim()) {
    const m = raw.cd.match(/(\d+)/);
    if (m) cdNumFromRaw = parseInt(m[1], 10);
  }

  if (typeof raw.topic === 'string' && raw.topic.trim()) {
    const heading = parseTopicHeading(raw.topic);
    if (heading) {
      detected = heading;
    } else if (cdNumFromRaw !== null) {
      detected = {
        num: cdNumFromRaw,
        cd: `CĐ ${cdNumFromRaw}`,
        topic: cleanSingleLine(raw.topic),
      };
    } else if (stt > 2000) {
      detected = {
        num: 11,
        cd: 'CĐ Mở rộng',
        topic: cleanSingleLine(raw.topic),
      };
    }
  } else if (cdNumFromRaw !== null) {
    const canon = getCanonicalTopicByCdNumber(cdNumFromRaw);
    detected = {
      num: cdNumFromRaw,
      cd: `CĐ ${cdNumFromRaw}`,
      topic: canon ? canon.topic : `Chủ đề ${cdNumFromRaw}`,
    };
  }

  const resolvedTopic = resolveTopicForItem(stt, detected);

  const confusion_set_ids = Array.isArray(raw.confusion_set_ids)
    ? raw.confusion_set_ids.map((id) => String(id).trim()).filter(Boolean)
    : [];

  const ipa =
    typeof raw.ipa === 'string' && raw.ipa.trim() ? raw.ipa.trim() : undefined;
  const example_vi =
    typeof raw.example_vi === 'string' && raw.example_vi.trim()
      ? raw.example_vi.trim()
      : undefined;
  const physics_example_vi =
    typeof raw.physics_example_vi === 'string' && raw.physics_example_vi.trim()
      ? raw.physics_example_vi.trim()
      : undefined;
  const isCustom =
    Boolean(raw.isCustom) || item_id.startsWith('CUSTOM_') ? true : undefined;

  return {
    item_id,
    stt,
    cd: resolvedTopic.cd,
    topic: resolvedTopic.topic,
    group,
    term: parsedCol1.term,
    ...(ipa ? { ipa } : {}),
    accepted_forms,
    pos: explicitPos,
    cefr,
    meaning_vi_core,
    meaning_vi_nuance,
    synonyms,
    antonyms,
    ex1,
    ...(example_vi ? { example_vi } : {}),
    physics_tag,
    ex2,
    ...(physics_example_vi ? { physics_example_vi } : {}),
    trap,
    trap_type,
    confusion_set_ids,
    ...(isCustom ? { isCustom: true } : {}),
  };
}

function extractArrayFromJsonPayload(
  parsed: unknown,
): Record<string, unknown>[] {
  if (Array.isArray(parsed)) {
    return parsed.filter(
      (x): x is Record<string, unknown> => typeof x === 'object' && x !== null,
    );
  }
  if (typeof parsed === 'object' && parsed !== null) {
    const obj = parsed as Record<string, unknown>;
    for (const key of ['cards', 'items', 'lexicon', 'data', 'vocab']) {
      if (Array.isArray(obj[key])) {
        return (obj[key] as unknown[]).filter(
          (x): x is Record<string, unknown> =>
            typeof x === 'object' && x !== null,
        );
      }
    }
  }
  return [];
}

/**
 * Parses a Flashcard Offline .html file containing <script id="cards-data" type="application/json">.
 */
export function parseHtmlString(htmlText: string): LexicalItem[] {
  const parser = new DOMParser();
  const doc = parser.parseFromString(htmlText, 'text/html');
  const scriptEl =
    doc.querySelector('script#cards-data[type="application/json"]') ??
    doc.getElementById('cards-data');

  let jsonRaw = scriptEl?.textContent?.trim() ?? '';
  if (!jsonRaw) {
    const match = htmlText.match(
      /<script[^>]*id=["']cards-data["'][^>]*>([\s\S]*?)<\/script>/i,
    );
    jsonRaw = match?.[1]?.trim() ?? '';
  }

  if (!jsonRaw) {
    throw new Error(
      'Không tìm thấy thẻ <script id="cards-data" type="application/json"> trong file .html',
    );
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonRaw);
  } catch {
    throw new Error('Nội dung JSON trong #cards-data không hợp lệ');
  }

  const records = extractArrayFromJsonPayload(parsed);
  const items: LexicalItem[] = [];
  for (let i = 0; i < records.length; i++) {
    const normalized = normalizeRawRecord(records[i], i);
    if (normalized) items.push(normalized);
  }
  return items;
}

/**
 * Parses a .json vocabulary file into normalized LexicalItem[].
 */
export function parseJsonString(jsonText: string): LexicalItem[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    throw new Error('Tệp JSON không đúng cú pháp');
  }

  const records = extractArrayFromJsonPayload(parsed);
  if (records.length === 0) {
    throw new Error('Không tìm thấy danh sách từ vựng trong tệp JSON');
  }

  const items: LexicalItem[] = [];
  for (let i = 0; i < records.length; i++) {
    const normalized = normalizeRawRecord(records[i], i);
    if (normalized) items.push(normalized);
  }
  return items;
}

/**
 * Auto-enriches confusion_set_ids across the lexicon:
 * 1. Links PHRASAL_VERB / IDIOM entries sharing the same root verb (first word token).
 * 2. Links entries whose term / synonyms / antonyms intersect in the lexicon.
 */
export function autoEnrich(items: readonly LexicalItem[]): LexicalItem[] {
  const rootVerbIndex = new Map<string, string[]>();
  const semanticTermIndex = new Map<string, string[]>();

  const addToIndex = (
    map: Map<string, string[]>,
    key: string,
    itemId: string,
  ) => {
    const norm = key.trim().toLowerCase();
    if (!norm || norm.length < 3) return;
    let list = map.get(norm);
    if (!list) {
      list = [];
      map.set(norm, list);
    }
    if (!list.includes(itemId)) {
      list.push(itemId);
    }
  };

  for (const item of items) {
    const normTerm = item.term.trim().toLowerCase();
    addToIndex(semanticTermIndex, normTerm, item.item_id);

    for (const syn of item.synonyms) {
      addToIndex(semanticTermIndex, syn, item.item_id);
    }
    for (const ant of item.antonyms) {
      addToIndex(semanticTermIndex, ant, item.item_id);
    }

    if (item.group === 'PHRASAL_VERB' || item.group === 'IDIOM') {
      const firstWord = normTerm.split(/\s+/)[0];
      if (firstWord && firstWord.length >= 2) {
        addToIndex(rootVerbIndex, firstWord, item.item_id);
      }
    }
  }

  return items.map((item) => {
    const scoreByPeer = new Map<string, number>();

    const bump = (peerId: string, weight: number) => {
      if (peerId === item.item_id) return;
      scoreByPeer.set(peerId, (scoreByPeer.get(peerId) ?? 0) + weight);
    };

    for (const existingId of item.confusion_set_ids) {
      bump(existingId, 5);
    }

    if (item.group === 'PHRASAL_VERB' || item.group === 'IDIOM') {
      const firstWord = item.term.trim().toLowerCase().split(/\s+/)[0];
      const peers = rootVerbIndex.get(firstWord);
      if (peers && peers.length > 1 && peers.length <= 25) {
        for (const peerId of peers) {
          bump(peerId, 4);
        }
      }
    }

    const keys = [item.term, ...item.synonyms, ...item.antonyms];
    for (const key of keys) {
      const norm = key.trim().toLowerCase();
      const peers = semanticTermIndex.get(norm);
      if (peers && peers.length > 1 && peers.length <= 20) {
        const isDirectTerm = norm === item.term.trim().toLowerCase();
        for (const peerId of peers) {
          bump(peerId, isDirectTerm ? 3 : 2);
        }
      }
    }

    const sortedPeers = Array.from(scoreByPeer.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, 10)
      .map(([id]) => id);

    return {
      ...item,
      confusion_set_ids: sortedPeers,
    };
  });
}

function detectFormat(fileName: string): ImportFileFormat | null {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.docx')) return 'docx';
  if (lower.endsWith('.html') || lower.endsWith('.htm')) return 'html';
  if (lower.endsWith('.json')) return 'json';
  return null;
}

/**
 * Parses and merges multiple .docx / .html / .json files:
 * - Deduplicates ONLY by lowercase term (never overwrites distinct terms that share an STT).
 * - Automatically increments STT & item_id if a different term collides on an existing STT/item_id.
 * - Runs autoEnrich and builds preview distributions.
 */
export async function parseImportFiles(
  files: readonly File[],
): Promise<ImportPreviewReport> {
  const filesProcessed: ImportedFileStat[] = [];
  const rawItems: LexicalItem[] = [];

  for (const file of files) {
    const format = detectFormat(file.name);
    if (!format) {
      filesProcessed.push({
        fileName: file.name,
        format: 'json',
        parsedCount: 0,
        error: 'Định dạng chưa hỗ trợ (chỉ nhận .docx, .html, .json)',
      });
      continue;
    }

    try {
      let parsed: LexicalItem[] = [];
      if (format === 'docx') {
        const buffer = await file.arrayBuffer();
        parsed = await parseDocxBuffer(buffer);
      } else if (format === 'html') {
        const text = await file.text();
        parsed = parseHtmlString(text);
      } else {
        const text = await file.text();
        parsed = parseJsonString(text);
      }

      rawItems.push(...parsed);
      filesProcessed.push({
        fileName: file.name,
        format,
        parsedCount: parsed.length,
        error:
          parsed.length === 0
            ? 'Không tìm thấy dòng từ vựng hợp lệ trong tệp này'
            : undefined,
      });
    } catch (err) {
      filesProcessed.push({
        fileName: file.name,
        format,
        parsedCount: 0,
        error: err instanceof Error ? err.message : 'Lỗi đọc tệp',
      });
    }
  }

  // Deduplicate ONLY by lowercase term; auto-increment item_id/stt if different terms share an STT.
  // Pre-scan maxStt across all incoming items so a collision jumps cleanly above the deck (e.g. V2001)
  // without stealing a subsequent entry's real STT.
  const seenTerm = new Map<string, number>();
  const usedIds = new Set<string>();
  const usedStts = new Set<number>();
  let maxStt = rawItems.reduce((acc, item) => Math.max(acc, item.stt), 0);
  const deduped: LexicalItem[] = [];
  let duplicateCount = 0;

  for (const item of rawItems) {
    const normTerm = item.term.trim().toLowerCase();
    const existingIdx = seenTerm.get(normTerm);

    if (existingIdx !== undefined) {
      duplicateCount++;
      const prev = deduped[existingIdx];
      deduped[existingIdx] = {
        ...prev,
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

    const finalItem: LexicalItem = {
      ...item,
      stt: finalStt,
      item_id: finalId,
    };
    const idx = deduped.length;
    deduped.push(finalItem);
    seenTerm.set(normTerm, idx);
  }

  deduped.sort((a, b) => a.stt - b.stt);
  const enriched = autoEnrich(deduped);

  const cefrDistribution: Record<CefrLevel, number> = {
    B1: 0,
    B2: 0,
    C1: 0,
    C2: 0,
  };
  const groupDistribution: Record<LexicalGroup, number> = {
    SINGLE_WORD: 0,
    COLLOCATION: 0,
    PHRASAL_VERB: 0,
    IDIOM: 0,
  };
  const physicsDistribution: Record<PhysicsTag, number> = {
    Nhiệt: 0,
    Khí: 0,
    Từ: 0,
    'Hạt nhân': 0,
  };

  for (const item of enriched) {
    cefrDistribution[item.cefr] = (cefrDistribution[item.cefr] ?? 0) + 1;
    groupDistribution[item.group] = (groupDistribution[item.group] ?? 0) + 1;
    if (item.physics_tag !== 'NONE') {
      physicsDistribution[item.physics_tag] =
        (physicsDistribution[item.physics_tag] ?? 0) + 1;
    }
  }

  return {
    items: enriched,
    totalRawRows: rawItems.length,
    uniqueCount: enriched.length,
    duplicateCount,
    filesProcessed,
    cefrDistribution,
    groupDistribution,
    physicsDistribution,
  };
}
