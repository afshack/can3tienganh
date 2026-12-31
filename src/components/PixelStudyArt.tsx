import React, { useId } from 'react';

export type PixelCatVariant = 'search' | 'cheer' | 'study';

export type PixelDockTab =
  | 'learn'
  | 'arena'
  | 'practice'
  | 'lexicon'
  | 'analytics'
  | 'settings';

interface BasePixelProps {
  className?: string;
  title?: string;
}

/** Crisp integer pixel span helper for cleaner SVG pixel-art declarations. */
function Px({
  x,
  y,
  w = 1,
  h = 1,
  fill,
  opacity,
}: {
  x: number;
  y: number;
  w?: number;
  h?: number;
  fill: string;
  opacity?: number;
}) {
  return (
    <rect
      x={x}
      y={y}
      width={w}
      height={h}
      fill={fill}
      fillOpacity={opacity}
    />
  );
}

/** Small horizontal book row helper for attic bookshelves. */
function BookRow({
  x,
  y,
  books,
}: {
  x: number;
  y: number;
  books: ReadonlyArray<{ w: number; h: number; c: string; band?: string }>;
}) {
  let cursor = x;
  return (
    <g>
      {books.map((b, i) => {
        const bx = cursor;
        cursor += b.w;
        const by = y - b.h;
        return (
          <g key={`${x}-${y}-${i}`}>
            <Px x={bx} y={by} w={b.w} h={b.h} fill={b.c} />
            <Px x={bx} y={by} w={1} h={b.h} fill="#FFFFFF" opacity={0.14} />
            {b.band ? (
              <Px x={bx} y={by + 2} w={b.w} h={1} fill={b.band} />
            ) : null}
            <Px x={bx + b.w - 1} y={by} w={1} h={b.h} fill="#1E110B" opacity={0.35} />
          </g>
        );
      })}
    </g>
  );
}

/* ============================================================================
   1. PIXEL STUDY ROOM BANNER (Cozy Attic Lo-Fi Study Scene)
   ============================================================================ */

export interface PixelStudyRoomBannerProps extends BasePixelProps {
  /** Fade the lower edge seamlessly into walnut background #2B1B14. */
  showFade?: boolean;
  /** Subtle framing option for header bands of different heights. */
  preserveAspectRatio?: string;
}

/**
 * Pure SVG 16-bit pixel attic study room backdrop:
 * night window with crescent moon & stars, warm fairy-light strings,
 * wooden bookshelves, potted plants, glowing storm lantern, and study desk.
 */
export const PixelStudyRoomBanner: React.FC<PixelStudyRoomBannerProps> = ({
  className = 'w-full h-full',
  title = 'Phòng học gác mái pixel',
  showFade = true,
  preserveAspectRatio = 'xMidYMid slice',
}) => {
  const uid = useId().replace(/:/g, '');
  const fadeId = `psb-fade-${uid}`;
  const lanternId = `psb-lantern-${uid}`;

  return (
    <svg
      viewBox="0 0 160 72"
      preserveAspectRatio={preserveAspectRatio}
      shapeRendering="crispEdges"
      className={className}
      role={title ? 'img' : undefined}
      aria-label={title || undefined}
      aria-hidden={title ? undefined : true}
      style={{ imageRendering: 'pixelated' }}
    >
      <defs>
        <linearGradient id={fadeId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#2B1B14" stopOpacity="0" />
          <stop offset="58%" stopColor="#2B1B14" stopOpacity="0" />
          <stop offset="82%" stopColor="#2B1B14" stopOpacity="0.62" />
          <stop offset="100%" stopColor="#2B1B14" stopOpacity="1" />
        </linearGradient>
        <radialGradient id={lanternId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FFF2B2" stopOpacity="0.6" />
          <stop offset="45%" stopColor="#F2B84B" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#F2B84B" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* --- Back Wall Wood Planks --- */}
      <Px x={0} y={0} w={160} h={72} fill="#3A251B" />
      <Px x={0} y={0} w={160} h={10} fill="#321F16" />
      <Px x={0} y={10} w={160} h={1} fill="#26160F" />
      <Px x={0} y={22} w={160} h={1} fill="#2A1810" opacity={0.55} />
      <Px x={0} y={34} w={160} h={1} fill="#2A1810" opacity={0.55} />
      <Px x={0} y={46} w={160} h={1} fill="#2A1810" opacity={0.55} />
      {/* Vertical subtle plank seams */}
      <Px x={24} y={0} w={1} h={54} fill="#2A1810" opacity={0.35} />
      <Px x={48} y={0} w={1} h={54} fill="#2A1810" opacity={0.35} />
      <Px x={112} y={0} w={1} h={54} fill="#2A1810" opacity={0.35} />
      <Px x={136} y={0} w={1} h={54} fill="#2A1810" opacity={0.35} />

      {/* --- Sloped Attic Ceiling Beams --- */}
      <Px x={0} y={0} w={160} h={4} fill="#26160F" />
      <Px x={0} y={4} w={160} h={1} fill="#5C3B28" />
      {/* Left diagonal rafter (stepped pixel beam) */}
      <Px x={0} y={12} w={6} h={4} fill="#26160F" />
      <Px x={6} y={9} w={8} h={4} fill="#26160F" />
      <Px x={14} y={6} w={10} h={4} fill="#26160F" />
      <Px x={24} y={4} w={12} h={4} fill="#26160F" />
      <Px x={0} y={11} w={6} h={2} fill="#66402B" />
      <Px x={6} y={8} w={8} h={2} fill="#66402B" />
      <Px x={14} y={5} w={10} h={2} fill="#66402B" />
      <Px x={24} y={3} w={12} h={2} fill="#66402B" />
      {/* Right diagonal rafter */}
      <Px x={154} y={12} w={6} h={4} fill="#26160F" />
      <Px x={146} y={9} w={8} h={4} fill="#26160F" />
      <Px x={136} y={6} w={10} h={4} fill="#26160F" />
      <Px x={124} y={4} w={12} h={4} fill="#26160F" />
      <Px x={154} y={11} w={6} h={2} fill="#66402B" />
      <Px x={146} y={8} w={8} h={2} fill="#66402B" />
      <Px x={136} y={5} w={10} h={2} fill="#66402B" />
      <Px x={124} y={3} w={12} h={2} fill="#66402B" />
      {/* Corner wood posts */}
      <Px x={44} y={4} w={4} h={50} fill="#4E3021" />
      <Px x={47} y={4} w={1} h={50} fill="#26160F" />
      <Px x={44} y={4} w={1} h={50} fill="#6E4630" opacity={0.6} />
      <Px x={112} y={4} w={4} h={50} fill="#4E3021" />
      <Px x={112} y={4} w={1} h={50} fill="#26160F" />
      <Px x={115} y={4} w={1} h={50} fill="#6E4630" opacity={0.6} />

      {/* --- Center Attic Night Window --- */}
      {/* Outer window trim */}
      <Px x={52} y={8} w={56} h={38} fill="#2A1810" />
      <Px x={53} y={9} w={54} h={36} fill="#6A442E" />
      <Px x={55} y={11} w={50} h={32} fill="#2A1810" />

      {/* Night sky banded pixel gradient */}
      <Px x={56} y={12} w={48} h={7} fill="#261E42" />
      <Px x={56} y={19} w={48} h={6} fill="#322857" />
      <Px x={56} y={25} w={48} h={5} fill="#453770" />
      <Px x={56} y={30} w={48} h={4} fill="#5C4A82" />
      <Px x={56} y={34} w={48} h={4} fill="#81638C" />
      <Px x={56} y={38} w={48} h={4} fill="#AD7D84" />

      {/* Distant purple pixel clouds / hills */}
      <Px x={56} y={37} w={12} h={5} fill="#3D2D59" />
      <Px x={59} y={35} w={7} h={2} fill="#3D2D59" />
      <Px x={68} y={39} w={10} h={3} fill="#4C3866" />
      <Px x={88} y={38} w={16} h={4} fill="#3D2D59" />
      <Px x={92} y={36} w={10} h={2} fill="#3D2D59" />
      <Px x={95} y={34} w={5} h={2} fill="#4C3866" />
      {/* Distant tiny horizon trees */}
      <Px x={61} y={33} w={2} h={2} fill="#2B1F42" />
      <Px x={60} y={34} w={4} h={2} fill="#2B1F42" />
      <Px x={97} y={32} w={2} h={2} fill="#2B1F42" />
      <Px x={96} y={33} w={4} h={2} fill="#2B1F42" />

      {/* Glowing Crescent Moon */}
      <Px x={65} y={16} w={5} h={5} fill="#FFF2B2" opacity={0.14} />
      <Px x={66} y={15} w={3} h={7} fill="#FFF2B2" opacity={0.1} />
      <Px x={66} y={16} w={3} h={1} fill="#FFF4BF" />
      <Px x={65} y={17} w={2} h={3} fill="#FFF4BF" />
      <Px x={66} y={20} w={3} h={1} fill="#F7DC88" />
      <Px x={67} y={17} w={2} h={1} fill="#261E42" />
      <Px x={67} y={18} w={2} h={1} fill="#322857" />
      <Px x={67} y={19} w={2} h={1} fill="#322857" />

      {/* Twinkling Pixel Stars */}
      <Px x={59} y={14} w={1} h={1} fill="#FFF4BF" />
      <Px x={74} y={15} w={1} h={1} fill="#FFE38A" />
      <Px x={83} y={14} w={1} h={1} fill="#FFF8DC" />
      <Px x={82} y={15} w={3} h={1} fill="#FFE38A" opacity={0.45} />
      <Px x={92} y={17} w={1} h={1} fill="#FFF4BF" />
      <Px x={99} y={14} w={1} h={1} fill="#E6DEFF" />
      <Px x={78} y={22} w={1} h={1} fill="#FFF4BF" />
      <Px x={86} y={20} w={1} h={1} fill="#E6DEFF" />
      <Px x={95} y={23} w={1} h={1} fill="#FFE38A" />
      <Px x={61} y={23} w={1} h={1} fill="#E6DEFF" />
      <Px x={68} y={26} w={1} h={1} fill="#FFE38A" opacity={0.85} />
      <Px x={90} y={27} w={1} h={1} fill="#FFF4BF" opacity={0.85} />

      {/* Window Mullions (Crisp Grid) */}
      <Px x={79} y={12} w={2} h={30} fill="#4D3021" />
      <Px x={79} y={12} w={1} h={30} fill="#2A1810" />
      <Px x={67} y={12} w={1} h={30} fill="#3D261C" />
      <Px x={92} y={12} w={1} h={30} fill="#3D261C" />
      <Px x={56} y={26} w={48} h={2} fill="#4D3021" />
      <Px x={56} y={27} w={48} h={1} fill="#2A1810" />
      {/* Window Sill */}
      <Px x={50} y={44} w={60} h={3} fill="#7A4E33" />
      <Px x={50} y={44} w={60} h={1} fill="#A36E45" />
      <Px x={50} y={47} w={60} h={1} fill="#2A1810" />

      {/* Tiny Potted Succulents on Windowsill */}
      <Px x={58} y={41} w={4} h={3} fill="#B35432" />
      <Px x={57} y={40} w={6} h={1} fill="#D16B43" />
      <Px x={58} y={38} w={4} h={2} fill="#4C8A4B" />
      <Px x={59} y={37} w={2} h={1} fill="#7BC265" />
      <Px x={60} y={38} w={1} h={1} fill="#9CD97E" />

      <Px x={99} y={42} w={4} h={2} fill="#8C5A37" />
      <Px x={98} y={41} w={6} h={1} fill="#B3794C" />
      <Px x={99} y={39} w={4} h={2} fill="#3E7541" />
      <Px x={100} y={38} w={2} h={1} fill="#6CB059" />

      {/* --- Left Bookshelf (Warm Walnut Wood) --- */}
      <Px x={3} y={14} w={37} h={42} fill="#26160F" />
      <Px x={4} y={15} w={35} h={40} fill="#4D3021" />
      <Px x={6} y={17} w={31} h={36} fill="#2B1B14" />
      {/* Shelf planks */}
      <Px x={5} y={29} w={33} h={2} fill="#6D452E" />
      <Px x={5} y={29} w={33} h={1} fill="#8C5C3E" />
      <Px x={5} y={42} w={33} h={2} fill="#6D452E" />
      <Px x={5} y={42} w={33} h={1} fill="#8C5C3E" />
      {/* Shelf 1 books */}
      <BookRow
        x={7}
        y={29}
        books={[
          { w: 3, h: 10, c: '#A8422A', band: '#F2B84B' },
          { w: 4, h: 11, c: '#3D6E48', band: '#E8D6B3' },
          { w: 3, h: 9, c: '#3A537D', band: '#D98B2B' },
          { w: 4, h: 10, c: '#C48A32', band: '#5C2E12' },
          { w: 3, h: 8, c: '#7D3B5E', band: '#F2DEC0' },
          { w: 2, h: 10, c: '#E6D4B2' },
          { w: 4, h: 11, c: '#8F3E2A', band: '#F2B84B' },
        ]}
      />
      {/* Leaning cream notebook on shelf 1 */}
      <Px x={31} y={21} w={3} h={8} fill="#D9B98A" />
      <Px x={32} y={20} w={3} h={8} fill="#C49A62" />
      {/* Shelf 2 books & small potted plant */}
      <BookRow
        x={7}
        y={42}
        books={[
          { w: 4, h: 11, c: '#476A7D', band: '#EBD9BE' },
          { w: 3, h: 9, c: '#BA5A36', band: '#FFE38A' },
          { w: 3, h: 10, c: '#5E4378', band: '#D9B98A' },
          { w: 4, h: 8, c: '#587842', band: '#F2E4CE' },
          { w: 3, h: 10, c: '#A8742E', band: '#2A1810' },
        ]}
      />
      {/* Small hourglass next to books */}
      <Px x={26} y={34} w={5} h={1} fill="#D9A154" />
      <Px x={27} y={35} w={3} h={2} fill="#C9E6EE" opacity={0.75} />
      <Px x={28} y={37} w={1} h={1} fill="#F2B84B" />
      <Px x={27} y={38} w={3} h={3} fill="#C9E6EE" opacity={0.65} />
      <Px x={27} y={39} w={3} h={2} fill="#F2B84B" />
      <Px x={26} y={41} w={5} h={1} fill="#D9A154" />
      {/* Shelf 3 books */}
      <BookRow
        x={7}
        y={53}
        books={[
          { w: 3, h: 8, c: '#8F3E2A', band: '#FFE38A' },
          { w: 4, h: 9, c: '#355E56', band: '#EBD9BE' },
          { w: 4, h: 8, c: '#C48A32', band: '#3D2212' },
          { w: 3, h: 7, c: '#49527D' },
          { w: 4, h: 9, c: '#B35432', band: '#F7EEDB' },
          { w: 4, h: 8, c: '#4F6E42', band: '#F2B84B' },
          { w: 3, h: 7, c: '#7D423A' },
        ]}
      />

      {/* --- Right Bookshelf & Framed Notes --- */}
      <Px x={120} y={14} w={37} h={42} fill="#26160F" />
      <Px x={121} y={15} w={35} h={40} fill="#4D3021" />
      <Px x={123} y={17} w={31} h={36} fill="#2B1B14" />
      <Px x={122} y={29} w={33} h={2} fill="#6D452E" />
      <Px x={122} y={29} w={33} h={1} fill="#8C5C3E" />
      <Px x={122} y={42} w={33} h={2} fill="#6D452E" />
      <Px x={122} y={42} w={33} h={1} fill="#8C5C3E" />
      {/* Shelf 1 right: books + globe */}
      <BookRow
        x={124}
        y={29}
        books={[
          { w: 3, h: 10, c: '#3D6E48', band: '#FFE38A' },
          { w: 4, h: 9, c: '#BA5A36', band: '#F7EEDB' },
          { w: 3, h: 11, c: '#435882', band: '#E8B84B' },
          { w: 3, h: 8, c: '#D49A42', band: '#4D2B14' },
          { w: 3, h: 10, c: '#7D3B5E', band: '#EBD9BE' },
        ]}
      />
      {/* Vintage globe */}
      <Px x={144} y={21} w={6} h={5} fill="#49878F" />
      <Px x={145} y={20} w={4} h={7} fill="#49878F" />
      <Px x={145} y={22} w={2} h={2} fill="#6FA85D" />
      <Px x={148} y={23} w={1} h={2} fill="#6FA85D" />
      <Px x={145} y={21} w={1} h={1} fill="#9EE0E8" />
      <Px x={146} y={27} w={2} h={1} fill="#D9A154" />
      <Px x={144} y={28} w={6} h={1} fill="#B37934" />
      {/* Shelf 2 right: books & potted trailing plant */}
      <BookRow
        x={124}
        y={42}
        books={[
          { w: 4, h: 10, c: '#A8422A', band: '#F7EEDB' },
          { w: 3, h: 8, c: '#4F6E42', band: '#FFE38A' },
          { w: 4, h: 11, c: '#C48A32', band: '#3D2212' },
          { w: 3, h: 9, c: '#54467A', band: '#EBD9BE' },
          { w: 4, h: 10, c: '#3D6E6B', band: '#F2B84B' },
          { w: 3, h: 8, c: '#8F3E2A' },
        ]}
      />
      {/* Shelf 3 right */}
      <BookRow
        x={124}
        y={53}
        books={[
          { w: 4, h: 9, c: '#3A537D', band: '#FFE38A' },
          { w: 3, h: 8, c: '#B35432', band: '#F7EEDB' },
          { w: 4, h: 9, c: '#3E7541', band: '#D9A154' },
          { w: 4, h: 7, c: '#D49A42' },
          { w: 3, h: 9, c: '#7D3B5E', band: '#FFE38A' },
          { w: 4, h: 8, c: '#476A7D', band: '#EBD9BE' },
        ]}
      />

      {/* --- Hanging Vine Plant on Left Beam --- */}
      <Px x={42} y={7} w={1} h={3} fill="#8C6B4A" />
      <Px x={39} y={10} w={7} h={4} fill="#B35432" />
      <Px x={38} y={9} w={9} h={1} fill="#D9724B" />
      <Px x={39} y={14} w={7} h={1} fill="#7D331B" />
      {/* Vine foliage */}
      <Px x={39} y={8} w={7} h={2} fill="#4A8A48" />
      <Px x={40} y={7} w={5} h={1} fill="#7BC265" />
      <Px x={38} y={11} w={2} h={3} fill="#3E7541" />
      <Px x={37} y={14} w={2} h={3} fill="#5FA052" />
      <Px x={44} y={11} w={2} h={4} fill="#3E7541" />
      <Px x={45} y={15} w={2} h={3} fill="#5FA052" />
      <Px x={46} y={18} w={2} h={2} fill="#7BC265" />
      <Px x={41} y={14} w={2} h={2} fill="#5FA052" />

      {/* --- Hanging Vine Plant on Right Post --- */}
      <Px x={117} y={7} w={1} h={3} fill="#8C6B4A" />
      <Px x={114} y={10} w={6} h={3} fill="#9C6038" />
      <Px x={113} y={9} w={8} h={1} fill="#C48352" />
      <Px x={114} y={8} w={6} h={2} fill="#4A8A48" />
      <Px x={113} y={11} w={2} h={4} fill="#3E7541" />
      <Px x={112} y={15} w={2} h={2} fill="#7BC265" />
      <Px x={118} y={12} w={2} h={3} fill="#5FA052" />

      {/* --- Draped Warm Fairy Lights --- */}
      {/* String wire left-to-center-to-right */}
      <Px x={4} y={13} w={12} h={1} fill="#2A1810" />
      <Px x={16} y={14} w={14} h={1} fill="#2A1810" />
      <Px x={30} y={13} w={14} h={1} fill="#2A1810" />
      <Px x={44} y={10} w={14} h={1} fill="#2A1810" />
      <Px x={58} y={9} w={44} h={1} fill="#2A1810" />
      <Px x={102} y={10} w={14} h={1} fill="#2A1810" />
      <Px x={116} y={13} w={14} h={1} fill="#2A1810" />
      <Px x={130} y={14} w={14} h={1} fill="#2A1810" />
      <Px x={144} y={13} w={12} h={1} fill="#2A1810" />

      {/* Fairy light bulbs + golden glow halos */}
      {[
        [10, 14],
        [23, 15],
        [36, 14],
        [49, 11],
        [63, 10],
        [78, 10],
        [93, 10],
        [108, 11],
        [123, 14],
        [136, 15],
        [149, 14],
      ].map(([bx, by], i) => (
        <g key={`bulb-${i}`}>
          <Px x={bx - 2} y={by - 1} w={5} h={4} fill="#F2B84B" opacity={0.18} />
          <Px x={bx - 1} y={by} w={3} h={2} fill="#FFE38A" opacity={0.45} />
          <Px x={bx} y={by} w={1} h={2} fill="#FFF7C8" />
        </g>
      ))}

      {/* --- Study Desk Foreground --- */}
      <Px x={0} y={53} w={160} h={19} fill="#362015" />
      {/* Desk tabletop surface */}
      <Px x={0} y={51} w={160} h={5} fill="#6E462E" />
      <Px x={0} y={51} w={160} h={1} fill="#9E6A42" />
      <Px x={0} y={55} w={160} h={1} fill="#2A1810" />
      <Px x={0} y={56} w={160} h={2} fill="#4A2E1E" />

      {/* Brass Storm Lantern on Right Side of Desk with Warm Pixel Halo */}
      <circle cx={108} cy={43} r={20} fill={`url(#${lanternId})`} />
      {/* Lantern glowing frame */}
      <Px x={105} y={36} w={6} h={1} fill="#2A1810" />
      <Px x={106} y={35} w={4} h={1} fill="#D9A154" />
      <Px x={104} y={37} w={8} h={2} fill="#8C5A2B" />
      <Px x={105} y={37} w={6} h={1} fill="#C98A3B" />
      <Px x={104} y={39} w={8} h={9} fill="#2A1810" />
      <Px x={105} y={39} w={6} h={8} fill="#FFE38A" />
      <Px x={106} y={40} w={4} h={6} fill="#FFF8D2" />
      <Px x={107} y={41} w={2} h={4} fill="#FFFFFF" />
      {/* Lantern vertical bars */}
      <Px x={104} y={39} w={1} h={9} fill="#5C361B" />
      <Px x={111} y={39} w={1} h={9} fill="#5C361B" />
      <Px x={103} y={48} w={10} h={3} fill="#7A4E33" />
      <Px x={104} y={48} w={8} h={1} fill="#D9A154" />
      <Px x={103} y={50} w={10} h={1} fill="#2A1810" />
      {/* Lantern pool of light on tabletop */}
      <Px x={92} y={51} w={32} h={2} fill="#F2B84B" opacity={0.32} />
      <Px x={98} y={51} w={20} h={1} fill="#FFE38A" opacity={0.5} />

      {/* Open Cream Study Book on Desk Center-Left */}
      <Px x={54} y={49} w={24} h={4} fill="#2A1810" />
      <Px x={55} y={48} w={11} h={4} fill="#F7EEDB" />
      <Px x={66} y={48} w={11} h={4} fill="#EFE1C6" />
      <Px x={65} y={48} w={2} h={5} fill="#8C5A37" />
      <Px x={57} y={49} w={6} h={1} fill="#8C7158" />
      <Px x={69} y={49} w={6} h={1} fill="#8C7158" />
      <Px x={57} y={51} w={5} h={1} fill="#B39878" />
      <Px x={69} y={51} w={5} h={1} fill="#B39878" />

      {/* Small Coffee Mug on Desk */}
      <Px x={83} y={46} w={6} h={6} fill="#F7EEDB" />
      <Px x={89} y={47} w={2} h={3} fill="#EBD9BE" />
      <Px x={83} y={46} w={6} h={1} fill="#6E4427" />
      <Px x={83} y={51} w={6} h={1} fill="#C9B290" />
      {/* Tiny steam wisps */}
      <Px x={85} y={43} w={1} h={2} fill="#FFF8E8" opacity={0.45} />
      <Px x={87} y={41} w={1} h={2} fill="#FFF8E8" opacity={0.35} />

      {/* Pencil Cup on Far Left of Desk */}
      <Px x={44} y={46} w={5} h={6} fill="#6D4B32" />
      <Px x={44} y={46} w={5} h={1} fill="#9C6E48" />
      <Px x={45} y={42} w={1} h={4} fill="#F2B84B" />
      <Px x={47} y={43} w={1} h={3} fill="#D95B38" />
      <Px x={46} y={41} w={1} h={5} fill="#5FA052" />

      {/* Stacked Books on Far Right of Desk */}
      <Px x={125} y={48} w={18} h={4} fill="#8F3E2A" />
      <Px x={126} y={49} w={16} h={2} fill="#F2E4CE" />
      <Px x={128} y={45} w={14} h={3} fill="#3D6E48" />
      <Px x={129} y={46} w={12} h={1} fill="#F2E4CE" />

      {/* Bottom Fade to Deep Walnut #2B1B14 */}
      {showFade ? <rect x={0} y={0} width={160} height={72} fill={`url(#${fadeId})`} /> : null}
    </svg>
  );
};

/* ============================================================================
   2. PIXEL CAT MASCOT (Calico Cat Wearing Cozy Headphones)
   ============================================================================ */

export interface PixelCatMascotProps extends BasePixelProps {
  variant?: PixelCatVariant;
  size?: number;
}

/**
 * Calico cat mascot wearing cozy retro headphones:
 * - `'search'`: holding a magnifying glass (Kho từ)
 * - `'cheer'`: waving paw with music notes & sparkles (Ôn tập)
 * - `'study'`: sitting happily with an open study book
 */
export const PixelCatMascot: React.FC<PixelCatMascotProps> = ({
  variant = 'study',
  size = 80,
  className = '',
  title = 'Mèo tam thể đeo tai nghe',
}) => {
  return (
    <svg
      viewBox="0 0 40 36"
      width={size}
      height={Math.round((size * 36) / 40)}
      shapeRendering="crispEdges"
      className={className}
      role={title ? 'img' : undefined}
      aria-label={title || undefined}
      aria-hidden={title ? undefined : true}
      style={{ imageRendering: 'pixelated' }}
    >
      {/* --- Headphones Headband (behind ears) --- */}
      <Px x={12} y={6} w={16} h={2} fill="#2A1810" />
      <Px x={13} y={7} w={14} h={2} fill="#7A4E33" />
      <Px x={14} y={7} w={12} h={1} fill="#C98A3B" />
      <Px x={10} y={8} w={3} h={4} fill="#2A1810" />
      <Px x={11} y={9} w={2} h={3} fill="#7A4E33" />
      <Px x={27} y={8} w={3} h={4} fill="#2A1810" />
      <Px x={27} y={9} w={2} h={3} fill="#7A4E33" />

      {/* --- Ears (Calico: left ginger, right dark espresso) --- */}
      {/* Left Ear */}
      <Px x={11} y={6} w={2} h={6} fill="#2A1810" />
      <Px x={13} y={7} w={2} h={2} fill="#2A1810" />
      <Px x={15} y={8} w={2} h={2} fill="#2A1810" />
      <Px x={12} y={8} w={3} h={4} fill="#D98A3C" />
      <Px x={13} y={9} w={2} h={3} fill="#E69296" />
      {/* Right Ear */}
      <Px x={27} y={6} w={2} h={6} fill="#2A1810" />
      <Px x={25} y={7} w={2} h={2} fill="#2A1810" />
      <Px x={23} y={8} w={2} h={2} fill="#2A1810" />
      <Px x={25} y={8} w={3} h={4} fill="#4E3122" />
      <Px x={25} y={9} w={2} h={3} fill="#E69296" />

      {/* --- Head Outline --- */}
      <Px x={11} y={11} w={18} h={12} fill="#2A1810" />
      <Px x={10} y={13} w={20} h={8} fill="#2A1810" />
      <Px x={12} y={10} w={16} h={1} fill="#2A1810" />

      {/* --- Head Cream Base Fill --- */}
      <Px x={12} y={11} w={16} h={11} fill="#FFF8EC" />
      <Px x={11} y={13} w={18} h={8} fill="#FFF8EC" />
      {/* Soft cream cheek shade */}
      <Px x={12} y={21} w={16} h={1} fill="#EBD7BC" />

      {/* --- Calico Fur Patches --- */}
      {/* Ginger forehead/left patch */}
      <Px x={12} y={11} w={6} h={4} fill="#D98A3C" />
      <Px x={12} y={11} w={4} h={2} fill="#ECAA5C" />
      <Px x={13} y={15} w={3} h={1} fill="#D98A3C" />
      {/* Dark espresso right forehead patch */}
      <Px x={22} y={11} w={6} h={4} fill="#4E3122" />
      <Px x={24} y={11} w={4} h={2} fill="#6B442E" />
      <Px x={24} y={15} w={3} h={1} fill="#4E3122" />
      {/* Tiny tabby forehead stripe */}
      <Px x={19} y={11} w={2} h={2} fill="#D98A3C" />

      {/* --- Cozy Headphones Earcups --- */}
      {/* Left cup */}
      <Px x={8} y={12} w={4} h={8} fill="#2A1810" />
      <Px x={7} y={13} w={1} h={6} fill="#2A1810" />
      <Px x={8} y={13} w={3} h={6} fill="#7A4E33" />
      <Px x={8} y={14} w={1} h={4} fill="#FFE38A" />
      <Px x={9} y={13} w={2} h={1} fill="#C98A3B" />
      <Px x={11} y={13} w={1} h={6} fill="#3D261C" />
      {/* Right cup */}
      <Px x={28} y={12} w={4} h={8} fill="#2A1810" />
      <Px x={32} y={13} w={1} h={6} fill="#2A1810" />
      <Px x={29} y={13} w={3} h={6} fill="#7A4E33" />
      <Px x={31} y={14} w={1} h={4} fill="#FFE38A" />
      <Px x={29} y={13} w={2} h={1} fill="#C98A3B" />
      <Px x={28} y={13} w={1} h={6} fill="#3D261C" />

      {/* --- Facial Expression per Variant --- */}
      {/* Rosy Cheeks */}
      <Px x={13} y={18} w={2} h={1} fill="#F09A95" />
      <Px x={25} y={18} w={2} h={1} fill="#F09A95" />
      {/* Cute Pink Nose */}
      <Px x={19} y={18} w={2} h={1} fill="#DF7D85" />

      {variant === 'cheer' ? (
        <>
          {/* Happy ^ ^ smiling eyes */}
          <Px x={15} y={15} w={1} h={1} fill="#2A1810" />
          <Px x={16} y={16} w={1} h={1} fill="#2A1810" />
          <Px x={14} y={16} w={1} h={1} fill="#2A1810" />
          <Px x={24} y={15} w={1} h={1} fill="#2A1810" />
          <Px x={23} y={16} w={1} h={1} fill="#2A1810" />
          <Px x={25} y={16} w={1} h={1} fill="#2A1810" />
          {/* Happy open mouth */}
          <Px x={18} y={19} w={4} h={1} fill="#2A1810" />
          <Px x={19} y={20} w={2} h={1} fill="#D95B5B" />
        </>
      ) : (
        <>
          {/* Curious/Sweet Round Pixel Eyes */}
          <Px x={15} y={15} w={2} h={3} fill="#2A1810" />
          <Px x={15} y={15} w={1} h={1} fill="#FFFFFF" />
          <Px x={23} y={15} w={2} h={3} fill="#2A1810" />
          <Px x={23} y={15} w={1} h={1} fill="#FFFFFF" />
          {/* Gentle w cat mouth */}
          <Px x={18} y={19} w={1} h={1} fill="#2A1810" />
          <Px x={19} y={19} w={2} h={1} fill="#7A4E33" />
          <Px x={21} y={19} w={1} h={1} fill="#2A1810" />
        </>
      )}

      {/* --- Body / Torso --- */}
      <Px x={13} y={23} w={14} h={9} fill="#2A1810" />
      <Px x={12} y={25} w={16} h={6} fill="#2A1810" />
      <Px x={14} y={23} w={12} h={8} fill="#FFF8EC" />
      <Px x={13} y={25} w={14} h={5} fill="#FFF8EC" />
      {/* Calico ginger spot on side */}
      <Px x={22} y={24} w={4} h={4} fill="#D98A3C" />
      <Px x={14} y={25} w={3} h={3} fill="#4E3122" />
      {/* Little feet */}
      <Px x={14} y={30} w={4} h={2} fill="#FFF8EC" />
      <Px x={14} y={32} w={4} h={1} fill="#2A1810" />
      <Px x={22} y={30} w={4} h={2} fill="#FFF8EC" />
      <Px x={22} y={32} w={4} h={1} fill="#2A1810" />
      {/* Curled tail on right */}
      <Px x={28} y={27} w={3} h={2} fill="#2A1810" />
      <Px x={30} y={24} w={2} h={4} fill="#2A1810" />
      <Px x={28} y={28} w={2} h={1} fill="#D98A3C" />
      <Px x={30} y={25} w={1} h={3} fill="#D98A3C" />

      {/* --- Variant-Specific Props & Paws --- */}
      {variant === 'search' ? (
        <>
          {/* Left paw supporting */}
          <Px x={15} y={28} w={3} h={2} fill="#EBD7BC" />
          {/* Raised right paw holding magnifying glass */}
          <Px x={9} y={22} w={4} h={4} fill="#2A1810" />
          <Px x={10} y={23} w={2} h={2} fill="#FFF8EC" />
          {/* Magnifying glass wooden handle */}
          <Px x={7} y={25} w={2} h={2} fill="#2A1810" />
          <Px x={6} y={26} w={2} h={2} fill="#8C5A32" />
          <Px x={5} y={27} w={2} h={2} fill="#5C361B" />
          {/* Brass magnifying rim */}
          <Px x={5} y={14} w={7} h={7} fill="#2A1810" />
          <Px x={4} y={15} w={9} h={5} fill="#2A1810" />
          <Px x={5} y={15} w={7} h={5} fill="#C98A3B" />
          <Px x={6} y={14} w={5} h={1} fill="#FFE38A" />
          {/* Glass lens */}
          <Px x={6} y={15} w={5} h={5} fill="#9EE0E8" />
          <Px x={7} y={16} w={3} h={3} fill="#D9F6FA" />
          <Px x={7} y={16} w={2} h={1} fill="#FFFFFF" />
          {/* Tiny floating sparkle */}
          <Px x={3} y={11} w={1} h={3} fill="#FFE38A" />
          <Px x={2} y={12} w={3} h={1} fill="#FFE38A" />
        </>
      ) : null}

      {variant === 'cheer' ? (
        <>
          {/* Raised waving paw on left */}
          <Px x={7} y={18} w={4} h={5} fill="#2A1810" />
          <Px x={8} y={19} w={2} h={3} fill="#FFF8EC" />
          <Px x={8} y={20} w={2} h={1} fill="#E69296" />
          {/* Cheerful right paw */}
          <Px x={29} y={20} w={3} h={4} fill="#2A1810" />
          <Px x={30} y={21} w={1} h={2} fill="#FFF8EC" />
          {/* Pixel music note (top right) */}
          <Px x={34} y={6} w={1} h={5} fill="#F2B84B" />
          <Px x={35} y={6} w={3} h={1} fill="#F2B84B" />
          <Px x={37} y={7} w={1} h={3} fill="#F2B84B" />
          <Px x={32} y={10} w={2} h={2} fill="#FFE38A" />
          <Px x={35} y={9} w={2} h={2} fill="#FFE38A" />
          {/* Pixel orange eighth note (top left) */}
          <Px x={4} y={6} w={1} h={4} fill="#E86F4E" />
          <Px x={5} y={6} w={2} h={1} fill="#E86F4E" />
          <Px x={2} y={9} w={2} h={2} fill="#F2B84B" />
          {/* Golden twinkling sparkles */}
          <Px x={35} y={16} w={1} h={3} fill="#FFF2B2" />
          <Px x={34} y={17} w={3} h={1} fill="#FFF2B2" />
          <Px x={5} y={14} w={1} h={1} fill="#FFE38A" />
        </>
      ) : null}

      {variant === 'study' ? (
        <>
          {/* Cozy open study book resting in paws */}
          <Px x={11} y={26} w={18} h={6} fill="#2A1810" />
          <Px x={12} y={27} w={7} h={4} fill="#FCF6E8" />
          <Px x={21} y={27} w={7} h={4} fill="#F2E4CE" />
          <Px x={19} y={26} w={2} h={6} fill="#8C5A32" />
          {/* Tiny ink lines & gold bookmark */}
          <Px x={13} y={28} w={4} h={1} fill="#A38B70" />
          <Px x={23} y={28} w={4} h={1} fill="#A38B70" />
          <Px x={20} y={29} w={1} h={4} fill="#D95B38" />
          {/* Paws gripping sides of book */}
          <Px x={11} y={26} w={3} h={2} fill="#FFF8EC" />
          <Px x={26} y={26} w={3} h={2} fill="#FFF8EC" />
          {/* Subtle floating gold sparkle */}
          <Px x={33} y={10} w={1} h={3} fill="#FFE38A" />
          <Px x={32} y={11} w={3} h={1} fill="#FFE38A" />
        </>
      ) : null}
    </svg>
  );
};

/* ============================================================================
   3. PIXEL DOCK ICON SET (7 crisp 24x24 16-bit navigation icons)
   ============================================================================ */

export interface PixelDockIconProps extends BasePixelProps {
  tab: PixelDockTab;
  size?: number;
}

export const PixelDockIcon: React.FC<PixelDockIconProps> = ({
  tab,
  size = 24,
  className = '',
  title,
}) => {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      shapeRendering="crispEdges"
      className={className}
      role={title ? 'img' : undefined}
      aria-label={title || undefined}
      aria-hidden={title ? undefined : true}
      style={{ imageRendering: 'pixelated' }}
    >
      {tab === 'learn' ? (
        <g>
          {/* Hardcover Open Vintage Book */}
          <Px x={2} y={6} w={20} h={14} fill="#2A1810" />
          <Px x={3} y={7} w={18} h={12} fill="#7A4223" />
          <Px x={3} y={17} w={18} h={2} fill="#5C2E12" />
          {/* Left Page Stack */}
          <Px x={3} y={5} w={8} h={12} fill="#2A1810" />
          <Px x={4} y={6} w={7} h={10} fill="#FCF6E8" />
          <Px x={4} y={15} w={7} h={1} fill="#DFC9A6" />
          {/* Right Page Stack */}
          <Px x={13} y={5} w={8} h={12} fill="#2A1810" />
          <Px x={13} y={6} w={7} h={10} fill="#F7EEDB" />
          <Px x={13} y={15} w={7} h={1} fill="#D4BE98" />
          {/* Top raised cream arch */}
          <Px x={4} y={4} w={6} h={2} fill="#2A1810" />
          <Px x={5} y={5} w={5} h={2} fill="#FCF6E8" />
          <Px x={14} y={4} w={6} h={2} fill="#2A1810" />
          <Px x={14} y={5} w={5} h={2} fill="#F7EEDB" />
          {/* Center Book Spine Gutter */}
          <Px x={11} y={6} w={2} h={12} fill="#5C2E12" />
          <Px x={11} y={17} w={2} h={2} fill="#3E1E0B" />
          {/* Crisp Text Ink Lines */}
          <Px x={5} y={8} w={5} h={1} fill="#8C6B4A" />
          <Px x={5} y={10} w={5} h={1} fill="#B89B74" />
          <Px x={5} y={12} w={4} h={1} fill="#B89B74" />
          <Px x={14} y={8} w={5} h={1} fill="#8C6B4A" />
          <Px x={14} y={10} w={5} h={1} fill="#B89B74" />
          <Px x={14} y={12} w={4} h={1} fill="#B89B74" />
          {/* Golden Ribbon Bookmark */}
          <Px x={11} y={14} w={2} h={7} fill="#D95B38" />
          <Px x={11} y={14} w={1} h={6} fill="#F2B84B" />
        </g>
      ) : null}

      {tab === 'arena' ? (
        <g>
          {/* Crossed Twin Pixel Swords */}
          {/* Sword A outline (bottom-left to top-right) */}
          <Px x={17} y={2} w={4} h={4} fill="#2A1810" />
          <Px x={15} y={4} w={4} h={4} fill="#2A1810" />
          <Px x={13} y={6} w={4} h={4} fill="#2A1810" />
          <Px x={11} y={8} w={4} h={4} fill="#2A1810" />
          <Px x={9} y={10} w={4} h={4} fill="#2A1810" />
          {/* Sword B outline (top-left to bottom-right) */}
          <Px x={3} y={2} w={4} h={4} fill="#2A1810" />
          <Px x={5} y={4} w={4} h={4} fill="#2A1810" />
          <Px x={7} y={6} w={4} h={4} fill="#2A1810" />
          <Px x={9} y={8} w={4} h={4} fill="#2A1810" />
          <Px x={11} y={10} w={4} h={4} fill="#2A1810" />
          {/* Steel Blade Fill A */}
          <Px x={18} y={3} w={2} h={2} fill="#FFF7E6" />
          <Px x={16} y={5} w={2} h={2} fill="#E6EEF2" />
          <Px x={14} y={7} w={2} h={2} fill="#C9D8DF" />
          <Px x={12} y={9} w={2} h={2} fill="#B8C9D4" />
          <Px x={10} y={11} w={2} h={2} fill="#98ABB8" />
          {/* Steel Blade Fill B */}
          <Px x={4} y={3} w={2} h={2} fill="#FFF7E6" />
          <Px x={6} y={5} w={2} h={2} fill="#E6EEF2" />
          <Px x={8} y={7} w={2} h={2} fill="#C9D8DF" />
          <Px x={10} y={9} w={2} h={2} fill="#D9E5EC" />
          <Px x={12} y={11} w={2} h={2} fill="#B8C9D4" />
          {/* Brass Crossguards */}
          <Px x={4} y={13} w={6} h={6} fill="#2A1810" />
          <Px x={5} y={14} w={4} h={2} fill="#F2B84B" />
          <Px x={7} y={15} w={2} h={3} fill="#C77B23" />
          <Px x={14} y={13} w={6} h={6} fill="#2A1810" />
          <Px x={15} y={14} w={4} h={2} fill="#F2B84B" />
          <Px x={15} y={15} w={2} h={3} fill="#C77B23" />
          {/* Leather Hilts & Gold Pommels */}
          <Px x={2} y={17} w={5} h={5} fill="#2A1810" />
          <Px x={4} y={17} w={2} h={2} fill="#8C532E" />
          <Px x={3} y={19} w={2} h={2} fill="#FFE38A" />
          <Px x={17} y={17} w={5} h={5} fill="#2A1810" />
          <Px x={18} y={17} w={2} h={2} fill="#8C532E" />
          <Px x={19} y={19} w={2} h={2} fill="#FFE38A" />
        </g>
      ) : null}

      {tab === 'practice' ? (
        <g>
          {/* Classic Cozy Pixel Game Controller */}
          <Px x={10} y={3} w={4} h={3} fill="#2A1810" />
          <Px x={11} y={4} w={2} h={2} fill="#7A4E33" />
          <Px x={4} y={6} w={16} h={2} fill="#2A1810" />
          <Px x={2} y={8} w={20} h={9} fill="#2A1810" />
          <Px x={3} y={17} w={6} h={3} fill="#2A1810" />
          <Px x={15} y={17} w={6} h={3} fill="#2A1810" />
          {/* Warm cream plastic shell */}
          <Px x={4} y={7} w={16} h={9} fill="#E6DAC3" />
          <Px x={3} y={9} w={18} h={7} fill="#E6DAC3" />
          <Px x={4} y={16} w={4} h={3} fill="#C9B697" />
          <Px x={16} y={16} w={4} h={3} fill="#C9B697" />
          {/* Top highlight rim */}
          <Px x={5} y={7} w={14} h={2} fill="#FCF6E8" />
          {/* Left D-Pad */}
          <Px x={6} y={9} w={2} h={6} fill="#3D261C" />
          <Px x={4} y={11} w={6} h={2} fill="#3D261C" />
          <Px x={6} y={11} w={2} h={2} fill="#5C4031" />
          {/* Right Action Buttons */}
          <Px x={16} y={9} w={2} h={2} fill="#4D7AC9" />
          <Px x={18} y={11} w={2} h={2} fill="#D95B38" />
          <Px x={14} y={11} w={2} h={2} fill="#39A84C" />
          <Px x={16} y={13} w={2} h={2} fill="#F2B84B" />
          {/* Tiny center select/start pills */}
          <Px x={10} y={13} w={2} h={1} fill="#8C6B4A" />
          <Px x={13} y={13} w={1} h={1} fill="#8C6B4A" />
        </g>
      ) : null}

      {tab === 'lexicon' ? (
        <g>
          {/* Wooden Study Index Card Box */}
          {/* Index cards peeking out of open top */}
          <Px x={4} y={3} w={16} h={8} fill="#2A1810" />
          <Px x={5} y={4} w={14} h={6} fill="#F7EEDB" />
          <Px x={5} y={4} w={5} h={2} fill="#FFE38A" />
          <Px x={6} y={6} w={12} h={4} fill="#FCF6E8" />
          <Px x={7} y={7} w={6} h={1} fill="#B89B74" />
          {/* Wooden Drawer Box */}
          <Px x={2} y={9} w={20} h={12} fill="#2A1810" />
          <Px x={3} y={10} w={18} h={10} fill="#9C6A42" />
          <Px x={3} y={10} w={18} h={2} fill="#C99259" />
          <Px x={3} y={12} w={18} h={1} fill="#5C361B" />
          {/* Recessed drawer face */}
          <Px x={4} y={13} w={16} h={6} fill="#7A4E33" />
          <Px x={4} y={18} w={16} h={1} fill="#4D2D1B" />
          {/* Brass Pull Handle */}
          <Px x={9} y={14} w={6} h={4} fill="#2A1810" />
          <Px x={10} y={15} w={4} h={2} fill="#F2B84B" />
          <Px x={10} y={15} w={4} h={1} fill="#FFE38A" />
        </g>
      ) : null}

      {tab === 'analytics' ? (
        <g>
          {/* Colorful 16-bit Bar Chart on Wood Frame */}
          <Px x={2} y={3} w={20} h={18} fill="#2A1810" />
          <Px x={3} y={4} w={18} h={16} fill="#5A3928" />
          <Px x={4} y={5} w={16} h={13} fill="#FCF6E8" />
          {/* Faint chart gridlines */}
          <Px x={4} y={9} w={16} h={1} fill="#E6D5B8" />
          <Px x={4} y={13} w={16} h={1} fill="#E6D5B8" />
          {/* Bar 1 - Brick Red */}
          <Px x={5} y={11} w={3} h={7} fill="#2A1810" />
          <Px x={6} y={12} w={2} h={6} fill="#D95B38" />
          <Px x={6} y={12} w={2} h={1} fill="#F28A68" />
          {/* Bar 2 - Golden Amber */}
          <Px x={9} y={8} w={3} h={10} fill="#2A1810" />
          <Px x={10} y={9} w={2} h={9} fill="#F2B84B" />
          <Px x={10} y={9} w={2} h={1} fill="#FFE38A" />
          {/* Bar 3 - Emerald Green */}
          <Px x={13} y={6} w={3} h={12} fill="#2A1810" />
          <Px x={14} y={7} w={2} h={11} fill="#39C24E" />
          <Px x={14} y={7} w={2} h={1} fill="#7BF08C" />
          {/* Bar 4 - Vintage Steel Blue */}
          <Px x={17} y={10} w={2} h={8} fill="#4D7AC9" />
          <Px x={17} y={10} w={2} h={1} fill="#82ABF0" />
          {/* Bottom brass baseline */}
          <Px x={3} y={18} w={18} h={2} fill="#C98A3B" />
          <Px x={3} y={18} w={18} h={1} fill="#FFE38A" />
        </g>
      ) : null}

      {tab === 'settings' ? (
        <g>
          {/* Antique Brass Pixel Gear */}
          <Px x={9} y={2} w={6} h={3} fill="#2A1810" />
          <Px x={9} y={19} w={6} h={3} fill="#2A1810" />
          <Px x={2} y={9} w={3} h={6} fill="#2A1810" />
          <Px x={19} y={9} w={3} h={6} fill="#2A1810" />
          <Px x={4} y={4} w={5} h={5} fill="#2A1810" />
          <Px x={15} y={4} w={5} h={5} fill="#2A1810" />
          <Px x={4} y={15} w={5} h={5} fill="#2A1810" />
          <Px x={15} y={15} w={5} h={5} fill="#2A1810" />
          <Px x={6} y={6} w={12} h={12} fill="#2A1810" />
          {/* Outer brass teeth */}
          <Px x={10} y={3} w={4} h={18} fill="#B89B74" />
          <Px x={3} y={10} w={18} h={4} fill="#B89B74" />
          <Px x={5} y={5} w={4} h={4} fill="#C9B290" />
          <Px x={15} y={5} w={4} h={4} fill="#9C8466" />
          <Px x={5} y={15} w={4} h={4} fill="#9C8466" />
          <Px x={15} y={15} w={4} h={4} fill="#7A654D" />
          {/* Gear body */}
          <Px x={7} y={7} w={10} h={10} fill="#D9C49E" />
          <Px x={8} y={6} w={8} h={1} fill="#FCF6E8" />
          <Px x={6} y={8} w={1} h={8} fill="#FCF6E8" />
          <Px x={10} y={3} w={4} h={2} fill="#FCF6E8" />
          <Px x={8} y={17} w={8} h={1} fill="#7A654D" />
          {/* Inner brass recess */}
          <Px x={8} y={8} w={8} h={8} fill="#2A1810" />
          <Px x={9} y={9} w={6} h={6} fill="#F2B84B" />
          <Px x={9} y={9} w={6} h={1} fill="#FFE38A" />
          <Px x={10} y={10} w={4} h={4} fill="#2A1810" />
          <Px x={11} y={11} w={2} h={2} fill="#3D261C" />
        </g>
      ) : null}
    </svg>
  );
};

/* ============================================================================
   4. COMPACT SUPPORTING PIXEL ICONS
   ============================================================================ */

export interface PixelMiniIconProps extends BasePixelProps {
  size?: number;
}

/** Cozy brass & wood pixel headphones icon for audio controls & top bar. */
export const PixelHeadphonesIcon: React.FC<PixelMiniIconProps> = ({
  size = 18,
  className = '',
  title = 'Tai nghe',
}) => (
  <svg
    viewBox="0 0 16 16"
    width={size}
    height={size}
    shapeRendering="crispEdges"
    className={className}
    role={title ? 'img' : undefined}
    aria-label={title || undefined}
    aria-hidden={title ? undefined : true}
    style={{ imageRendering: 'pixelated' }}
  >
    {/* Headband */}
    <Px x={4} y={2} w={8} h={2} fill="#2A1810" />
    <Px x={2} y={4} w={3} h={4} fill="#2A1810" />
    <Px x={11} y={4} w={3} h={4} fill="#2A1810" />
    <Px x={5} y={3} w={6} h={1} fill="#F2B84B" />
    <Px x={3} y={4} w={2} h={4} fill="#C98A3B" />
    <Px x={11} y={4} w={2} h={4} fill="#C98A3B" />
    {/* Left Earcup */}
    <Px x={1} y={7} w={5} h={7} fill="#2A1810" />
    <Px x={2} y={8} w={3} h={5} fill="#C77B23" />
    <Px x={2} y={8} w={2} h={2} fill="#FFE38A" />
    <Px x={4} y={8} w={1} h={5} fill="#5C361B" />
    {/* Right Earcup */}
    <Px x={10} y={7} w={5} h={7} fill="#2A1810" />
    <Px x={11} y={8} w={3} h={5} fill="#C77B23" />
    <Px x={12} y={8} w={2} h={2} fill="#FFE38A" />
    <Px x={11} y={8} w={1} h={5} fill="#5C361B" />
  </svg>
);

/** Golden pixel star badge pinned to the bottom edge of the active dock tab. */
export const PixelStarBadge: React.FC<PixelMiniIconProps> = ({
  size = 16,
  className = '',
  title = 'Đang chọn',
}) => (
  <svg
    viewBox="0 0 16 16"
    width={size}
    height={size}
    shapeRendering="crispEdges"
    className={className}
    role={title ? 'img' : undefined}
    aria-label={title || undefined}
    aria-hidden={title ? undefined : true}
    style={{ imageRendering: 'pixelated' }}
  >
    {/* Crisp Espresso Outline */}
    <Px x={7} y={1} w={2} h={3} fill="#2A1810" />
    <Px x={6} y={3} w={4} h={3} fill="#2A1810" />
    <Px x={1} y={5} w={14} h={3} fill="#2A1810" />
    <Px x={3} y={8} w={10} h={3} fill="#2A1810" />
    <Px x={3} y={11} w={4} h={3} fill="#2A1810" />
    <Px x={9} y={11} w={4} h={3} fill="#2A1810" />
    <Px x={2} y={13} w={3} h={2} fill="#2A1810" />
    <Px x={11} y={13} w={3} h={2} fill="#2A1810" />
    {/* Golden Star Body */}
    <Px x={7} y={2} w={2} h={10} fill="#F2B84B" />
    <Px x={6} y={4} w={4} h={7} fill="#F2B84B" />
    <Px x={2} y={6} w={12} h={1} fill="#FFE38A" />
    <Px x={3} y={7} w={10} h={1} fill="#F2B84B" />
    <Px x={4} y={8} w={8} h={2} fill="#F2B84B" />
    <Px x={4} y={10} w={3} h={3} fill="#D98B2B" />
    <Px x={9} y={10} w={3} h={3} fill="#D98B2B" />
    <Px x={3} y={12} w={2} h={2} fill="#C77B23" />
    <Px x={11} y={12} w={2} h={2} fill="#C77B23" />
    {/* Bright top-left glint */}
    <Px x={7} y={3} w={1} h={3} fill="#FFF7C8" />
    <Px x={4} y={6} w={4} h={1} fill="#FFF7C8" />
  </svg>
);

/** Chunky antique brass padlock perched on the top-left of the review card. */
export const PixelLockIcon: React.FC<PixelMiniIconProps> = ({
  size = 24,
  className = '',
  title = 'Khóa thẻ',
}) => (
  <svg
    viewBox="0 0 16 18"
    width={size}
    height={Math.round((size * 18) / 16)}
    shapeRendering="crispEdges"
    className={className}
    role={title ? 'img' : undefined}
    aria-label={title || undefined}
    aria-hidden={title ? undefined : true}
    style={{ imageRendering: 'pixelated' }}
  >
    {/* Steel Shackle */}
    <Px x={4} y={1} w={8} h={2} fill="#2A1810" />
    <Px x={3} y={2} w={3} h={6} fill="#2A1810" />
    <Px x={10} y={2} w={3} h={6} fill="#2A1810" />
    <Px x={5} y={2} w={6} h={1} fill="#C9D6DE" />
    <Px x={4} y={3} w={2} h={5} fill="#9FB0BA" />
    <Px x={10} y={3} w={2} h={5} fill="#7B8C96" />
    <Px x={4} y={3} w={1} h={3} fill="#EDF5FA" />
    {/* Brass Padlock Body */}
    <Px x={1} y={7} w={14} h={10} fill="#2A1810" />
    <Px x={2} y={8} w={12} h={8} fill="#C77B23" />
    <Px x={2} y={8} w={12} h={2} fill="#FFE38A" />
    <Px x={2} y={10} w={10} h={4} fill="#F2B84B" />
    <Px x={2} y={15} w={12} h={1} fill="#8C4E14" />
    <Px x={12} y={10} w={2} h={5} fill="#A35D18" />
    {/* Keyhole Slot */}
    <Px x={7} y={10} w={2} h={2} fill="#2A1810" />
    <Px x={7} y={12} w={2} h={2} fill="#3D261C" />
  </svg>
);

/** Vintage brass & cream paper clip for pinning study cards. */
export const PixelClipIcon: React.FC<PixelMiniIconProps> = ({
  size = 20,
  className = '',
  title = 'Kẹp giấy',
}) => (
  <svg
    viewBox="0 0 16 18"
    width={size}
    height={Math.round((size * 18) / 16)}
    shapeRendering="crispEdges"
    className={className}
    role={title ? 'img' : undefined}
    aria-label={title || undefined}
    aria-hidden={title ? undefined : true}
    style={{ imageRendering: 'pixelated' }}
  >
    {/* Top loop */}
    <Px x={5} y={1} w={6} h={2} fill="#2A1810" />
    <Px x={6} y={2} w={4} h={1} fill="#FFE38A" />
    {/* Outer rails */}
    <Px x={3} y={2} w={3} h={13} fill="#2A1810" />
    <Px x={10} y={2} w={3} h={13} fill="#2A1810" />
    <Px x={4} y={3} w={1} h={11} fill="#F2B84B" />
    <Px x={11} y={3} w={1} h={11} fill="#C77B23" />
    {/* Bottom bend */}
    <Px x={4} y={14} w={8} h={3} fill="#2A1810" />
    <Px x={5} y={15} w={6} h={1} fill="#C77B23" />
    {/* Inner bent wire */}
    <Px x={6} y={5} w={2} h={9} fill="#2A1810" />
    <Px x={8} y={5} w={2} h={7} fill="#2A1810" />
    <Px x={7} y={5} w={1} h={7} fill="#FFE38A" />
    <Px x={7} y={12} w={2} h={1} fill="#F2B84B" />
    {/* Top-left sheen */}
    <Px x={4} y={3} w={1} h={4} fill="#FFF7C8" />
  </svg>
);
