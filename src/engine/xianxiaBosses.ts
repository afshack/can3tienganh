export type XianxiaBossCategory = 'cultivator' | 'beast';

export type XianxiaBossId =
  | 'outer_disciple'
  | 'steward'
  | 'core_disciple'
  | 'elder'
  | 'demon_lord'
  | 'heavenly_tribulation'
  | 'giant_ape'
  | 'nine_tailed_fox'
  | 'azure_dragon'
  | 'sun_wukong'
  | 'atomic_kaiju';

export interface XianxiaBossConfig {
  id: XianxiaBossId;
  category: XianxiaBossCategory;
  order: number;
  name: string;
  realm: string;
  insignia: string;
  titleQuote: string;
  questionCount: number;
  maxBotHp: number;
  minDelayMs: number;
  maxDelayMs: number;
  accuracy: number;
  bossDamage: number;
  themeColor: string;
  cadenceLabel: string;
}

export interface XianxiaBossRecord {
  defeated: boolean;
  bestAccuracy: number;
  bestAvgSec: number;
  maxCombo: number;
}

export type XianxiaBossRecordsMap = Partial<
  Record<XianxiaBossId, XianxiaBossRecord>
>;

export const XIANXIA_BOSS_RECORDS_STORAGE_KEY = 'can3_xianxia_boss_records';

export const XIANXIA_BOSSES: readonly XianxiaBossConfig[] = [
  {
    id: 'outer_disciple',
    category: 'cultivator',
    order: 1,
    name: 'Ngoại Môn Đệ Tử',
    realm: 'Luyện Khí',
    insignia: 'I',
    titleQuote: 'Khởi thủ luyện phản xạ thanh kiếm đầu tiên',
    questionCount: 10,
    maxBotHp: 100,
    minDelayMs: 4200,
    maxDelayMs: 5200,
    accuracy: 0.68,
    bossDamage: 12,
    themeColor: '#34d399',
    cadenceLabel: '4.2–5.2s',
  },
  {
    id: 'steward',
    category: 'cultivator',
    order: 2,
    name: 'Chấp Sự Đường',
    realm: 'Trúc Cơ',
    insignia: 'II',
    titleQuote: 'Nhịp kiếm chuẩn mực, giữ vững tâm pháp',
    questionCount: 12,
    maxBotHp: 120,
    minDelayMs: 3300,
    maxDelayMs: 4200,
    accuracy: 0.76,
    bossDamage: 14,
    themeColor: '#38bdf8',
    cadenceLabel: '3.3–4.2s',
  },
  {
    id: 'core_disciple',
    category: 'cultivator',
    order: 3,
    name: 'Nội Môn Chân Truyền',
    realm: 'Kim Đan',
    insignia: 'III',
    titleQuote: 'Kiếm khí sắc bén, tốc chiến liên hoàn',
    questionCount: 15,
    maxBotHp: 150,
    minDelayMs: 2600,
    maxDelayMs: 3400,
    accuracy: 0.82,
    bossDamage: 16,
    themeColor: '#f59e0b',
    cadenceLabel: '2.6–3.4s',
  },
  {
    id: 'elder',
    category: 'cultivator',
    order: 4,
    name: 'Hộ Pháp Trưởng Lão',
    realm: 'Nguyên Anh',
    insignia: 'IV',
    titleQuote: 'Uy áp hộ sơn, thử thách độ chuẩn xác',
    questionCount: 18,
    maxBotHp: 180,
    minDelayMs: 2000,
    maxDelayMs: 2700,
    accuracy: 0.87,
    bossDamage: 18,
    themeColor: '#a78bfa',
    cadenceLabel: '2.0–2.7s',
  },
  {
    id: 'demon_lord',
    category: 'cultivator',
    order: 5,
    name: 'Ma Tôn Tâm Ma',
    realm: 'Hóa Thần',
    insignia: 'V',
    titleQuote: 'Áp lực dồn dập, sai một nhịp lập tức phản phệ',
    questionCount: 20,
    maxBotHp: 200,
    minDelayMs: 1600,
    maxDelayMs: 2200,
    accuracy: 0.91,
    bossDamage: 20,
    themeColor: '#f43f5e',
    cadenceLabel: '1.6–2.2s',
  },
  {
    id: 'heavenly_tribulation',
    category: 'cultivator',
    order: 6,
    name: 'Cửu Trọng Thiên Lôi',
    realm: 'Độ Kiếp',
    insignia: 'IX',
    titleQuote: 'Cửu thiên lôi kiếp — đỉnh cao thuần phản xạ',
    questionCount: 25,
    maxBotHp: 250,
    minDelayMs: 1400,
    maxDelayMs: 1900,
    accuracy: 0.95,
    bossDamage: 25,
    themeColor: '#c084fc',
    cadenceLabel: '1.4–1.9s',
  },
  // 5 Mythical Beast & Kaiju Bosses
  {
    id: 'giant_ape',
    category: 'beast',
    order: 7,
    name: 'Thái Cổ Cự Viên',
    realm: 'Yêu Vương',
    insignia: 'VIÊN',
    titleQuote: 'Sức mạnh thái cổ rung chuyển địa đài',
    questionCount: 12,
    maxBotHp: 120,
    minDelayMs: 3200,
    maxDelayMs: 4100,
    accuracy: 0.76,
    bossDamage: 15,
    themeColor: '#d97706',
    cadenceLabel: '3.2–4.1s',
  },
  {
    id: 'nine_tailed_fox',
    category: 'beast',
    order: 8,
    name: 'Cửu Vĩ Yêu Hồ',
    realm: 'Thiên Hồ',
    insignia: 'HỒ',
    titleQuote: 'Chín đuôi huyễn hỏa, liên hoàn truy sát',
    questionCount: 15,
    maxBotHp: 150,
    minDelayMs: 2500,
    maxDelayMs: 3300,
    accuracy: 0.83,
    bossDamage: 17,
    themeColor: '#ec4899',
    cadenceLabel: '2.5–3.3s',
  },
  {
    id: 'azure_dragon',
    category: 'beast',
    order: 9,
    name: 'Thanh Long Cổ Thần',
    realm: 'Thần Thú',
    insignia: 'LONG',
    titleQuote: 'Long châu tụ khí, long tức quét ngang bầu trời',
    questionCount: 18,
    maxBotHp: 180,
    minDelayMs: 2000,
    maxDelayMs: 2700,
    accuracy: 0.88,
    bossDamage: 19,
    themeColor: '#06b6d4',
    cadenceLabel: '2.0–2.7s',
  },
  {
    id: 'sun_wukong',
    category: 'beast',
    order: 10,
    name: 'Tề Thiên Đại Thánh',
    realm: 'Đấu Chiến Thắng Phật',
    insignia: 'THÁNH',
    titleQuote: 'Hỏa Nhãn Kim Tinh, Như Ý Kim Cô Bổng chấn thiên địa',
    questionCount: 20,
    maxBotHp: 200,
    minDelayMs: 1600,
    maxDelayMs: 2200,
    accuracy: 0.92,
    bossDamage: 22,
    themeColor: '#f59e0b',
    cadenceLabel: '1.6–2.2s',
  },
  {
    id: 'atomic_kaiju',
    category: 'beast',
    order: 11,
    name: 'Cự Thú Nguyên Tử (Godzilla)',
    realm: 'Hủy Diệt Cự Thú',
    insignia: 'KAIJU',
    titleQuote: 'Vây gai rực sáng xanh điện — Hơi Thở Nguyên Tử hủy diệt',
    questionCount: 25,
    maxBotHp: 250,
    minDelayMs: 1400,
    maxDelayMs: 1900,
    accuracy: 0.95,
    bossDamage: 26,
    themeColor: '#3b82f6',
    cadenceLabel: '1.4–1.9s',
  },
] as const;

export function getXianxiaBossById(id: XianxiaBossId): XianxiaBossConfig {
  return XIANXIA_BOSSES.find((b) => b.id === id) ?? XIANXIA_BOSSES[0];
}

export interface ComboSkillMeta {
  tier: 3 | 5 | 10;
  name: string;
  shortName: string;
  bonusDamage: number;
}

/**
 * Pure-skill Combo Thần Thông milestones:
 * - x3: Ngự Kiếm Thuật
 * - x5: Cửu Tiêu Thần Lôi
 * - x10 (and every +5 thereafter): Căn Ba Đại Trận (√3)
 */
export function getTriggeredComboSkill(combo: number): ComboSkillMeta | null {
  if (combo === 10 || (combo > 10 && combo % 5 === 0)) {
    return {
      tier: 10,
      name: 'Căn Ba Đại Trận (√3)',
      shortName: 'CĂN BA ĐẠI TRẬN √3',
      bonusDamage: 12,
    };
  }
  if (combo === 5) {
    return {
      tier: 5,
      name: 'Cửu Tiêu Thần Lôi',
      shortName: 'CỬU TIÊU THẦN LÔI',
      bonusDamage: 7,
    };
  }
  if (combo === 3) {
    return {
      tier: 3,
      name: 'Ngự Kiếm Thuật',
      shortName: 'NGỰ KIẾM THUẬT',
      bonusDamage: 4,
    };
  }
  return null;
}

export function getActiveComboTierName(combo: number): string | null {
  if (combo >= 10) return 'Căn Ba Đại Trận (√3)';
  if (combo >= 5) return 'Cửu Tiêu Thần Lôi';
  if (combo >= 3) return 'Ngự Kiếm Thuật';
  return null;
}

export function loadBossRecords(): XianxiaBossRecordsMap {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return {};
    }
    const raw = window.localStorage.getItem(XIANXIA_BOSS_RECORDS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return {};

    const clean: XianxiaBossRecordsMap = {};
    for (const boss of XIANXIA_BOSSES) {
      const entry = parsed[boss.id] as Partial<XianxiaBossRecord> | undefined;
      if (!entry || typeof entry !== 'object') continue;
      clean[boss.id] = {
        defeated: Boolean(entry.defeated),
        bestAccuracy:
          typeof entry.bestAccuracy === 'number' && Number.isFinite(entry.bestAccuracy)
            ? Math.max(0, Math.min(100, Math.round(entry.bestAccuracy)))
            : 0,
        bestAvgSec:
          typeof entry.bestAvgSec === 'number' &&
          Number.isFinite(entry.bestAvgSec) &&
          entry.bestAvgSec > 0
            ? Number(entry.bestAvgSec.toFixed(2))
            : 0,
        maxCombo:
          typeof entry.maxCombo === 'number' && Number.isFinite(entry.maxCombo)
            ? Math.max(0, Math.round(entry.maxCombo))
            : 0,
      };
    }
    return clean;
  } catch {
    return {};
  }
}

export function saveBossMatchResult(params: {
  bossId: XianxiaBossId;
  victory: boolean;
  accuracyPct: number;
  avgSec: number;
  maxCombo: number;
}): XianxiaBossRecordsMap {
  const { bossId, victory, accuracyPct, avgSec, maxCombo } = params;
  const current = loadBossRecords();
  const prev = current[bossId];

  const safeAcc = Math.max(0, Math.min(100, Math.round(accuracyPct)));
  const safeAvgSec =
    Number.isFinite(avgSec) && avgSec > 0 ? Number(avgSec.toFixed(2)) : 0;
  const safeCombo = Math.max(0, Math.round(maxCombo));

  const nextBestAvgSec =
    safeAvgSec > 0
      ? prev && prev.bestAvgSec > 0
        ? Math.min(prev.bestAvgSec, safeAvgSec)
        : safeAvgSec
      : (prev?.bestAvgSec ?? 0);

  const updated: XianxiaBossRecordsMap = {
    ...current,
    [bossId]: {
      defeated: Boolean(prev?.defeated || victory),
      bestAccuracy: Math.max(prev?.bestAccuracy ?? 0, safeAcc),
      bestAvgSec: nextBestAvgSec,
      maxCombo: Math.max(prev?.maxCombo ?? 0, safeCombo),
    },
  };

  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(
        XIANXIA_BOSS_RECORDS_STORAGE_KEY,
        JSON.stringify(updated),
      );
    }
  } catch {
    // Ignore storage quota errors
  }

  return updated;
}
