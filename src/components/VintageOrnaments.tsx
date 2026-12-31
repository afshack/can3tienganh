/**
 * Hand-crafted Dark Academia & Vintage Analog Inline SVG Engravings
 * 100% pure offline SVG, zero external images, strictly pointer-events-none & aria-hidden.
 *
 * Inspired by the 3 reference motifs:
 *  1. Classical Acoustic Guitar & Aged Sheet Music Staves (Tab 1, Tab 2, Tabletop)
 *  2. Mechanical Rangefinder Film Camera in Stitched Leather & Embossed Oval Seal (Tab 3, Tab 4, Tab 6, Tab 7)
 *  3. Antique Leather-Bound Encyclopedia Book Spines & Gold-Foil Medallions (Sidebar, Tab 2, Tab 5)
 */

interface OrnamentProps {
  className?: string;
}

/**
 * 1A. Classical Acoustic Guitar Soundhole Rosette + Flowing 5-Line Sheet Music Staff
 * Crafted for aged parchment corners (brown-ink engraving style).
 */
export function VintageGuitarSheetSketch({ className = '' }: OrnamentProps) {
  return (
    <svg
      viewBox="0 0 156 104"
      fill="none"
      aria-hidden="true"
      className={`pointer-events-none select-none ${className}`}
      xmlns="http://www.w3.org/2000/svg"
    >
      {/* Flowing 5-line aged sheet music staves */}
      <g stroke="currentColor" strokeWidth="0.72" strokeOpacity="0.58">
        <path d="M6 68C36 60 64 78 96 72C118 68 134 58 152 60" />
        <path d="M6 73C36 65 64 83 96 77C118 73 134 63 152 65" />
        <path d="M6 78C36 70 64 88 96 82C118 78 134 68 152 70" />
        <path d="M6 83C36 75 64 93 96 87C118 83 134 73 152 75" />
        <path d="M6 88C36 80 64 98 96 92C118 88 134 78 152 80" />
      </g>

      {/* Delicate treble clef & musical eighth notes along the staff */}
      <g stroke="currentColor" fill="currentColor">
        <path
          d="M22 93C25 91 26.5 87 24.5 81L20.5 64C19.5 60 22 56.5 24 58.5C26 60.5 24 66 20 71C16.5 75.5 16.5 81.5 20.5 83.5C24 85.2 27.5 82.5 26.5 79C25.5 75.5 21.5 75.5 21 78.5"
          fill="none"
          strokeWidth="1.25"
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity="0.82"
        />
        {/* Beamed eighth notes */}
        <ellipse cx="42" cy="79" rx="2.6" ry="1.9" transform="rotate(-18 42 79)" opacity="0.8" />
        <ellipse cx="53" cy="76" rx="2.6" ry="1.9" transform="rotate(-18 53 76)" opacity="0.8" />
        <path d="M44.3 78.2V64.5L55.3 61.8V75.2" fill="none" strokeWidth="1.1" opacity="0.8" />
        <path d="M44.3 67.5L55.3 64.8" fill="none" strokeWidth="1.2" opacity="0.75" />
        {/* Single quarter note */}
        <ellipse cx="72" cy="83" rx="2.4" ry="1.8" transform="rotate(-16 72 83)" opacity="0.72" />
        <path d="M74.2 82.2V69.5" fill="none" strokeWidth="1.05" opacity="0.72" />
      </g>

      {/* Classical Acoustic Guitar Lower Bout, Soundhole Rosette & 6 Strings (tilted right) */}
      <g transform="translate(82 6) rotate(14 34 42)" stroke="currentColor">
        {/* Neck & fret bars entering from upper right */}
        <path d="M30 0V26M40 0V26" strokeWidth="1.2" opacity="0.78" />
        <path d="M30 6H40M30 13H40M30 20H40" strokeWidth="0.75" opacity="0.55" />

        {/* Acoustic Guitar Silhouette Body */}
        <path
          d="M27 25C16 26 11 35 14 44C16 50 18 53 15 58C9 67 11 82 23 87C30 90 40 90 47 87C59 82 61 67 55 58C52 53 54 50 56 44C59 35 54 26 43 25"
          strokeWidth="1.5"
          strokeLinecap="round"
          fill="currentColor"
          fillOpacity="0.06"
        />
        {/* Inner body purfling line */}
        <path
          d="M26 28.5C18.5 29.8 14.5 37 17 44.5C19 50 20.5 53.5 17.8 58.2C13 66 15 79 25 83.4C31 86 39 86 45 83.4C55 79 57 66 52.2 58.2C49.5 53.5 51 50 53 44.5C55.5 37 51.5 29.8 44 28.5"
          strokeWidth="0.65"
          strokeDasharray="2.5 2"
          opacity="0.55"
        />

        {/* Ornate Concentric Soundhole Rosette */}
        <circle cx="35" cy="44" r="10.5" strokeWidth="1.35" fill="currentColor" fillOpacity="0.1" />
        <circle cx="35" cy="44" r="13.2" strokeWidth="0.8" strokeDasharray="1.8 1.6" opacity="0.82" />
        <circle cx="35" cy="44" r="15" strokeWidth="0.6" opacity="0.52" />

        {/* Wooden Bridge & Saddle */}
        <rect x="22" y="67" width="26" height="5.5" rx="1.2" strokeWidth="1.2" fill="currentColor" fillOpacity="0.14" />
        <line x1="25" y1="69.6" x2="45" y2="69.6" strokeWidth="0.9" opacity="0.8" />

        {/* 6 Fine Guitar Strings */}
        <g strokeWidth="0.52" opacity="0.68">
          <line x1="31.5" y1="1" x2="29.5" y2="69.5" />
          <line x1="32.9" y1="1" x2="31.7" y2="69.5" />
          <line x1="34.3" y1="1" x2="33.9" y2="69.5" />
          <line x1="35.7" y1="1" x2="36.1" y2="69.5" />
          <line x1="37.1" y1="1" x2="38.3" y2="69.5" />
          <line x1="38.5" y1="1" x2="40.5" y2="69.5" />
        </g>
      </g>
    </svg>
  );
}

/**
 * 1B. Delicate Horizontal Sheet-Music Hairline Flourish
 * Anchors TodayView streak / quest dividers with acoustic sheet-music harmony.
 */
export function VintageMusicStaffRule({ className = '' }: OrnamentProps) {
  return (
    <svg
      viewBox="0 0 280 22"
      fill="none"
      aria-hidden="true"
      className={`pointer-events-none select-none ${className}`}
      xmlns="http://www.w3.org/2000/svg"
    >
      {/* Left 3-line mini staff */}
      <g stroke="currentColor" strokeWidth="0.7" strokeOpacity="0.5">
        <line x1="2" y1="8" x2="112" y2="8" />
        <line x1="2" y1="11" x2="116" y2="11" />
        <line x1="2" y1="14" x2="112" y2="14" />
        {/* Right 3-line mini staff */}
        <line x1="168" y1="8" x2="278" y2="8" />
        <line x1="164" y1="11" x2="278" y2="11" />
        <line x1="168" y1="14" x2="278" y2="14" />
      </g>
      {/* Tiny decorative notes */}
      <ellipse cx="38" cy="11" rx="2.1" ry="1.4" transform="rotate(-16 38 11)" fill="currentColor" opacity="0.58" />
      <line x1="40" y1="10.5" x2="40" y2="3.5" stroke="currentColor" strokeWidth="0.9" opacity="0.58" />
      <ellipse cx="242" cy="11" rx="2.1" ry="1.4" transform="rotate(-16 242 11)" fill="currentColor" opacity="0.58" />
      <line x1="244" y1="10.5" x2="244" y2="3.5" stroke="currentColor" strokeWidth="0.9" opacity="0.58" />
      {/* Center Antique Brass Medallion Diamond */}
      <ellipse cx="140" cy="11" rx="16" ry="7.5" stroke="currentColor" strokeWidth="1" opacity="0.72" />
      <rect
        x="136.5"
        y="7.5"
        width="7"
        height="7"
        transform="rotate(45 140 11)"
        stroke="currentColor"
        strokeWidth="0.9"
        opacity="0.78"
      />
      <circle cx="140" cy="11" r="1.4" fill="currentColor" opacity="0.85" />
    </svg>
  );
}

/**
 * 2A. Mechanical Rangefinder Film Camera in Stitched Leather Half-Case (Zorki-4 inspired)
 * Placed gracefully in Tab 6 (Phân tích) & Tab 7 (Cài đặt) cards.
 */
export function VintageFilmCameraSketch({ className = '' }: OrnamentProps) {
  return (
    <svg
      viewBox="0 0 144 92"
      fill="none"
      aria-hidden="true"
      className={`pointer-events-none select-none ${className}`}
      xmlns="http://www.w3.org/2000/svg"
    >
      {/* Curved leather camera strap flowing left */}
      <path
        d="M18 52C8 56 4 68 12 76C18 82 28 80 34 74"
        stroke="currentColor"
        strokeWidth="1.35"
        strokeLinecap="round"
        opacity="0.65"
      />
      <path
        d="M16 56C10 60 8 68 14 73"
        stroke="currentColor"
        strokeWidth="0.7"
        strokeDasharray="2.2 2.2"
        opacity="0.55"
      />

      {/* Top metal rangefinder deck */}
      <path
        d="M28 24C28 20.7 30.7 18 34 18H116C119.3 18 122 20.7 122 24V34H28V24Z"
        stroke="currentColor"
        strokeWidth="1.4"
        fill="currentColor"
        fillOpacity="0.06"
      />

      {/* Knurled rewind & shutter speed dials on top deck */}
      <rect x="33" y="10" width="14" height="8" rx="1.6" stroke="currentColor" strokeWidth="1.3" fill="currentColor" fillOpacity="0.08" />
      <line x1="36" y1="11" x2="36" y2="17" stroke="currentColor" strokeWidth="0.7" opacity="0.65" />
      <line x1="40" y1="11" x2="40" y2="17" stroke="currentColor" strokeWidth="0.7" opacity="0.65" />
      <line x1="44" y1="11" x2="44" y2="17" stroke="currentColor" strokeWidth="0.7" opacity="0.65" />

      <rect x="64" y="12" width="12" height="6" rx="1.2" stroke="currentColor" strokeWidth="1.2" />
      <rect x="100" y="11" width="13" height="7" rx="1.5" stroke="currentColor" strokeWidth="1.25" />
      <rect x="117" y="14" width="4" height="4" rx="0.8" stroke="currentColor" strokeWidth="1" />

      {/* Viewfinder & rangefinder windows */}
      <rect x="97" y="22.5" width="13" height="8" rx="1.4" stroke="currentColor" strokeWidth="1.15" />
      <rect x="100" y="24.5" width="7" height="4" rx="0.6" stroke="currentColor" strokeWidth="0.7" opacity="0.6" />
      <rect x="78" y="24" width="5.5" height="5" rx="0.8" stroke="currentColor" strokeWidth="1" />
      <circle cx="53" cy="26.5" r="2.2" stroke="currentColor" strokeWidth="1" />

      {/* Stitched Dark Leather Half-Case Body */}
      <path
        d="M24 34H126V72C126 76.4 122.4 80 118 80H32C27.6 80 24 76.4 24 72V34Z"
        stroke="currentColor"
        strokeWidth="1.6"
        fill="currentColor"
        fillOpacity="0.09"
      />
      {/* Saddle-stitch dashed trim inside leather half-case */}
      <path
        d="M28 38V71C28 73.8 30.2 76 33 76H117C119.8 76 122 73.8 122 71V38"
        stroke="currentColor"
        strokeWidth="0.85"
        strokeDasharray="2.8 2.4"
        opacity="0.78"
      />
      {/* Self-timer lever on left leather grip */}
      <rect x="39" y="47" width="12" height="20" rx="5.5" stroke="currentColor" strokeWidth="0.9" opacity="0.62" />
      <line x1="45" y1="51" x2="45" y2="62" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
      <circle cx="45" cy="61" r="2.1" stroke="currentColor" strokeWidth="1" />

      {/* Engraved Concentric Rangefinder Lens Barrel */}
      <circle cx="80" cy="56" r="21" stroke="currentColor" strokeWidth="1.65" fill="currentColor" fillOpacity="0.06" />
      <circle cx="80" cy="56" r="17.2" stroke="currentColor" strokeWidth="0.9" strokeDasharray="2 1.8" opacity="0.75" />
      <circle cx="80" cy="56" r="13.2" stroke="currentColor" strokeWidth="1.25" />
      <circle cx="80" cy="56" r="8.2" stroke="currentColor" strokeWidth="0.95" fill="currentColor" fillOpacity="0.1" />
      {/* Subtle lens glass reflection arc */}
      <path
        d="M75.5 51.5C77.5 49.8 80.5 49.5 83 50.8"
        stroke="currentColor"
        strokeWidth="1.15"
        strokeLinecap="round"
        opacity="0.75"
      />
      {/* Subtle camera strap lug */}
      <circle cx="22.5" cy="41" r="2.2" stroke="currentColor" strokeWidth="1.1" />
      <circle cx="127.5" cy="41" r="2.2" stroke="currentColor" strokeWidth="1.1" />
    </svg>
  );
}

/**
 * 2B. Embossed Oval Leather Seal Medallion (Zorki leather flap & antique book crest inspired)
 * Ideal for Sidebar footer crest, Tab 3 (Ôn tập) & Tab 4 (Games Lobby).
 */
export function VintageLeatherSealEmblem({
  label = 'CĂN 3',
  className = '',
}: OrnamentProps & { label?: string }) {
  return (
    <svg
      viewBox="0 0 116 44"
      fill="none"
      aria-hidden="true"
      className={`pointer-events-none select-none ${className}`}
      xmlns="http://www.w3.org/2000/svg"
    >
      {/* Outer horizontal bookplate/lens filigree lines */}
      <line x1="2" y1="22" x2="24" y2="22" stroke="currentColor" strokeWidth="0.85" opacity="0.65" />
      <line x1="92" y1="22" x2="114" y2="22" stroke="currentColor" strokeWidth="0.85" opacity="0.65" />
      <rect x="20" y="19.5" width="5" height="5" transform="rotate(45 22.5 22)" stroke="currentColor" strokeWidth="0.85" opacity="0.75" />
      <rect x="91" y="19.5" width="5" height="5" transform="rotate(45 93.5 22)" stroke="currentColor" strokeWidth="0.85" opacity="0.75" />

      {/* Embossed Oval Medallion Frame */}
      <ellipse cx="58" cy="22" rx="30" ry="17" stroke="currentColor" strokeWidth="1.3" fill="currentColor" fillOpacity="0.06" />
      <ellipse cx="58" cy="22" rx="25.5" ry="13" stroke="currentColor" strokeWidth="0.8" strokeDasharray="2.4 2" opacity="0.78" />
      {/* Tiny top & bottom gold pips */}
      <circle cx="58" cy="8.5" r="1.2" fill="currentColor" opacity="0.85" />
      <circle cx="58" cy="35.5" r="1.2" fill="currentColor" opacity="0.85" />

      <text
        x="58"
        y="25.2"
        textAnchor="middle"
        fill="currentColor"
        fontFamily="Lora, Georgia, serif"
        fontSize="10"
        fontWeight="700"
        letterSpacing="1.6"
      >
        {label}
      </text>
    </svg>
  );
}

/**
 * 2C. Minimalist Brass Camera Aperture / Focus-Scale Hairline Rule
 * Brings mechanical-camera precision to Analytics, Review, and Games framing.
 */
export function VintageLensScaleRule({ className = '' }: OrnamentProps) {
  return (
    <svg
      viewBox="0 0 240 16"
      fill="none"
      aria-hidden="true"
      className={`pointer-events-none select-none ${className}`}
      xmlns="http://www.w3.org/2000/svg"
    >
      <line x1="4" y1="10" x2="236" y2="10" stroke="currentColor" strokeWidth="0.8" opacity="0.55" />
      {/* Symmetrical optical tick marks */}
      {[20, 36, 52, 68, 84, 100, 120, 140, 156, 172, 188, 204, 220].map((x) => {
        const isCenter = x === 120;
        const isMajor = x === 52 || x === 84 || x === 156 || x === 188;
        const top = isCenter ? 2 : isMajor ? 4.5 : 6.5;
        return (
          <line
            key={x}
            x1={x}
            y1={top}
            x2={x}
            y2={10}
            stroke="currentColor"
            strokeWidth={isCenter ? '1.35' : isMajor ? '1' : '0.7'}
            opacity={isCenter ? '0.92' : isMajor ? '0.72' : '0.48'}
          />
        );
      })}
      {/* Center focus diamond pip */}
      <polygon points="120,12 123,15 120,16 117,15" fill="currentColor" opacity="0.85" />
    </svg>
  );
}

/**
 * 3A. Antique Leather-Bound Encyclopedia & Dictionary Book Spines Cluster
 * Inspired directly by Photo 3 (gold-foil raised bands, oval spine crests, leaning volumes).
 * Placed cleanly in Tab 5 (Kho từ) and Tab 2 (Học mới) headers.
 */
export function VintageBookSpinesCluster({ className = '' }: OrnamentProps) {
  return (
    <svg
      viewBox="0 0 148 82"
      fill="none"
      aria-hidden="true"
      className={`pointer-events-none select-none ${className}`}
      xmlns="http://www.w3.org/2000/svg"
    >
      {/* Wooden shelf baseline */}
      <line x1="4" y1="76" x2="144" y2="76" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" opacity="0.72" />
      <line x1="12" y1="79" x2="136" y2="79" stroke="currentColor" strokeWidth="0.65" opacity="0.4" />

      {/* Volume 1: Tall Britannica-style dictionary */}
      <g stroke="currentColor">
        <rect x="14" y="14" width="18" height="62" rx="1.8" strokeWidth="1.35" fill="currentColor" fillOpacity="0.08" />
        {/* Raised gold-foil spine bands */}
        <line x1="14" y1="22" x2="32" y2="22" strokeWidth="1.1" />
        <line x1="14" y1="25" x2="32" y2="25" strokeWidth="0.65" opacity="0.7" />
        <line x1="14" y1="54" x2="32" y2="54" strokeWidth="1.1" />
        <line x1="14" y1="68" x2="32" y2="68" strokeWidth="1.1" />
        {/* Oval spine medallion */}
        <ellipse cx="23" cy="39" rx="5" ry="6.8" strokeWidth="1" />
        <circle cx="23" cy="39" r="1.5" fill="currentColor" opacity="0.75" />
        {/* Tiny volume diamond */}
        <rect x="21.5" y="59.5" width="3" height="3" transform="rotate(45 23 61)" strokeWidth="0.8" />
      </g>

      {/* Volume 2: Classic Encyclopedia Volume */}
      <g stroke="currentColor">
        <rect x="34" y="18" width="20" height="58" rx="1.8" strokeWidth="1.35" fill="currentColor" fillOpacity="0.11" />
        <line x1="34" y1="25" x2="54" y2="25" strokeWidth="1.1" />
        <line x1="34" y1="36" x2="54" y2="36" strokeWidth="0.8" opacity="0.75" />
        <line x1="34" y1="60" x2="54" y2="60" strokeWidth="1.1" />
        <line x1="34" y1="69" x2="54" y2="69" strokeWidth="0.85" />
        {/* Embossed oval crest & inner stipple */}
        <ellipse cx="44" cy="48" rx="5.8" ry="7.4" strokeWidth="1.05" />
        <ellipse cx="44" cy="48" rx="3.4" ry="4.5" strokeWidth="0.65" strokeDasharray="1.5 1.3" opacity="0.78" />
        <line x1="39" y1="30.5" x2="49" y2="30.5" strokeWidth="0.9" opacity="0.75" />
      </g>

      {/* Volume 3: Slimmer lexicon tome */}
      <g stroke="currentColor">
        <rect x="56" y="24" width="15" height="52" rx="1.5" strokeWidth="1.25" fill="currentColor" fillOpacity="0.06" />
        <line x1="56" y1="31" x2="71" y2="31" strokeWidth="0.95" />
        <line x1="56" y1="44" x2="71" y2="44" strokeWidth="0.95" />
        <line x1="56" y1="57" x2="71" y2="57" strokeWidth="0.95" />
        <line x1="56" y1="68" x2="71" y2="68" strokeWidth="0.95" />
        <circle cx="63.5" cy="37.5" r="1.4" fill="currentColor" opacity="0.7" />
        <circle cx="63.5" cy="50.5" r="1.4" fill="currentColor" opacity="0.7" />
      </g>

      {/* Volume 4: Gently leaning antique hardcover volume (signature Photo 3 silhouette) */}
      <g transform="rotate(-14 96 74)" stroke="currentColor">
        <rect x="78" y="16" width="21" height="60" rx="2" strokeWidth="1.4" fill="currentColor" fillOpacity="0.1" />
        <line x1="78" y1="24" x2="99" y2="24" strokeWidth="1.15" />
        <line x1="78" y1="27" x2="99" y2="27" strokeWidth="0.65" opacity="0.7" />
        <line x1="78" y1="56" x2="99" y2="56" strokeWidth="1.15" />
        <line x1="78" y1="68" x2="99" y2="68" strokeWidth="1.05" />
        {/* Gilded oval crest */}
        <ellipse cx="88.5" cy="41" rx="6" ry="7.8" strokeWidth="1.1" />
        <circle cx="88.5" cy="41" r="2.2" strokeWidth="0.8" />
        <rect x="86.8" y="60.3" width="3.4" height="3.4" transform="rotate(45 88.5 62)" strokeWidth="0.85" />
      </g>

      {/* Horizontal stack of 2 small vintage pocket notebooks on the right */}
      <g stroke="currentColor">
        <rect x="106" y="63" width="32" height="13" rx="1.6" strokeWidth="1.25" fill="currentColor" fillOpacity="0.08" />
        <line x1="112" y1="63" x2="112" y2="76" strokeWidth="0.9" />
        <line x1="132" y1="63" x2="132" y2="76" strokeWidth="0.9" />
        <line x1="116" y1="69.5" x2="128" y2="69.5" strokeWidth="0.8" opacity="0.7" />

        <rect x="110" y="51" width="26" height="12" rx="1.5" strokeWidth="1.15" fill="currentColor" fillOpacity="0.05" />
        <line x1="115" y1="51" x2="115" y2="63" strokeWidth="0.85" />
        <line x1="131" y1="51" x2="131" y2="63" strokeWidth="0.85" />
        <circle cx="123" cy="57" r="1.4" fill="currentColor" opacity="0.7" />
      </g>
    </svg>
  );
}

/**
 * 3B. Compact Antique Gold-Foil Bookplate Horizontal Divider
 * Symmetrical double hairline + miniature spine diamonds for headers & cards.
 */
export function VintageBookplateDivider({ className = '' }: OrnamentProps) {
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none flex items-center gap-2 select-none ${className}`}
    >
      <span className="h-px flex-1 bg-gradient-to-r from-transparent via-current to-current opacity-45" />
      <span className="h-1 w-1 rotate-45 bg-current opacity-65" />
      <span className="h-2 w-2 rotate-45 border border-current opacity-85" />
      <span className="h-1 w-1 rotate-45 bg-current opacity-65" />
      <span className="h-px flex-1 bg-gradient-to-l from-transparent via-current to-current opacity-45" />
    </div>
  );
}
