import type { XianxiaBossId } from '../engine/xianxiaBosses';
import type { DuelHeroId } from './gokuCanvasRenderer';

/**
 * Muted archival sumi-ink & watercolor palette per Boss (no neon / harsh RGB).
 */
export const BOSS_INK_PALETTE: Record<XianxiaBossId, string> = {
  outer_disciple: '#3C6E57', // Jade sage
  steward: '#3A5E7A', // Slate indigo
  core_disciple: '#9B6B22', // Earthy ochre gold
  elder: '#655078', // Smoky plum
  demon_lord: '#8E3834', // Muted crimson ink
  heavenly_tribulation: '#53476D', // Storm ink violet
  giant_ape: '#8A5628', // Umber bronze
  nine_tailed_fox: '#9A4B58', // Antique rose ink
  azure_dragon: '#2E6C73', // Mineral teal-azure
  sun_wukong: '#A3651B', // Burnished temple gold
  atomic_kaiju: '#8C352B', // Vermilion woodblock red
};

/**
 * Subtle ink-wash mountain mist, classical cloud scrolls, and crossed sword + calligraphy brush
 * rendered softly behind the Games lobby banner.
 */
export function ScrollBannerBackdrop({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 600 180"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      className={`pointer-events-none select-none ${className}`}
    >
      <defs>
        <linearGradient id="xxMist1" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#8E795E" stopOpacity="0.16" />
          <stop offset="100%" stopColor="#F4E8CE" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="xxMist2" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#6D5840" stopOpacity="0.2" />
          <stop offset="100%" stopColor="#F4E8CE" stopOpacity="0" />
        </linearGradient>
      </defs>

      {/* Distant ink-wash mountain peaks */}
      <path
        d="M0 155 Q70 95 140 120 Q205 68 275 112 Q355 58 430 106 Q505 64 565 102 L600 96 L600 180 L0 180 Z"
        fill="url(#xxMist1)"
      />
      <path
        d="M280 180 Q355 110 420 130 Q495 82 555 118 L600 106 L600 180 Z"
        fill="url(#xxMist2)"
      />

      {/* Soft classical moon */}
      <circle
        cx="500"
        cy="48"
        r="24"
        fill="#E5CFA3"
        fillOpacity="0.42"
        stroke="#9A7E5A"
        strokeOpacity="0.28"
        strokeWidth="1"
      />

      {/* Swirling ink clouds */}
      <path
        d="M36 46 Q52 34 72 42 Q84 30 102 40 Q114 40 118 50 Q88 54 44 52 Z"
        fill="#8E7354"
        fillOpacity="0.12"
      />
      <path
        d="M356 64 Q374 52 396 58 Q410 46 432 56 Q448 56 452 66 Q412 72 362 69 Z"
        fill="#8E7354"
        fillOpacity="0.12"
      />

      {/* Subtle crossed spirit sword & calligraphy brush */}
      <g
        transform="translate(476 92)"
        stroke="#6B4F35"
        strokeOpacity="0.22"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      >
        {/* Sword */}
        <path d="M-42 36 L34 -40" strokeWidth="3.2" />
        <path d="M-46 40 L-36 30" strokeWidth="4.2" />
        <path d="M-30 18 L-14 34" strokeWidth="2.8" />
        {/* Brush */}
        <path d="M36 36 L-36 -36" strokeWidth="2.8" />
        <path
          d="M-36 -36 Q-47 -40 -46 -50 Q-36 -49 -32 -39 Z"
          fill="#5C422B"
          fillOpacity="0.2"
          strokeWidth="1.2"
        />
      </g>
    </svg>
  );
}

/**
 * Fine-line crossed swords emblem for eyebrow & standard duel mode.
 */
export function XianxiaCrossedSwordsIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M5 19 18.5 5.5 20 4l-1.5 1.5" />
      <path d="M19 19 5.5 5.5 4 4" />
      <path d="m7 14 3 3" />
      <path d="m17 14-3 3" />
      <path d="M4.5 19.5 6.5 17.5" strokeWidth="2.2" />
      <path d="M19.5 19.5 17.5 17.5" strokeWidth="2.2" />
    </svg>
  );
}

/**
 * Classical brush-stroke infinity ribbon for Endless Marathon mode.
 */
export function XianxiaInfinityIcon({ className = 'h-5 w-5' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 36 18"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M18 9C15.2 4.6 10.6 3.5 7.4 5.2C4.2 6.8 4 11.4 7.3 13C10.8 14.7 15.2 13.4 18 9Z" />
      <path d="M18 9C20.8 4.6 25.4 3.5 28.6 5.2C31.8 6.8 32 11.4 28.7 13C25.2 14.7 20.8 13.4 18 9Z" />
      <path d="M11 6.5c-1.5-.2-3 .5-3.5 1.6" strokeWidth="0.9" opacity="0.55" />
      <path d="M25 11.5c1.5.2 3-.5 3.5-1.6" strokeWidth="0.9" opacity="0.55" />
    </svg>
  );
}

/**
 * Circular vermilion ink stamp (e.g., ĐẤU PHÁP, ĐANG CHỌN).
 */
export function XianxiaRedSeal({
  lines,
  className = '',
  size = 'md',
}: {
  lines: readonly string[];
  className?: string;
  size?: 'sm' | 'md';
}) {
  const dims = size === 'sm' ? 'h-[40px] w-[40px] text-[7.5px]' : 'h-[48px] w-[48px] text-[8.5px]';
  return (
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 flex-col items-center justify-center rounded-full border-[1.6px] border-[#B2432A] bg-[#F7E8E1]/88 text-center leading-[1.08] font-extrabold tracking-[0.06em] text-[#A2351F] uppercase shadow-[inset_0_0_0_2px_rgba(178,67,42,0.28)] select-none ${dims} ${className}`}
    >
      {lines.map((line, i) => (
        <span key={i} className="block">
          {line}
        </span>
      ))}
    </span>
  );
}

/**
 * Rectangular double-bordered vermilion/jade stamp for defeated bosses or supreme rank.
 */
export function XianxiaRectStamp({
  label,
  tone = 'sage',
  className = '',
}: {
  label: string;
  tone?: 'sage' | 'vermilion';
  className?: string;
}) {
  const palette =
    tone === 'vermilion'
      ? 'border-[#B2432A] bg-[#F9E6DE]/90 text-[#9B2F1B] shadow-[inset_0_0_0_1.5px_rgba(178,67,42,0.28)]'
      : 'border-[#3E6A4E] bg-[#E3EEE5]/92 text-[#264D35] shadow-[inset_0_0_0_1.5px_rgba(62,106,78,0.25)]';
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-[4px] border-[1.4px] px-1.5 py-[2px] font-vintage text-[9.5px] leading-none font-extrabold tracking-[0.07em] uppercase whitespace-nowrap select-none -rotate-[3deg] ${palette} ${className}`}
    >
      {label}
    </span>
  );
}

/**
 * Ink-wash watercolor character portraits for the 2 playable heroes.
 */
export function HeroPortraitInk({
  heroId,
  className = 'h-12 w-12',
}: {
  heroId: DuelHeroId;
  className?: string;
}) {
  if (heroId === 'goku') {
    return (
      <svg viewBox="0 0 64 64" aria-hidden="true" className={className}>
        <defs>
          <radialGradient id="gokuWash" cx="50%" cy="45%" r="55%">
            <stop offset="0%" stopColor="#F4D392" stopOpacity="0.9" />
            <stop offset="70%" stopColor="#E4B574" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#F6EBD4" stopOpacity="0" />
          </radialGradient>
        </defs>
        <circle cx="32" cy="32" r="30" fill="#F8EFDC" stroke="#7A5B3E" strokeWidth="1.2" />
        <circle cx="32" cy="32" r="27" fill="url(#gokuWash)" stroke="#9A7B56" strokeWidth="0.6" strokeDasharray="2 2" />
        {/* Soft golden-earth qi arcs (no neon) */}
        <path
          d="M15 44 Q12 28 22 18 M49 44 Q52 28 42 18"
          fill="none"
          stroke="#C28632"
          strokeWidth="1.4"
          strokeLinecap="round"
          strokeOpacity="0.65"
        />
        {/* Muted burnt-orange martial gi */}
        <path
          d="M14 55 C16 42 22 39 32 39 C42 39 48 42 50 55 Z"
          fill="#C5622D"
          stroke="#3E2818"
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
        {/* Indigo undershirt V */}
        <path d="M25 40 L32 50 L39 40 Z" fill="#3B536D" stroke="#2B1B12" strokeWidth="1" />
        <path d="M18 49 L46 49" stroke="#3B536D" strokeWidth="2.8" />
        {/* Head */}
        <circle cx="32" cy="29" r="9" fill="#EFCDA8" stroke="#3E2818" strokeWidth="1.3" />
        {/* Eyes & determined brow */}
        <path d="M27.5 28.5 L30.2 29.5 M36.5 28.5 L33.8 29.5" stroke="#2B1B12" strokeWidth="1.2" strokeLinecap="round" />
        <circle cx="29" cy="31" r="1" fill="#2B1B12" />
        <circle cx="35" cy="31" r="1" fill="#2B1B12" />
        <path d="M29.5 34.5 Q32 35.6 34.5 34.5" fill="none" stroke="#5A3924" strokeWidth="1" strokeLinecap="round" />
        {/* Classic spiky sumi-ink hair */}
        <path
          d="M21 29 L16 24 L22 22 L19 14 L27 18 L31 10 L35 17 L44 13 L41 21 L49 23 L42 29 Q39 21 32 21 Q25 21 21 29 Z"
          fill="#2D231E"
          stroke="#1C1410"
          strokeWidth="1"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 64 64" aria-hidden="true" className={className}>
      <defs>
        <radialGradient id="ktWash" cx="50%" cy="42%" r="55%">
          <stop offset="0%" stopColor="#DDE8E1" stopOpacity="0.9" />
          <stop offset="70%" stopColor="#C8D8D2" stopOpacity="0.35" />
          <stop offset="100%" stopColor="#F6EBD4" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="32" cy="32" r="30" fill="#F8EFDC" stroke="#7A5B3E" strokeWidth="1.2" />
      <circle cx="32" cy="32" r="27" fill="url(#ktWash)" stroke="#9A7B56" strokeWidth="0.6" strokeDasharray="2 2" />
      {/* Floating spirit sword behind shoulder */}
      <g transform="translate(46 25) rotate(28)">
        <path d="M0 -18 L2.6 -10 L1.8 11 L-1.8 11 L-2.6 -10 Z" fill="#DDE6E6" stroke="#364C54" strokeWidth="1" />
        <path d="M-5.5 11 L5.5 11" stroke="#8C6B42" strokeWidth="2.1" strokeLinecap="round" />
        <path d="M0 11 L0 19" stroke="#5A3F25" strokeWidth="2" strokeLinecap="round" />
      </g>
      {/* Flowing white-ivory Taoist robe */}
      <path
        d="M15 55 C17 42 23 38 31 38 C39 38 45 42 47 55 Z"
        fill="#F4EDE0"
        stroke="#3E2E20"
        strokeWidth="1.35"
        strokeLinejoin="round"
      />
      <path d="M25 39 L31 52 L38 39" fill="none" stroke="#4D6E6B" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M20 49 Q31 46 42 49" fill="none" stroke="#7A5D3C" strokeWidth="1.8" />
      {/* Head & serene expression */}
      <circle cx="31" cy="27" r="8.2" fill="#EED3B3" stroke="#3E2818" strokeWidth="1.2" />
      <path d="M27.5 27.5 L29.8 27.5 M32.8 27.5 L35 27.5" stroke="#2B1B12" strokeWidth="1.15" strokeLinecap="round" />
      {/* Topknot + jade hairpin + flowing hair */}
      <path
        d="M23 28 Q21 20 31 18 Q41 20 39 28 Q35 21 31 22 Q27 21 23 28 Z"
        fill="#2E2520"
      />
      <circle cx="31" cy="15.5" r="4" fill="#2E2520" />
      <path d="M25 15.5 L37 14" stroke="#4E7B69" strokeWidth="1.5" strokeLinecap="round" />
      <path d="M22.5 27 Q19 36 22 44" fill="none" stroke="#2E2520" strokeWidth="2.2" strokeLinecap="round" />
      {/* Soft wind ribbon */}
      <path
        d="M12 36 Q18 32 23 39"
        fill="none"
        stroke="#5E8580"
        strokeWidth="1.3"
        strokeOpacity="0.65"
        strokeLinecap="round"
      />
    </svg>
  );
}

/**
 * 11 distinct sumi-ink & muted watercolor medallions mapped dynamically by XianxiaBossId.
 */
export function BossInkEmblem({
  bossId,
  className = 'h-14 w-14',
}: {
  bossId: XianxiaBossId;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 64 64"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      {/* Double archival ink medallion frame */}
      <circle cx="32" cy="32" r="30.5" fill="#FBF4E5" stroke="#6E5236" strokeWidth="1.4" />
      <circle cx="32" cy="32" r="27.5" fill="none" stroke="#A68B66" strokeWidth="0.7" />
      <clipPath id={`bossClip-${bossId}`}>
        <circle cx="32" cy="32" r="27" />
      </clipPath>

      <g clipPath={`url(#bossClip-${bossId})`}>
        {bossId === 'outer_disciple' && (
          <>
            <circle cx="32" cy="32" r="27" fill="#E3ECE3" />
            <path d="M0 49 Q18 40 36 47 Q50 42 64 48 L64 64 L0 64 Z" fill="#B8CBB8" fillOpacity="0.55" />
            {/* Bamboo sword angled across */}
            <path d="M16 49 L48 16" stroke="#4D664E" strokeWidth="3.2" strokeLinecap="round" />
            <path d="M19 42 L25 48" stroke="#6E5035" strokeWidth="2.4" strokeLinecap="round" />
            {/* Disciple silhouette */}
            <path d="M18 59 C20 43 25 38 32 38 C39 38 44 43 46 59 Z" fill="#6F8C76" stroke="#2D3E31" strokeWidth="1.3" />
            <circle cx="32" cy="28" r="7.2" fill="#EED2B4" stroke="#3B2B1E" strokeWidth="1.2" />
            <path d="M18 24 L32 14 L46 24 Z" fill="#C9A86A" stroke="#5A4223" strokeWidth="1.3" strokeLinejoin="round" />
            <path d="M23 21 Q32 18 41 21" fill="none" stroke="#8C6B3B" strokeWidth="1" />
          </>
        )}

        {bossId === 'steward' && (
          <>
            <circle cx="32" cy="32" r="27" fill="#E1EAEF" />
            <path d="M8 18 Q24 12 38 18" fill="none" stroke="#7894A6" strokeWidth="2" strokeOpacity="0.35" strokeLinecap="round" />
            {/* Floating command tablet / talisman */}
            <g transform="translate(45 26) rotate(8)">
              <rect x="-5.5" y="-11" width="11" height="22" rx="2" fill="#EAD088" stroke="#6E4F22" strokeWidth="1.2" />
              <path d="M-2 -6 L2 -6 M0 -6 L0 6 M-3 1 L3 1" stroke="#9B3926" strokeWidth="1.3" strokeLinecap="round" />
            </g>
            {/* Steward robe */}
            <path d="M14 59 C16 42 22 37 31 37 C40 37 45 42 47 59 Z" fill="#466982" stroke="#233746" strokeWidth="1.3" />
            <path d="M25 38 L31 50 L37 38" fill="none" stroke="#E8DEC8" strokeWidth="1.8" />
            <circle cx="31" cy="26" r="7.2" fill="#EBD0B2" stroke="#3B2B1E" strokeWidth="1.2" />
            <path d="M23 24 L39 24 L36 16 L26 16 Z" fill="#2E3D4B" stroke="#1E2830" strokeWidth="1.1" />
            <path d="M29 33 Q31 39 33 33" fill="none" stroke="#4D4842" strokeWidth="1.5" strokeLinecap="round" />
          </>
        )}

        {bossId === 'core_disciple' && (
          <>
            <circle cx="32" cy="32" r="27" fill="#F2E7CB" />
            {/* Golden core halo */}
            <circle cx="32" cy="26" r="16" fill="none" stroke="#C59339" strokeWidth="1.3" strokeDasharray="3 2.5" strokeOpacity="0.65" />
            <circle cx="46" cy="20" r="4.5" fill="#DFAA44" stroke="#7A5218" strokeWidth="1" />
            {/* Sword */}
            <path d="M15 48 L43 18" stroke="#857458" strokeWidth="2.4" strokeLinecap="round" />
            {/* Golden robe */}
            <path d="M15 59 C17 42 23 37 32 37 C41 37 47 42 49 59 Z" fill="#C79238" stroke="#573B12" strokeWidth="1.3" />
            <path d="M25 38 L32 50 L39 38" fill="none" stroke="#F8EED8" strokeWidth="2" />
            <circle cx="32" cy="27" r="7.2" fill="#F0D4B4" stroke="#3D2A1A" strokeWidth="1.2" />
            <path d="M24 27 Q23 18 32 17 Q41 18 40 27 Q36 21 32 22 Q28 21 24 27 Z" fill="#2C221C" />
            <path d="M28 15 L36 15" stroke="#B88228" strokeWidth="2" strokeLinecap="round" />
          </>
        )}

        {bossId === 'elder' && (
          <>
            <circle cx="32" cy="32" r="27" fill="#EAE3EE" />
            {/* Formation rings */}
            <circle cx="32" cy="32" r="21" fill="none" stroke="#6E5A82" strokeWidth="1" strokeOpacity="0.55" />
            <circle cx="32" cy="32" r="15" fill="none" stroke="#6E5A82" strokeWidth="0.9" strokeDasharray="3 3" strokeOpacity="0.6" />
            {/* Small orbit blades */}
            <path d="M32 7 L34 13 L30 13 Z M57 32 L51 34 L51 30 Z M7 32 L13 30 L13 34 Z" fill="#5D4B70" />
            {/* Meditating silhouette */}
            <path d="M16 54 Q22 44 32 42 Q42 44 48 54 Q32 58 16 54 Z" fill="#6B5A7A" stroke="#33273D" strokeWidth="1.3" />
            <path d="M22 44 C23 36 27 33 32 33 C37 33 41 36 42 44 Z" fill="#EAE2F0" stroke="#3D3048" strokeWidth="1.2" />
            <circle cx="32" cy="26" r="6.5" fill="#EED4B8" stroke="#3A2B1F" strokeWidth="1.1" />
            {/* Long white sage beard */}
            <path d="M29 31 Q32 40 35 31 Z" fill="#F6F2EA" stroke="#6D635B" strokeWidth="0.8" />
            <path d="M26 22 Q32 15 38 22" fill="none" stroke="#E8E3DC" strokeWidth="2.8" strokeLinecap="round" />
          </>
        )}

        {bossId === 'demon_lord' && (
          <>
            <circle cx="32" cy="32" r="27" fill="#E6D8D5" />
            {/* Ink smoke wisps */}
            <path d="M8 52 Q16 28 28 38 M56 50 Q48 26 36 38" fill="none" stroke="#7A2B2B" strokeWidth="3" strokeOpacity="0.32" strokeLinecap="round" />
            {/* Shadow sovereign cloak */}
            <path d="M11 60 L20 35 L32 39 L44 35 L53 60 Z" fill="#2E2326" stroke="#191012" strokeWidth="1.3" strokeLinejoin="round" />
            <path d="M25 38 L32 50 L39 38" fill="#8E3230" />
            <circle cx="32" cy="28" r="7.5" fill="#46373B" stroke="#1F1618" strokeWidth="1.2" />
            {/* Crimson eyes */}
            <path d="M27.5 27.5 L30.5 28.5 M36.5 27.5 L33.5 28.5" stroke="#CC4A3E" strokeWidth="1.6" strokeLinecap="round" />
            {/* Horned dark crown */}
            <path d="M25 22 L19 10 L29 19 L32 13 L35 19 L45 10 L39 22 Z" fill="#2A1F22" stroke="#181012" strokeWidth="1" strokeLinejoin="round" />
          </>
        )}

        {bossId === 'heavenly_tribulation' && (
          <>
            <circle cx="32" cy="32" r="27" fill="#DCD8E3" />
            {/* Heavy storm clouds */}
            <path d="M2 24 Q14 10 28 18 Q40 8 54 18 Q62 18 64 26 L64 31 Q32 34 2 30 Z" fill="#484154" stroke="#2D2836" strokeWidth="1.1" />
            <path d="M6 20 Q20 14 34 20 Q46 14 58 21" fill="none" stroke="#857D96" strokeWidth="1.3" strokeOpacity="0.55" />
            {/* Jagged lightning bolts */}
            <path d="M33 23 L25 38 L33 38 L26 56 L42 34 L34 34 L41 22 Z" fill="#E8CA6E" stroke="#6E4F1B" strokeWidth="1.1" strokeLinejoin="round" />
            <path d="M16 28 L12 40 L17 40 L14 50" fill="none" stroke="#F0D88A" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M49 27 L52 38 L47 38 L50 48" fill="none" stroke="#D9C37E" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          </>
        )}

        {bossId === 'giant_ape' && (
          <>
            <circle cx="32" cy="32" r="27" fill="#E9DEC8" />
            {/* Mountain ridge */}
            <path d="M0 54 L16 44 L32 50 L48 42 L64 54 L64 64 L0 64 Z" fill="#8C6D4B" fillOpacity="0.5" />
            {/* Colossal ape shoulders & head */}
            <path d="M12 60 C10 42 18 31 32 31 C46 31 54 42 52 60 Z" fill="#4A382B" stroke="#271C14" strokeWidth="1.3" />
            <circle cx="32" cy="24" r="10" fill="#5A4332" stroke="#271C14" strokeWidth="1.3" />
            <circle cx="22" cy="23" r="3" fill="#5A4332" stroke="#271C14" strokeWidth="1" />
            <circle cx="42" cy="23" r="3" fill="#5A4332" stroke="#271C14" strokeWidth="1" />
            {/* Brow & roaring mouth */}
            <ellipse cx="32" cy="27" rx="6.5" ry="5" fill="#C49A74" />
            <path d="M27.5 23 L30.5 24 M36.5 23 L33.5 24" stroke="#1E140E" strokeWidth="1.5" strokeLinecap="round" />
            <ellipse cx="32" cy="29.5" rx="3.4" ry="2.1" fill="#361E18" />
            <path d="M29.6 28.5 L30.4 29.8 M34.4 28.5 L33.6 29.8" stroke="#F4ECE0" strokeWidth="0.9" />
          </>
        )}

        {bossId === 'nine_tailed_fox' && (
          <>
            <circle cx="32" cy="32" r="27" fill="#ECE1DE" />
            {/* Pale full moon */}
            <circle cx="41" cy="22" r="11" fill="#FBF5E6" stroke="#C9B29A" strokeWidth="0.9" />
            {/* Sweeping fan of white ink-edged tails */}
            <path d="M30 48 Q12 46 8 30 Q18 32 28 43 Z" fill="#FBF7F0" stroke="#7A5259" strokeWidth="1" />
            <path d="M31 46 Q16 32 15 16 Q25 22 30 40 Z" fill="#FBF7F0" stroke="#7A5259" strokeWidth="1" />
            <path d="M33 46 Q25 25 28 11 Q35 20 34 41 Z" fill="#FBF7F0" stroke="#7A5259" strokeWidth="1" />
            <path d="M36 47 Q46 31 54 22 Q53 34 39 48 Z" fill="#FBF7F0" stroke="#7A5259" strokeWidth="1" />
            {/* Fox body & ears */}
            <path d="M28 54 Q30 39 38 36 Q46 38 47 54 Z" fill="#FFFBF4" stroke="#6E444C" strokeWidth="1.2" />
            <path d="M34 32 L33 24 L38 29 L43 24 L42 32 Q41 38 38 38 Q35 38 34 32 Z" fill="#FFFBF4" stroke="#6E444C" strokeWidth="1.2" strokeLinejoin="round" />
            <path d="M36 33 L37.5 33.5 M40 33 L38.5 33.5" stroke="#9B3942" strokeWidth="1.1" strokeLinecap="round" />
            <circle cx="38" cy="36" r="1" fill="#4A2E33" />
          </>
        )}

        {bossId === 'azure_dragon' && (
          <>
            <circle cx="32" cy="32" r="27" fill="#DCE8E7" />
            {/* Swirling clouds */}
            <path d="M4 46 Q14 40 24 44 Q32 39 42 44 Q52 40 60 46" fill="none" stroke="#89ACA8" strokeWidth="3.5" strokeLinecap="round" strokeOpacity="0.45" />
            {/* Coiled mineral-teal eastern dragon body */}
            <path
              d="M14 44 C10 34 22 28 28 36 C34 44 46 42 48 30 C50 20 38 14 29 19"
              fill="none"
              stroke="#2E6F76"
              strokeWidth="8.5"
              strokeLinecap="round"
            />
            <path
              d="M14 44 C10 34 22 28 28 36 C34 44 46 42 48 30 C50 20 38 14 29 19"
              fill="none"
              stroke="#8EBAB8"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeDasharray="2.5 3.5"
            />
            {/* Dragon head & antlers */}
            <path d="M21 19 L31 15 L34 21 L26 24 L20 22 Z" fill="#2A656B" stroke="#183D40" strokeWidth="1" strokeLinejoin="round" />
            <path d="M29 15 L32 9 M31 15 L37 11" stroke="#8E6F3A" strokeWidth="1.2" strokeLinecap="round" />
            <path d="M20 21 Q14 19 11 23 M21 23 Q15 26 12 29" fill="none" stroke="#224E52" strokeWidth="1" strokeLinecap="round" />
            <circle cx="27" cy="18.5" r="1.2" fill="#E8CA72" />
            {/* Pearl */}
            <circle cx="15" cy="16" r="2.6" fill="#E8C26A" stroke="#8C621D" strokeWidth="0.9" />
          </>
        )}

        {bossId === 'sun_wukong' && (
          <>
            <circle cx="32" cy="32" r="27" fill="#F2E4C6" />
            {/* Somersault cloud */}
            <path d="M12 50 Q18 44 26 48 Q34 43 42 48 Q50 45 54 51 Q34 57 12 50 Z" fill="#FFF8EC" stroke="#A68C63" strokeWidth="1.1" />
            {/* Ruyi Jingu Bang staff across shoulders */}
            <path d="M10 38 L54 18" stroke="#9B3224" strokeWidth="3.2" strokeLinecap="round" />
            <path d="M10 38 L16 35.2 M48 20.8 L54 18" stroke="#C99838" strokeWidth="3.8" strokeLinecap="round" />
            {/* Golden-brown armor & cape */}
            <path d="M22 47 L25 34 L39 34 L42 47 Z" fill="#B87628" stroke="#4D2C10" strokeWidth="1.2" strokeLinejoin="round" />
            <path d="M27 35 L32 43 L37 35" fill="#9E3826" />
            {/* Monkey King head + golden circlet */}
            <circle cx="32" cy="25" r="7.5" fill="#8C592C" stroke="#3D220E" strokeWidth="1.2" />
            <ellipse cx="32" cy="26.5" rx="5.2" ry="4.4" fill="#E8C299" />
            <path d="M25.5 21.5 Q32 18.5 38.5 21.5" fill="none" stroke="#C9952C" strokeWidth="2.1" strokeLinecap="round" />
            {/* Phoenix feathers */}
            <path d="M30 18 Q22 10 14 13 M34 18 Q42 10 50 13" fill="none" stroke="#A63424" strokeWidth="1.4" strokeLinecap="round" />
            <circle cx="29.8" cy="26" r="1" fill="#2A180B" />
            <circle cx="34.2" cy="26" r="1" fill="#2A180B" />
          </>
        )}

        {bossId === 'atomic_kaiju' && (
          <>
            <circle cx="32" cy="32" r="27" fill="#DCE2E3" />
            {/* Ukiyo-e woodblock sun disk behind */}
            <circle cx="32" cy="24" r="15" fill="#E6DAC2" stroke="#B29C7A" strokeWidth="0.8" />
            {/* Towering kaiju body + jagged dorsal fins */}
            <path
              d="M24 52 L22 39 L16 36 L21 31 L16 25 L23 23 L26 16 L33 14 L38 19 L46 21 L44 26 L38 27 L41 37 L44 52 Z"
              fill="#38444A"
              stroke="#1E2528"
              strokeWidth="1.2"
              strokeLinejoin="round"
            />
            {/* Dorsal mineral-blue ink spines */}
            <path
              d="M22 39 L17 36 L22 33 M21 30 L17 25 L23 24"
              fill="#6C98A8"
              stroke="#2D4A56"
              strokeWidth="0.8"
            />
            <circle cx="36.5" cy="19.5" r="1.2" fill="#E8CA7A" />
            {/* Roaring jaw */}
            <path d="M39 23 L45 25" stroke="#B2432A" strokeWidth="1.1" strokeLinecap="round" />
            {/* Great woodblock waves */}
            <path
              d="M0 46 Q10 38 18 47 Q28 40 38 48 Q48 38 64 46 L64 64 L0 64 Z"
              fill="#466276"
              stroke="#23333E"
              strokeWidth="1.1"
            />
            <path
              d="M4 46 Q12 41 18 47 Q26 42 36 48 Q47 41 58 46"
              fill="none"
              stroke="#F3EFE4"
              strokeWidth="2"
              strokeLinecap="round"
            />
          </>
        )}
      </g>
    </svg>
  );
}
