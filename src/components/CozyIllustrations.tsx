import React from 'react';

/**
 * Reusable Cozy Lo-fi Study inline SVG ornaments for the universal flashcard frame.
 * Pure decorative art (not tied to any word's meaning), zero external assets.
 */

export const CozyCornerBracket: React.FC<{
  position: 'tl' | 'tr' | 'bl' | 'br';
  className?: string;
}> = ({ position, className = '' }) => {
  const transformMap: Record<'tl' | 'tr' | 'bl' | 'br', string> = {
    tl: '',
    tr: 'scaleX(-1)',
    bl: 'scaleY(-1)',
    br: 'scale(-1, -1)',
  };

  const posClassMap: Record<'tl' | 'tr' | 'bl' | 'br', string> = {
    tl: 'left-[-3px] top-[-3px]',
    tr: 'right-[-3px] top-[-3px]',
    bl: 'left-[-3px] bottom-[-3px]',
    br: 'right-[-3px] bottom-[-3px]',
  };

  return (
    <svg
      viewBox="0 0 36 36"
      fill="none"
      aria-hidden="true"
      style={{ transform: transformMap[position] }}
      className={`pointer-events-none absolute h-8 w-8 sm:h-9 sm:w-9 drop-shadow-[0_1px_1.5px_rgba(44,26,14,0.38)] ${posClassMap[position]} ${className}`}
    >
      {/* Outer leather/bronze corner guard curving around the 18px radius */}
      <path
        d="M3 20V16C3 8.82 8.82 3 16 3H28L25.2 9.4C24.6 10.7 23.4 11.4 22 11.4H16.2C13.3 11.4 11.4 13.3 11.4 16.2V22C11.4 23.4 10.7 24.6 9.4 25.2L3 28V20Z"
        fill="url(#cozy-corner-grad)"
        stroke="#4D2E16"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      {/* Warm bronze highlight bevel */}
      <path
        d="M5.5 22.8V16C5.5 10.2 10.2 5.5 16 5.5H23.2"
        stroke="#E8BE82"
        strokeWidth="1.15"
        strokeLinecap="round"
        opacity="0.65"
      />
      {/* Tiny corner rivet pin */}
      <circle cx="9.6" cy="9.6" r="2.1" fill="#E3B36E" stroke="#533118" strokeWidth="1.1" />
      <circle cx="9" cy="9" r="0.65" fill="#FFF3D6" opacity="0.85" />
      <defs>
        <linearGradient id="cozy-corner-grad" x1="3" y1="3" x2="26" y2="26" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#BA7F46" />
          <stop offset="52%" stopColor="#935E31" />
          <stop offset="100%" stopColor="#6D411E" />
        </linearGradient>
      </defs>
    </svg>
  );
};

export const CozyBookmarkRibbon: React.FC<{
  className?: string;
}> = ({ className = '' }) => (
  <svg
    viewBox="0 0 38 56"
    fill="none"
    aria-hidden="true"
    className={`pointer-events-none select-none ${className}`}
  >
    {/* Slight back fold giving draped-over-edge depth */}
    <path
      d="M7 10C7 5.5 9.5 3 13 3H25C28.5 3 31 5.5 31 10V13H7V10Z"
      fill="#8C4814"
      stroke="#4A250C"
      strokeWidth="1.4"
    />
    {/* Draped front ribbon body */}
    <path
      d="M8.5 6.5C8.5 4.8 10 3.5 11.8 3.5H26.2C28 3.5 29.5 4.8 29.5 6.5V48.5L19 41.2L8.5 48.5V6.5Z"
      fill="url(#cozy-ribbon-grad)"
      stroke="#5E3010"
      strokeWidth="1.5"
      strokeLinejoin="round"
    />
    {/* Center glossy sheen */}
    <rect x="13" y="6" width="4.5" height="33" rx="2" fill="#FFE0A3" opacity="0.28" />
    {/* Delicate stitched edges */}
    <path
      d="M11.8 8.5V42.8M26.2 8.5V42.8"
      stroke="#7C3F13"
      strokeWidth="0.9"
      strokeDasharray="2.5 2.5"
      opacity="0.55"
    />
    {/* Fold crease line right along top card edge */}
    <path d="M9 12.5H29" stroke="#FFF0CB" strokeWidth="1" opacity="0.5" />
    <defs>
      <linearGradient id="cozy-ribbon-grad" x1="8.5" y1="4" x2="29.5" y2="48" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#F5B454" />
        <stop offset="48%" stopColor="#DF8B32" />
        <stop offset="100%" stopColor="#BC651E" />
      </linearGradient>
    </defs>
  </svg>
);

export const CozyCardCatMascot: React.FC<{
  className?: string;
  sparkleBurst?: boolean;
}> = ({ className = '', sparkleBurst = false }) => (
  <svg
    viewBox="0 0 112 78"
    fill="none"
    aria-hidden="true"
    className={`pointer-events-none select-none ${className}`}
  >
    {/* Twinkling Golden Stars */}
    <g className={sparkleBurst ? 'cozy-cat-star-burst' : 'cozy-sparkle'}>
      <path
        d="M15 16L17.2 21.8L23 24L17.2 26.2L15 32L12.8 26.2L7 24L12.8 21.8L15 16Z"
        fill="#F6C85F"
      />
      <circle cx="24" cy="14" r="1.8" fill="#FBE091" />
    </g>
    <g className={sparkleBurst ? 'cozy-cat-star-burst' : 'cozy-sparkle-delay'}>
      <path
        d="M96 13L97.9 18L102.9 19.9L97.9 21.8L96 26.8L94.1 21.8L89.1 19.9L94.1 18L96 13Z"
        fill="#F6C85F"
      />
      <circle cx="91" cy="31" r="1.5" fill="#FBE091" />
      <circle cx="24" cy="35" r="1.35" fill="#FBE091" />
    </g>

    {/* Over-ear Headphone Band */}
    <path
      d="M32 42C32 23 43.2 12.5 56 12.5C68.8 12.5 80 23 80 42"
      stroke="#5A371E"
      strokeWidth="6.4"
      strokeLinecap="round"
    />
    <path
      d="M32 42C32 23 43.2 12.5 56 12.5C68.8 12.5 80 23 80 42"
      stroke="#8D5A34"
      strokeWidth="3.3"
      strokeLinecap="round"
    />
    <path
      d="M39 20.5C44 15.8 50 13.8 56 13.8"
      stroke="#C69160"
      strokeWidth="1.2"
      strokeLinecap="round"
      opacity="0.7"
    />

    {/* Cat Ears */}
    <path
      d="M38.5 31L36.2 14.5L49 24.5Z"
      fill="#DFB07C"
      stroke="#5A371E"
      strokeWidth="2.1"
      strokeLinejoin="round"
    />
    <path d="M40.8 28L39.6 18.8L46.5 24.3Z" fill="#F3BFA9" />
    <path
      d="M73.5 31L75.8 14.5L63 24.5Z"
      fill="#DFB07C"
      stroke="#5A371E"
      strokeWidth="2.1"
      strokeLinejoin="round"
    />
    <path d="M71.2 28L72.4 18.8L65.5 24.3Z" fill="#F3BFA9" />

    {/* Soft lower body tucked just behind the top edge */}
    <path
      d="M35 58C35 49.5 44.5 46 56 46C67.5 46 77 49.5 77 58V63H35V58Z"
      fill="#F5E4C6"
      stroke="#5A371E"
      strokeWidth="2"
    />

    {/* Cat Head */}
    <ellipse
      cx="56"
      cy="39.5"
      rx="21.5"
      ry="17.2"
      fill="#FAF0DC"
      stroke="#5A371E"
      strokeWidth="2.2"
    />
    {/* Caramel tabby stripes */}
    <path
      d="M50 23.2c1 3 1 5.2 0 7M56 22.5v7.5M62 23.2c-1 3-1 5.2 0 7"
      stroke="#CA8C52"
      strokeWidth="2.5"
      strokeLinecap="round"
    />
    {/* Side cheek patches */}
    <path d="M35.5 35c3.2-1.8 6.4-.7 7.6 2.2" fill="#E3B37E" opacity="0.52" />
    <path d="M76.5 35c-3.2-1.8-6.4-.7-7.6 2.2" fill="#E3B37E" opacity="0.52" />

    {/* Headphone Cups */}
    <rect
      x="27"
      y="32"
      width="9"
      height="16.5"
      rx="4.2"
      fill="#8A5631"
      stroke="#5A371E"
      strokeWidth="2"
    />
    <rect x="29.5" y="35.2" width="2.5" height="9.8" rx="1.2" fill="#C48F5F" opacity="0.55" />
    <rect
      x="76"
      y="32"
      width="9"
      height="16.5"
      rx="4.2"
      fill="#8A5631"
      stroke="#5A371E"
      strokeWidth="2"
    />
    <rect x="80" y="35.2" width="2.5" height="9.8" rx="1.2" fill="#C48F5F" opacity="0.55" />

    {/* Rosy Cheeks */}
    <ellipse cx="42" cy="46.2" rx="4.1" ry="2.3" fill="#ED9B85" opacity="0.62" />
    <ellipse cx="70" cy="46.2" rx="4.1" ry="2.3" fill="#ED9B85" opacity="0.62" />

    {/* Vintage Round Glasses */}
    <circle
      cx="47.2"
      cy="40.5"
      r="7.1"
      fill="#FFF9EA"
      fillOpacity="0.45"
      stroke="#784924"
      strokeWidth="1.9"
    />
    <circle
      cx="64.8"
      cy="40.5"
      r="7.1"
      fill="#FFF9EA"
      fillOpacity="0.45"
      stroke="#784924"
      strokeWidth="1.9"
    />
    <path d="M54.3 40.3H57.7" stroke="#784924" strokeWidth="1.9" strokeLinecap="round" />
    {/* Soft lens glare */}
    <path d="M43 36.8c1-1.3 2.3-1.9 3.6-1.9" stroke="#FFFFFF" strokeWidth="1.2" strokeLinecap="round" opacity="0.8" />
    <path d="M60.6 36.8c1-1.3 2.3-1.9 3.6-1.9" stroke="#FFFFFF" strokeWidth="1.2" strokeLinecap="round" opacity="0.8" />

    {/* Sparkling Eyes */}
    <circle cx="47.2" cy="40.5" r="2.45" fill="#412310" />
    <circle cx="48" cy="39.5" r="0.85" fill="#FFFFFF" />
    <circle cx="64.8" cy="40.5" r="2.45" fill="#412310" />
    <circle cx="65.6" cy="39.5" r="0.85" fill="#FFFFFF" />

    {/* Tiny Whiskers */}
    <path
      d="M34 44.5L39.2 45.2M34.5 47.6L39.2 47.2M78 44.5L72.8 45.2M77.5 47.6L72.8 47.2"
      stroke="#855837"
      strokeWidth="1.2"
      strokeLinecap="round"
      opacity="0.7"
    />

    {/* Cute Nose & Cheerful Smile */}
    <path d="M54.5 44.6H57.5L56 46.2L54.5 44.6Z" fill="#D87B67" />
    <path
      d="M52.8 48.2C53.6 50.8 58.4 50.8 59.2 48.2Z"
      fill="#DE8A78"
      stroke="#5A371E"
      strokeWidth="1.35"
      strokeLinejoin="round"
    />

    {/* Fluffy Paws gripping the top edge of the card */}
    <g>
      <ellipse
        cx="41.5"
        cy="60"
        rx="7.5"
        ry="5.8"
        transform="rotate(-10 41.5 60)"
        fill="#FAF0DC"
        stroke="#5A371E"
        strokeWidth="2.1"
      />
      <path d="M38.5 62.6V59.5M41.7 63V59.2M44.8 62.5V59.6" stroke="#855837" strokeWidth="1.35" strokeLinecap="round" opacity="0.65" />
    </g>
    <g>
      <ellipse
        cx="70.5"
        cy="62.2"
        rx="7.8"
        ry="5.9"
        transform="rotate(16 70.5 62.2)"
        fill="#FAF0DC"
        stroke="#5A371E"
        strokeWidth="2.1"
      />
      <path d="M67.2 64.8V61.6M70.6 65.4V61.4M73.8 64.6V61.8" stroke="#855837" strokeWidth="1.35" strokeLinecap="round" opacity="0.65" />
    </g>
  </svg>
);

export const CozyGuitarMusicBackdrop: React.FC<{
  className?: string;
}> = ({ className = '' }) => (
  <svg
    viewBox="0 0 220 140"
    fill="none"
    aria-hidden="true"
    className={`pointer-events-none select-none ${className}`}
  >
    {/* Delicate curving musical staff behind the guitar */}
    <g stroke="#9D7246" strokeWidth="1.15" strokeLinecap="round" opacity="0.52">
      <path d="M6 106C54 90 116 122 178 100" />
      <path d="M6 112C54 96 116 128 178 106" />
      <path d="M6 118C54 102 116 134 178 112" />
      <path d="M6 124C54 108 116 140 178 118" />
      <path d="M6 130C54 114 116 146 178 124" />
    </g>

    {/* Stylized Treble Clef */}
    <path
      d="M27 132C25 123 30 105 32 95C33.5 87 30 82 26.5 84.5C23 87 24.5 96 28.5 101C32.5 106 37 110 35 117C33 123 24 123 21.5 116C19.5 110 24.5 104 30.5 105C34.5 105.7 36.5 109.2 35.5 113"
      stroke="#8A5F36"
      strokeWidth="1.8"
      strokeLinecap="round"
      opacity="0.55"
    />

    {/* Floating musical notes */}
    <g fill="#A27141" stroke="#6E4520" strokeWidth="1.1" opacity="0.62">
      <ellipse cx="55" cy="112" rx="4.2" ry="3" transform="rotate(-18 55 112)" />
      <path d="M58.8 111V88L73 84V107" fill="none" strokeWidth="1.7" strokeLinejoin="round" />
      <path d="M58.8 93L73 89" fill="none" strokeWidth="1.7" />
      <ellipse cx="69.2" cy="108" rx="4.2" ry="3" transform="rotate(-18 69.2 108)" />

      <ellipse cx="94" cy="121" rx="4" ry="2.8" transform="rotate(-18 94 121)" />
      <path d="M97.6 120V98C101 101 104 103 102.5 107" fill="none" strokeWidth="1.5" strokeLinecap="round" />

      <ellipse cx="141" cy="57" rx="3.4" ry="2.4" transform="rotate(-20 141 57)" />
      <path d="M144 56V40C147 42.5 149 44.5 147.8 47.5" fill="none" strokeWidth="1.35" strokeLinecap="round" />
    </g>

    {/* Warm Hand-Drawn Classic Acoustic Guitar */}
    <g transform="translate(173 74) rotate(14)">
      {/* Neck & Fretboard */}
      <rect x="-4.8" y="-56" width="9.6" height="46" rx="1.8" fill="#B68352" stroke="#5E3A1E" strokeWidth="1.6" />
      {/* Headstock */}
      <path
        d="M-6.8 -69C-6.8 -72 -4 -73.5 0 -73.5C4 -73.5 6.8 -72 6.8 -69L5.5 -55H-5.5L-6.8 -69Z"
        fill="#A46E3E"
        stroke="#5E3A1E"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      {/* Tuning pegs */}
      <g fill="#C68E55" stroke="#5E3A1E" strokeWidth="1.1">
        <circle cx="-8.5" cy="-68" r="1.7" />
        <circle cx="-8.5" cy="-62" r="1.7" />
        <circle cx="8.5" cy="-68" r="1.7" />
        <circle cx="8.5" cy="-62" r="1.7" />
      </g>
      {/* Fret lines */}
      <path
        d="M-4.6 -49H4.6M-4.6 -42H4.6M-4.6 -35H4.6M-4.6 -28H4.6M-4.6 -21H4.6"
        stroke="#6B4221"
        strokeWidth="0.9"
        opacity="0.7"
      />
      {/* Guitar Body */}
      <path
        d="M0 -14C13 -14 21 -6 19.5 6.5C18.5 13 15 16 17.5 21C25 27.5 28 39 24.5 48.5C21.2 57.2 12 61.5 0 61.5C-12 61.5 -21.2 57.2 -24.5 48.5C-28 39 -25 27.5 -17.5 21C-15 16 -18.5 13 -19.5 6.5C-21 -6 -13 -14 0 -14Z"
        fill="url(#cozy-guitar-wood)"
        stroke="#5E3A1E"
        strokeWidth="1.9"
        strokeLinejoin="round"
      />
      {/* Soft top edge highlight */}
      <path
        d="M-15 4C-16 -4.5 -10 -10 -2 -10.5M-18.5 46C-21.5 39 -19.2 30 -13 24"
        stroke="#FCE3BC"
        strokeWidth="1.3"
        strokeLinecap="round"
        opacity="0.55"
      />
      {/* Rosette & Soundhole */}
      <circle cx="0" cy="14" r="9.6" fill="none" stroke="#8C592E" strokeWidth="1.6" strokeDasharray="2 1.5" />
      <circle cx="0" cy="14" r="6.8" fill="#6F4423" stroke="#512F15" strokeWidth="1.4" />
      {/* Bridge */}
      <rect x="-11.5" y="37" width="23" height="6.2" rx="2.2" fill="#824F27" stroke="#4D2C13" strokeWidth="1.4" />
      <line x1="-8" y1="40.1" x2="8" y2="40.1" stroke="#F6E5C6" strokeWidth="1.15" />
      {/* Delicate strings */}
      <g stroke="#F8EED8" strokeWidth="0.65" opacity="0.72">
        <line x1="-3" y1="-55" x2="-3.6" y2="39.5" />
        <line x1="-1" y1="-55" x2="-1.2" y2="39.5" />
        <line x1="1" y1="-55" x2="1.2" y2="39.5" />
        <line x1="3" y1="-55" x2="3.6" y2="39.5" />
      </g>
    </g>

    <defs>
      <linearGradient id="cozy-guitar-wood" x1="0" y1="-14" x2="0" y2="62" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#E4C18E" />
        <stop offset="55%" stopColor="#D3A26A" />
        <stop offset="100%" stopColor="#B8804C" />
      </linearGradient>
    </defs>
  </svg>
);

export const CozyOrnamentalDivider: React.FC<{
  className?: string;
}> = ({ className = '' }) => (
  <svg
    viewBox="0 0 320 20"
    fill="none"
    preserveAspectRatio="xMidYMid meet"
    aria-hidden="true"
    className={`h-5 w-full ${className}`}
  >
    {/* Thin side hairlines */}
    <line x1="6" y1="10" x2="104" y2="10" stroke="#B68C5C" strokeWidth="1" opacity="0.6" />
    <line x1="216" y1="10" x2="314" y2="10" stroke="#B68C5C" strokeWidth="1" opacity="0.6" />
    {/* Outer tiny diamonds */}
    <path d="M111 10L113.8 7.2L116.6 10L113.8 12.8L111 10Z" fill="#C9985A" opacity="0.7" />
    <path d="M203.4 10L206.2 7.2L209 10L206.2 12.8L203.4 10Z" fill="#C9985A" opacity="0.7" />
    {/* Left symmetrical scroll filigree */}
    <path
      d="M148 10C140 10 137 4.2 131 4.2C126.8 4.2 125 6.8 125.6 9C126.2 11 128.4 11.4 129.6 10.3C130.7 9.3 130.2 7.6 128.8 7.4"
      stroke="#A87948"
      strokeWidth="1.25"
      strokeLinecap="round"
    />
    <path
      d="M147 10C141.5 10 139.5 15.2 134 15.2C130.8 15.2 129.4 13.4 130 11.8"
      stroke="#A87948"
      strokeWidth="1"
      strokeLinecap="round"
      opacity="0.75"
    />
    {/* Right symmetrical scroll filigree */}
    <path
      d="M172 10C180 10 183 4.2 189 4.2C193.2 4.2 195 6.8 194.4 9C193.8 11 191.6 11.4 190.4 10.3C189.3 9.3 189.8 7.6 191.2 7.4"
      stroke="#A87948"
      strokeWidth="1.25"
      strokeLinecap="round"
    />
    <path
      d="M173 10C178.5 10 180.5 15.2 186 15.2C189.2 15.2 190.6 13.4 190 11.8"
      stroke="#A87948"
      strokeWidth="1"
      strokeLinecap="round"
      opacity="0.75"
    />
    {/* Center amber diamond */}
    <path
      d="M153.5 10L160 3.5L166.5 10L160 16.5L153.5 10Z"
      fill="url(#cozy-divider-diamond)"
      stroke="#8D5828"
      strokeWidth="1.15"
    />
    <defs>
      <linearGradient id="cozy-divider-diamond" x1="154" y1="4" x2="166" y2="16" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#F5C36A" />
        <stop offset="100%" stopColor="#C97E2E" />
      </linearGradient>
    </defs>
  </svg>
);

export const CozyTermBrushUnderline: React.FC<{
  className?: string;
}> = ({ className = '' }) => (
  <svg
    viewBox="0 0 260 12"
    fill="none"
    preserveAspectRatio="none"
    aria-hidden="true"
    className={`pointer-events-none block h-2.5 w-full ${className}`}
  >
    <path
      d="M2 7.5C68 3.2 162 2.4 257 6.8C258.5 6.9 258.5 9.1 256.8 9.2C176 5.4 82 6.2 3.2 10.2C1.2 10.3 0.6 7.7 2 7.5Z"
      fill="url(#cozy-brush-underline)"
      opacity="0.88"
    />
    <defs>
      <linearGradient id="cozy-brush-underline" x1="0" y1="6" x2="260" y2="6" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#C97E34" />
        <stop offset="50%" stopColor="#A95C24" />
        <stop offset="100%" stopColor="#D69244" />
      </linearGradient>
    </defs>
  </svg>
);

/** Cream-caramel cat mascot with round glasses, brown headphones & vintage magnifying glass perched on Kho từ filter card */
export const LexiconCatMagnifierMascot: React.FC<{
  className?: string;
}> = ({ className = '' }) => (
  <svg
    viewBox="0 0 116 80"
    fill="none"
    aria-hidden="true"
    className={`pointer-events-none select-none ${className}`}
  >
    {/* Twinkling Golden Stars */}
    <g className="cozy-sparkle">
      <path
        d="M17 16L18.8 20.6L23.4 22.4L18.8 24.2L17 28.8L15.2 24.2L10.6 22.4L15.2 20.6L17 16Z"
        fill="#F6C85F"
      />
      <circle cx="99" cy="18" r="1.9" fill="#FBE091" />
    </g>
    <g className="cozy-sparkle-delay">
      <path
        d="M99 27L100.5 30.8L104.3 32.3L100.5 33.8L99 37.6L97.5 33.8L93.7 32.3L97.5 30.8L99 27Z"
        fill="#F6C85F"
      />
      <circle cx="11" cy="36" r="1.4" fill="#FBE091" />
      <circle cx="94" cy="48" r="1.5" fill="#FBE091" />
    </g>

    {/* Headphone Band */}
    <path
      d="M39 42C39 23.5 50 13 63 13C76 13 87 23.5 87 42"
      stroke="#5A371E"
      strokeWidth="6.2"
      strokeLinecap="round"
    />
    <path
      d="M39 42C39 23.5 50 13 63 13C76 13 87 23.5 87 42"
      stroke="#8D5A34"
      strokeWidth="3.2"
      strokeLinecap="round"
    />
    <path
      d="M46 21C51 16.3 57 14.3 63 14.3"
      stroke="#C89362"
      strokeWidth="1.2"
      strokeLinecap="round"
      opacity="0.7"
    />

    {/* Cat Ears */}
    <path
      d="M46 31L43.5 14.8L56.5 24.5Z"
      fill="#DFB07C"
      stroke="#5A371E"
      strokeWidth="2.1"
      strokeLinejoin="round"
    />
    <path d="M48.2 28L47 19L54 24.4Z" fill="#F3BFA9" />
    <path
      d="M80 31L82.5 14.8L69.5 24.5Z"
      fill="#DFB07C"
      stroke="#5A371E"
      strokeWidth="2.1"
      strokeLinejoin="round"
    />
    <path d="M77.8 28L79 19L72 24.4Z" fill="#F3BFA9" />

    {/* Lower Body */}
    <path
      d="M41 64C41 53.5 50.5 48.5 63 48.5C75.5 48.5 85 53.5 85 64V69H41V64Z"
      fill="#F5E4C6"
      stroke="#5A371E"
      strokeWidth="2"
    />

    {/* Cat Head */}
    <ellipse
      cx="63"
      cy="39.5"
      rx="21"
      ry="17"
      fill="#FAF0DC"
      stroke="#5A371E"
      strokeWidth="2.2"
    />
    {/* Tabby forehead stripes */}
    <path
      d="M57 23.5c1 2.8 1 4.9 0 6.8M63 22.8v7.2M69 23.5c-1 2.8-1 4.9 0 6.8"
      stroke="#CA8C52"
      strokeWidth="2.4"
      strokeLinecap="round"
    />
    {/* Cheek patches */}
    <path d="M43 35.5c3.2-1.8 6.2-.7 7.4 2" fill="#E3B37E" opacity="0.52" />
    <path d="M83 35.5c-3.2-1.8-6.2-.7-7.4 2" fill="#E3B37E" opacity="0.52" />

    {/* Headphone Cups */}
    <rect
      x="34.5"
      y="32"
      width="8.8"
      height="16.5"
      rx="4.2"
      fill="#8A5631"
      stroke="#5A371E"
      strokeWidth="2"
    />
    <rect x="37" y="35.2" width="2.4" height="9.8" rx="1.2" fill="#C48F5F" opacity="0.55" />
    <rect
      x="82.7"
      y="32"
      width="8.8"
      height="16.5"
      rx="4.2"
      fill="#8A5631"
      stroke="#5A371E"
      strokeWidth="2"
    />
    <rect x="86.6" y="35.2" width="2.4" height="9.8" rx="1.2" fill="#C48F5F" opacity="0.55" />

    {/* Rosy Cheeks */}
    <ellipse cx="49.2" cy="46.2" rx="4" ry="2.2" fill="#ED9B85" opacity="0.62" />
    <ellipse cx="76.8" cy="46.2" rx="4" ry="2.2" fill="#ED9B85" opacity="0.62" />

    {/* Vintage Round Glasses */}
    <circle
      cx="54.2"
      cy="40.2"
      r="7"
      fill="#FFF9EA"
      fillOpacity="0.46"
      stroke="#784924"
      strokeWidth="1.9"
    />
    <circle
      cx="71.8"
      cy="40.2"
      r="7"
      fill="#FFF9EA"
      fillOpacity="0.46"
      stroke="#784924"
      strokeWidth="1.9"
    />
    <path d="M61.2 40H64.8" stroke="#784924" strokeWidth="1.9" strokeLinecap="round" />
    <path d="M50.2 36.6c1-1.2 2.2-1.8 3.4-1.8" stroke="#FFFFFF" strokeWidth="1.2" strokeLinecap="round" opacity="0.82" />
    <path d="M67.8 36.6c1-1.2 2.2-1.8 3.4-1.8" stroke="#FFFFFF" strokeWidth="1.2" strokeLinecap="round" opacity="0.82" />

    {/* Sparkling Eyes */}
    <circle cx="54.2" cy="40.2" r="2.35" fill="#412310" />
    <circle cx="55" cy="39.2" r="0.8" fill="#FFFFFF" />
    <circle cx="71.8" cy="40.2" r="2.35" fill="#412310" />
    <circle cx="72.6" cy="39.2" r="0.8" fill="#FFFFFF" />

    {/* Cute Whiskers */}
    <path
      d="M84.5 44.5L79.5 45.1M84 47.5L79.5 47.1"
      stroke="#855837"
      strokeWidth="1.2"
      strokeLinecap="round"
      opacity="0.7"
    />

    {/* Tiny Nose & Happy Smile */}
    <path d="M61.5 44.4H64.5L63 46L61.5 44.4Z" fill="#D87B67" />
    <path
      d="M59.6 47.9C60.7 49.6 62.3 49.5 63 48C63.7 49.5 65.3 49.6 66.4 47.9"
      stroke="#5A371E"
      strokeWidth="1.45"
      strokeLinecap="round"
      strokeLinejoin="round"
    />

    {/* Vintage Brass Magnifying Glass Held in Left Paw */}
    <g transform="rotate(-14 27 42)">
      {/* Wooden Handle */}
      <rect
        x="24.5"
        y="46"
        width="5.6"
        height="17"
        rx="2.6"
        fill="#A46B39"
        stroke="#4D2D15"
        strokeWidth="1.8"
      />
      <rect x="25.8" y="45" width="3" height="3.2" rx="0.8" fill="#DFB062" stroke="#4D2D15" strokeWidth="1" />
      {/* Rim & Lens */}
      <circle
        cx="27.3"
        cy="34"
        r="12"
        fill="#CBE5EC"
        fillOpacity="0.62"
        stroke="#5A371E"
        strokeWidth="3.8"
      />
      <circle cx="27.3" cy="34" r="12" stroke="#C98E46" strokeWidth="1.8" />
      {/* Lens Highlight Glare */}
      <path
        d="M21 29.5C22.2 26.8 25 25.2 28.2 25.3"
        stroke="#FFFFFF"
        strokeWidth="2.1"
        strokeLinecap="round"
        opacity="0.85"
      />
      <circle cx="32.5" cy="39.5" r="1.3" fill="#FFFFFF" opacity="0.65" />
    </g>

    {/* Left Paw Gripping Magnifying Glass Handle */}
    <ellipse
      cx="32"
      cy="57.5"
      rx="5.4"
      ry="4.7"
      transform="rotate(-18 32 57.5)"
      fill="#FAF0DC"
      stroke="#5A371E"
      strokeWidth="2"
    />
    <path d="M30 59.8V56.8M32.8 59.8V56.6" stroke="#855837" strokeWidth="1.15" strokeLinecap="round" opacity="0.6" />

    {/* Both Paws Perched Along the Top Card Edge */}
    <ellipse
      cx="52"
      cy="65.5"
      rx="7.2"
      ry="5.5"
      transform="rotate(-6 52 65.5)"
      fill="#FAF0DC"
      stroke="#5A371E"
      strokeWidth="2"
    />
    <path d="M49.2 68V65M52.2 68.3V64.7M55.2 67.9V65" stroke="#855837" strokeWidth="1.3" strokeLinecap="round" opacity="0.65" />
    <ellipse
      cx="77"
      cy="66.2"
      rx="7.4"
      ry="5.6"
      transform="rotate(10 77 66.2)"
      fill="#FAF0DC"
      stroke="#5A371E"
      strokeWidth="2"
    />
    <path d="M74 68.6V65.6M77 69V65.3M80 68.5V65.6" stroke="#855837" strokeWidth="1.3" strokeLinecap="round" opacity="0.65" />
  </svg>
);

/**
 * Vintage Analog Review — Antique Brass Binder Clip clamped on top-left of card stack
 */
export const BrassBinderClip: React.FC<{ className?: string }> = ({
  className = 'h-12 w-12',
}) => (
  <svg
    viewBox="0 0 64 68"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <defs>
      <linearGradient id="brassClipWire" x1="16" y1="4" x2="46" y2="38" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#EAD093" />
        <stop offset="45%" stopColor="#B88E46" />
        <stop offset="100%" stopColor="#6D4D20" />
      </linearGradient>
      <linearGradient id="brassClipBody" x1="8" y1="32" x2="54" y2="62" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#B9914A" />
        <stop offset="32%" stopColor="#8E682B" />
        <stop offset="78%" stopColor="#63451A" />
        <stop offset="100%" stopColor="#462F11" />
      </linearGradient>
      <linearGradient id="brassClipLip" x1="10" y1="54" x2="54" y2="63" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#D6B16A" />
        <stop offset="50%" stopColor="#A67D38" />
        <stop offset="100%" stopColor="#72501E" />
      </linearGradient>
    </defs>

    {/* Contact shadow on card */}
    <path
      d="M10 56L54 56L52 66C38 68 24 68 12 66Z"
      fill="rgba(26, 12, 4, 0.28)"
    />

    {/* Rear wire handle */}
    <path
      d="M23 36C20 26 17 18 19 11C21 5 39 5 41 11C43 18 40 26 37 36"
      stroke="#4D3312"
      strokeWidth="5.4"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M23 36C20 26 17 18 19 11C21 5 39 5 41 11C43 18 40 26 37 36"
      stroke="#967031"
      strokeWidth="2.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    />

    {/* Front wire handle */}
    <path
      d="M21 38C17 28 15 20 18 12C20.5 6 41.5 6 44 12C47 20 44 28 40 38"
      stroke="#3B260D"
      strokeWidth="6.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M21 38C17 28 15 20 18 12C20.5 6 41.5 6 44 12C47 20 44 28 40 38"
      stroke="url(#brassClipWire)"
      strokeWidth="3.4"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M22.5 11.5C26 8.8 34 8.6 38.5 10.6"
      stroke="#FFF0C4"
      strokeWidth="1.2"
      strokeLinecap="round"
      opacity="0.7"
    />

    {/* Triangular brass body */}
    <path
      d="M15 36L49 36L54 57C54.4 58.8 53 60.5 51.2 60.5H12.8C11 60.5 9.6 58.8 10 57L15 36Z"
      fill="url(#brassClipBody)"
      stroke="#36220B"
      strokeWidth="2.1"
      strokeLinejoin="round"
    />

    {/* Bevel side highlights */}
    <path d="M18.5 39L14.5 54" stroke="#E5C886" strokeWidth="1.4" strokeLinecap="round" opacity="0.52" />
    <path d="M45.5 39L49.5 54" stroke="#2B1A08" strokeWidth="1.6" strokeLinecap="round" opacity="0.45" />

    {/* Center hinge cylinder */}
    <rect
      x="16"
      y="33.5"
      width="32"
      height="6"
      rx="3"
      fill="#7A5824"
      stroke="#36220B"
      strokeWidth="1.8"
    />
    <line x1="20" y1="35.3" x2="44" y2="35.3" stroke="#E5C886" strokeWidth="1.2" strokeLinecap="round" opacity="0.6" />

    {/* Rolled bottom clamping lip */}
    <rect
      x="8.5"
      y="54.2"
      width="47"
      height="7"
      rx="3.4"
      fill="url(#brassClipLip)"
      stroke="#36220B"
      strokeWidth="1.9"
    />
    <line x1="13" y1="56.4" x2="50" y2="56.4" stroke="#F8E2AF" strokeWidth="1.2" strokeLinecap="round" opacity="0.65" />
  </svg>
);

/**
 * Vintage Analog Review — Original cream-caramel cat mascot with round vintage glasses
 * and brown headphones, holding a wooden pencil. STRICTLY NO HEADBAND.
 */
export const ReviewCatPencilMascot: React.FC<{
  className?: string;
  sparkleActive?: boolean;
}> = ({ className = 'h-[76px] w-[112px]', sparkleActive = false }) => (
  <svg
    viewBox="0 0 118 82"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    {/* Subtle twinkling golden sparkles */}
    <path
      d="M15 26L17.2 31.2L22.5 33.4L17.2 35.6L15 40.8L12.8 35.6L7.5 33.4L12.8 31.2L15 26Z"
      fill="#E9B85B"
      className={sparkleActive ? 'cozy-cat-star-burst' : 'cozy-sparkle'}
    />
    <path
      d="M106 18L107.6 22L111.5 23.6L107.6 25.2L106 29.2L104.4 25.2L100.5 23.6L104.4 22L106 18Z"
      fill="#F3CA72"
      className={sparkleActive ? 'cozy-cat-star-burst' : 'cozy-sparkle-delay'}
    />
    <path
      d="M99 35L100.1 37.8L103 38.9L100.1 40L99 42.8L97.9 40L95 38.9L97.9 37.8L99 35Z"
      fill="#E4AF52"
      className="cozy-sparkle"
    />

    {/* Headphone Arch (smooth brown arch ONLY — no headband!) */}
    <path
      d="M36 42C36 20 84 20 84 42"
      stroke="#5A371E"
      strokeWidth="6.6"
      strokeLinecap="round"
    />
    <path
      d="M36 42C36 20 84 20 84 42"
      stroke="#8F5D37"
      strokeWidth="3.2"
      strokeLinecap="round"
    />

    {/* Cat Ears */}
    <path
      d="M41.5 32L39 14.5C38.8 12.7 41 11.7 42.4 12.9L53.5 22.8"
      fill="#FAF0DC"
      stroke="#5A371E"
      strokeWidth="2.2"
      strokeLinejoin="round"
    />
    <path d="M43 27.5L41.8 17.5L49.4 24.4" fill="#D59A63" opacity="0.72" />
    <path
      d="M78.5 32L81 14.5C81.2 12.7 79 11.7 77.6 12.9L66.5 22.8"
      fill="#FAF0DC"
      stroke="#5A371E"
      strokeWidth="2.2"
      strokeLinejoin="round"
    />
    <path d="M77 27.5L78.2 17.5L70.6 24.4" fill="#D59A63" opacity="0.72" />

    {/* Little body tucked behind card edge */}
    <path
      d="M40 58C40 51 80 51 80 58V71H40V58Z"
      fill="#F5E5C8"
      stroke="#5A371E"
      strokeWidth="2.1"
    />

    {/* Cat Head */}
    <ellipse
      cx="60"
      cy="42"
      rx="21.5"
      ry="17.5"
      fill="#FAF0DC"
      stroke="#5A371E"
      strokeWidth="2.2"
    />
    {/* Tabby forehead stripes */}
    <path
      d="M54 25.6c1 2.8 1 4.8 0 6.7M60 24.9v7.2M66 25.6c-1 2.8-1 4.8 0 6.7"
      stroke="#CA8C52"
      strokeWidth="2.4"
      strokeLinecap="round"
    />
    {/* Subtle caramel cheek patches */}
    <path d="M40 37.5c3.2-1.8 6-.6 7.2 2" fill="#E3B37E" opacity="0.52" />
    <path d="M80 37.5c-3.2-1.8-6-.6-7.2 2" fill="#E3B37E" opacity="0.52" />

    {/* Brown Vintage Headphone Cups */}
    <rect
      x="31.5"
      y="34.5"
      width="8.8"
      height="16.5"
      rx="4.2"
      fill="#8A5631"
      stroke="#5A371E"
      strokeWidth="2"
    />
    <rect x="34" y="37.6" width="2.4" height="9.8" rx="1.2" fill="#C48F5F" opacity="0.55" />
    <rect
      x="79.7"
      y="34.5"
      width="8.8"
      height="16.5"
      rx="4.2"
      fill="#8A5631"
      stroke="#5A371E"
      strokeWidth="2"
    />
    <rect x="83.6" y="37.6" width="2.4" height="9.8" rx="1.2" fill="#C48F5F" opacity="0.55" />

    {/* Rosy cheeks */}
    <ellipse cx="46.2" cy="48.5" rx="4" ry="2.2" fill="#ED9B85" opacity="0.62" />
    <ellipse cx="73.8" cy="48.5" rx="4" ry="2.2" fill="#ED9B85" opacity="0.62" />

    {/* Vintage Round Glasses */}
    <circle
      cx="51.2"
      cy="42.5"
      r="7.1"
      fill="#FFF9EA"
      fillOpacity="0.46"
      stroke="#784924"
      strokeWidth="1.9"
    />
    <circle
      cx="68.8"
      cy="42.5"
      r="7.1"
      fill="#FFF9EA"
      fillOpacity="0.46"
      stroke="#784924"
      strokeWidth="1.9"
    />
    <path d="M58.3 42.3H61.7" stroke="#784924" strokeWidth="1.9" strokeLinecap="round" />
    <path d="M47.2 38.9c1-1.2 2.2-1.8 3.4-1.8" stroke="#FFFFFF" strokeWidth="1.2" strokeLinecap="round" opacity="0.84" />
    <path d="M64.8 38.9c1-1.2 2.2-1.8 3.4-1.8" stroke="#FFFFFF" strokeWidth="1.2" strokeLinecap="round" opacity="0.84" />

    {/* Happy Eyes */}
    <circle cx="51.2" cy="42.5" r="2.35" fill="#412310" />
    <circle cx="52" cy="41.5" r="0.8" fill="#FFFFFF" />
    <circle cx="68.8" cy="42.5" r="2.35" fill="#412310" />
    <circle cx="69.6" cy="41.5" r="0.8" fill="#FFFFFF" />

    {/* Tiny Whiskers */}
    <path
      d="M81.5 46.8L76.6 47.4M81 49.8L76.6 49.4"
      stroke="#855837"
      strokeWidth="1.2"
      strokeLinecap="round"
      opacity="0.7"
    />

    {/* Tiny Nose & Open Cheerful Smile */}
    <path d="M58.5 46.7H61.5L60 48.3L58.5 46.7Z" fill="#D87B67" />
    <path
      d="M56.5 50.1C57.6 51.8 59.3 51.7 60 50.2C60.7 51.7 62.4 51.8 63.5 50.1"
      stroke="#5A371E"
      strokeWidth="1.45"
      strokeLinecap="round"
      strokeLinejoin="round"
    />

    {/* Wooden Pencil Held in Right-Side / Viewer-Left Paw */}
    <g transform="rotate(-32 30 57)">
      {/* Eraser & brass ferrule */}
      <rect x="25.5" y="34" width="6.2" height="5.5" rx="1.6" fill="#C97362" stroke="#4D2D15" strokeWidth="1.5" />
      <rect x="25.5" y="39" width="6.2" height="3.8" fill="#D5AE68" stroke="#4D2D15" strokeWidth="1.3" />
      {/* Cedar shaft */}
      <rect x="25.5" y="42.8" width="6.2" height="23" fill="#B8763C" stroke="#4D2D15" strokeWidth="1.6" />
      <line x1="27.8" y1="43.5" x2="27.8" y2="65" stroke="#DE9D5B" strokeWidth="1.2" opacity="0.6" />
      {/* Sharpened wood cone & graphite tip */}
      <path d="M25.5 65.8L28.6 73.5L31.7 65.8Z" fill="#EBD3AC" stroke="#4D2D15" strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M27.4 70.6L28.6 73.5L29.8 70.6Z" fill="#3E2A1E" />
    </g>

    {/* Left Paw Gripping the Wooden Pencil */}
    <ellipse
      cx="33"
      cy="58.5"
      rx="5.6"
      ry="4.8"
      transform="rotate(-18 33 58.5)"
      fill="#FAF0DC"
      stroke="#5A371E"
      strokeWidth="2"
    />
    <path d="M31 60.8V57.7M33.8 60.8V57.6" stroke="#855837" strokeWidth="1.2" strokeLinecap="round" opacity="0.65" />

    {/* Right Paw Perched on Card Edge */}
    <ellipse
      cx="73.5"
      cy="66.5"
      rx="7.6"
      ry="5.7"
      transform="rotate(9 73.5 66.5)"
      fill="#FAF0DC"
      stroke="#5A371E"
      strokeWidth="2"
    />
    <path d="M70.5 69V66M73.5 69.3V65.6M76.5 68.8V66" stroke="#855837" strokeWidth="1.3" strokeLinecap="round" opacity="0.65" />

    {/* Tail curling gently on the right */}
    <path
      d="M84 68C93 66 96 58 95 51"
      stroke="#5A371E"
      strokeWidth="6.2"
      strokeLinecap="round"
    />
    <path
      d="M84 68C93 66 96 58 95 51"
      stroke="#E5B982"
      strokeWidth="3.2"
      strokeLinecap="round"
    />
  </svg>
);

/**
 * Vintage Analog VU-Meter Dial showing target retention R* with dynamic needle angle.
 */
export const VintageVuMeterDial: React.FC<{
  retentionPct: number;
  className?: string;
}> = ({ retentionPct, className = 'h-[50px] w-[50px]' }) => {
  const clamped = Math.max(70, Math.min(99, retentionPct));
  // Map 70% -> -48deg, 99% -> +48deg
  const ratio = (clamped - 70) / (99 - 70);
  const needleAngle = -48 + ratio * 96;

  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="vuBezel" x1="10" y1="6" x2="54" y2="58" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#EAD093" />
          <stop offset="35%" stopColor="#B88E46" />
          <stop offset="75%" stopColor="#7A5722" />
          <stop offset="100%" stopColor="#4F3512" />
        </linearGradient>
        <radialGradient id="vuFace" cx="50%" cy="38%" r="60%">
          <stop offset="0%" stopColor="#FCF4E2" />
          <stop offset="72%" stopColor="#EBDBB8" />
          <stop offset="100%" stopColor="#C9B084" />
        </radialGradient>
      </defs>

      {/* Outer brass bezel */}
      <circle cx="32" cy="32" r="29" fill="url(#vuBezel)" stroke="#2E1C0A" strokeWidth="1.8" />
      <circle cx="32" cy="32" r="24.5" fill="#4B3417" />
      {/* Aged cream meter face */}
      <circle cx="32" cy="32" r="22.8" fill="url(#vuFace)" />

      {/* Warm arc scale */}
      <path
        d="M14.5 34A18 18 0 0 1 40 16"
        stroke="#4D351E"
        strokeWidth="1.4"
        strokeLinecap="round"
        opacity="0.72"
      />
      {/* Brick-red peak zone arc */}
      <path
        d="M40.5 16.2A18 18 0 0 1 49.5 34"
        stroke="#B24C2B"
        strokeWidth="2.1"
        strokeLinecap="round"
      />

      {/* Scale tick marks */}
      {[-48, -32, -16, 0, 16, 32, 48].map((deg, idx) => (
        <line
          key={deg}
          x1="32"
          y1="12.5"
          x2="32"
          y2={idx % 2 === 0 ? '16.5' : '15'}
          stroke={deg >= 24 ? '#B24C2B' : '#4D351E'}
          strokeWidth={idx % 2 === 0 ? '1.4' : '1'}
          strokeLinecap="round"
          transform={`rotate(${deg} 32 41)`}
        />
      ))}

      {/* Dynamic brick-red VU needle */}
      <g
        transform={`rotate(${needleAngle.toFixed(1)} 32 43)`}
        style={{ transition: 'transform 420ms cubic-bezier(0.22, 1, 0.36, 1)' }}
      >
        <line
          x1="32"
          y1="43"
          x2="32"
          y2="16.5"
          stroke="#9E341D"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      </g>

      {/* Brass pivot cap */}
      <circle cx="32" cy="43" r="4.6" fill="#B99049" stroke="#3B240E" strokeWidth="1.4" />
      <circle cx="30.8" cy="41.8" r="1.3" fill="#F7E4B5" opacity="0.8" />

      {/* Glass subtle curved glare */}
      <path
        d="M15 24C19 16 27 12.5 37 13"
        stroke="#FFFFFF"
        strokeWidth="2"
        strokeLinecap="round"
        opacity="0.45"
      />
    </svg>
  );
};

/**
 * Vintage Archival Bookplate — Delicate antique corner ink flourish (reusable via rotation/mirror)
 */
export const ArchivalCornerFlourish: React.FC<{ className?: string }> = ({
  className = 'h-4 w-4 text-[#8B6B4A]/60',
}) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <path
      d="M3 20V7.5C3 5 5 3 7.5 3H20"
      stroke="currentColor"
      strokeWidth="1.25"
      strokeLinecap="round"
    />
    <path
      d="M6.5 14C6.5 9.8 9.8 6.5 14 6.5"
      stroke="currentColor"
      strokeWidth="1.1"
      strokeLinecap="round"
      opacity="0.82"
    />
    <path
      d="M6.5 14C6.5 15.6 5.2 16.4 4.3 15.6C3.5 14.9 3.9 13.4 5.1 13.2"
      stroke="currentColor"
      strokeWidth="1.05"
      strokeLinecap="round"
    />
    <path
      d="M14 6.5C15.6 6.5 16.4 5.2 15.6 4.3C14.9 3.5 13.4 3.9 13.2 5.1"
      stroke="currentColor"
      strokeWidth="1.05"
      strokeLinecap="round"
    />
    <circle cx="8.8" cy="8.8" r="1.25" fill="currentColor" opacity="0.7" />
  </svg>
);

/**
 * Vintage Archival Science Lab Slip — Fine-line ink SVG icon dynamically matched to Physics 12 branch
 */
export const PhysicsBranchInkIcon: React.FC<{
  tag?: string;
  className?: string;
}> = ({ tag, className = 'h-6 w-6' }) => {
  if (tag === 'Nhiệt') {
    // Classic laboratory thermometer & gentle flame ink sketch
    return (
      <svg
        viewBox="0 0 28 28"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={className}
        aria-hidden="true"
      >
        <path
          d="M11 6.5A3 3 0 0 1 17 6.5V15.4a5.2 5.2 0 1 1-6 0V6.5Z"
          stroke="currentColor"
          strokeWidth="1.45"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <line x1="14" y1="9" x2="14" y2="17.8" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
        <circle cx="14" cy="19.6" r="2.3" stroke="currentColor" strokeWidth="1.35" fill="currentColor" fillOpacity="0.22" />
        <path d="M19.5 7.5H21.5M19.5 10.5H22.2M19.5 13.5H21.5" stroke="currentColor" strokeWidth="1.15" strokeLinecap="round" opacity="0.75" />
      </svg>
    );
  }

  if (tag === 'Khí') {
    // Cylinder-piston & drifting gas molecules fine-line ink sketch
    return (
      <svg
        viewBox="0 0 28 28"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={className}
        aria-hidden="true"
      >
        <rect x="6" y="10" width="16" height="13" rx="2" stroke="currentColor" strokeWidth="1.45" />
        <line x1="6" y1="14.5" x2="22" y2="14.5" stroke="currentColor" strokeWidth="1.4" />
        <line x1="14" y1="5" x2="14" y2="14.5" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" />
        <line x1="10.5" y1="5" x2="17.5" y2="5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        <circle cx="10.5" cy="18.2" r="1.2" fill="currentColor" opacity="0.72" />
        <circle cx="15" cy="20" r="1.1" fill="currentColor" opacity="0.65" />
        <circle cx="18" cy="17.5" r="1.05" fill="currentColor" opacity="0.78" />
        <path d="M11.8 18.8L13.5 19.6M16.2 19.1L17 18.2" stroke="currentColor" strokeWidth="0.9" strokeLinecap="round" opacity="0.55" />
      </svg>
    );
  }

  if (tag === 'Từ') {
    // Classic horseshoe magnet & subtle magnetic field arcs
    return (
      <svg
        viewBox="0 0 28 28"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={className}
        aria-hidden="true"
      >
        <path
          d="M7 10.5L13.2 4.3C14 3.5 15.2 3.5 16 4.3L18.2 6.5L12.1 12.6C10.9 13.8 10.9 15.7 12.1 16.9C13.3 18.1 15.2 18.1 16.4 16.9L22.5 10.8L24.7 13C25.5 13.8 25.5 15 24.7 15.8L18.5 22C15.3 25.2 10.2 25.2 7 22C3.8 18.8 3.8 13.7 7 10.5Z"
          stroke="currentColor"
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
        <line x1="12.2" y1="5.3" x2="15.8" y2="8.9" stroke="currentColor" strokeWidth="1.2" opacity="0.72" />
        <line x1="20.1" y1="13.2" x2="23.7" y2="16.8" stroke="currentColor" strokeWidth="1.2" opacity="0.72" />
        <path
          d="M15.6 10.4C17.2 10.1 18.7 11.4 18.4 13.1"
          stroke="currentColor"
          strokeWidth="1.05"
          strokeDasharray="1.6 1.8"
          strokeLinecap="round"
          opacity="0.7"
        />
      </svg>
    );
  }

  if (tag === 'Hạt nhân') {
    // Delicate atomic nucleus with elliptical orbital rings
    return (
      <svg
        viewBox="0 0 28 28"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={className}
        aria-hidden="true"
      >
        <ellipse cx="14" cy="14" rx="10.2" ry="4.4" stroke="currentColor" strokeWidth="1.25" transform="rotate(-28 14 14)" />
        <ellipse cx="14" cy="14" rx="10.2" ry="4.4" stroke="currentColor" strokeWidth="1.25" transform="rotate(28 14 14)" />
        <ellipse cx="14" cy="14" rx="10.2" ry="4.4" stroke="currentColor" strokeWidth="1.15" transform="rotate(90 14 14)" opacity="0.75" />
        <circle cx="14" cy="14" r="2.3" fill="currentColor" fillOpacity="0.28" stroke="currentColor" strokeWidth="1.3" />
        <circle cx="21.5" cy="9.8" r="1.15" fill="currentColor" />
      </svg>
    );
  }

  // Default / general science notebook compass sketch
  return (
    <svg
      viewBox="0 0 28 28"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <circle cx="14" cy="6.8" r="2.2" stroke="currentColor" strokeWidth="1.35" />
      <path d="M12.7 8.7L7.5 22.8M15.3 8.7L20.5 22.8" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" />
      <path d="M8.5 16.5C12 18.2 16 18.2 19.5 16.5" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeDasharray="1.8 1.8" />
    </svg>
  );
};


