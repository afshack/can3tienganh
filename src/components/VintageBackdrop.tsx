/**
 * Fixed Dark Walnut Tabletop Atmosphere Layer
 * 100% pure CSS + inline SVG (offline, zero external assets, pointer-events-none).
 * Provides:
 *  - Multi-frequency oiled walnut grain & plank joinery (via .vintage-wood-bg)
 *  - Warm honey-amber desk-lamp illumination & corner vignette
 *  - Subtle Antique Brass Corner Filigree Brackets (library bookplate corners)
 *  - Delicate low-opacity etched vintage study-desk props (vinyl arc, coffee ring,
 *    fountain pen & brass compass, mini cassette silhouette) tuned to never compete
 *    with cream headings or aged parchment cards.
 */

function BrassCornerFiligree({
  className,
}: {
  className: string;
}) {
  return (
    <svg
      viewBox="0 0 88 88"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      {/* Outer antique brass L-rail */}
      <path
        d="M4 68V18C4 10.268 10.268 4 18 4H68"
        stroke="currentColor"
        strokeWidth="1.25"
        strokeLinecap="round"
        opacity="0.72"
      />
      {/* Inner recessed hairline rule */}
      <path
        d="M11 56V21C11 15.477 15.477 11 21 11H56"
        stroke="currentColor"
        strokeWidth="0.8"
        strokeLinecap="round"
        opacity="0.45"
      />
      {/* Small vintage flourish & diamond rivet */}
      <path
        d="M4 30H11M30 4V11"
        stroke="currentColor"
        strokeWidth="0.9"
        opacity="0.55"
      />
      <rect
        x="15.5"
        y="15.5"
        width="5"
        height="5"
        transform="rotate(45 18 18)"
        stroke="currentColor"
        strokeWidth="0.95"
        opacity="0.65"
      />
      <circle cx="18" cy="18" r="1.2" fill="currentColor" opacity="0.78" />
      <circle cx="68" cy="4" r="1.4" fill="currentColor" opacity="0.55" />
      <circle cx="4" cy="68" r="1.4" fill="currentColor" opacity="0.55" />
    </svg>
  );
}

export function VintageBackdrop() {
  return (
    <div
      className="vintage-wood-bg liquid-ambient-bg overflow-hidden"
      aria-hidden="true"
    >
      {/* Subtle warm desk-lamp honey light pool (above-center) */}
      <div className="vintage-lamp-glow" />

      {/* Subtle plank seam sheen */}
      <div className="vintage-wood-planks" />

      {/* Workspace Framing Layer: aligns neatly beside the desktop sidebar */}
      <div className="pointer-events-none fixed inset-0 lg:left-60">
        {/* 4 Antique Brass Corner Filigree Brackets */}
        <BrassCornerFiligree className="absolute top-[64px] left-2.5 h-11 w-11 text-[#D8A86C]/32 sm:top-[72px] sm:left-4 sm:h-14 sm:w-14 lg:top-[76px] lg:left-5 lg:h-[68px] lg:w-[68px] lg:text-[#D8A86C]/36" />
        <BrassCornerFiligree className="absolute top-[64px] right-2.5 h-11 w-11 -scale-x-100 text-[#D8A86C]/32 sm:top-[72px] sm:right-4 sm:h-14 sm:w-14 lg:top-[76px] lg:right-5 lg:h-[68px] lg:w-[68px] lg:text-[#D8A86C]/36" />
        <BrassCornerFiligree className="absolute bottom-[74px] left-2.5 h-11 w-11 -scale-y-100 text-[#D8A86C]/30 sm:bottom-[78px] sm:left-4 sm:h-14 sm:w-14 lg:bottom-5 lg:left-5 lg:h-[68px] lg:w-[68px] lg:text-[#D8A86C]/34" />
        <BrassCornerFiligree className="absolute right-2.5 bottom-[74px] h-11 w-11 -scale-x-100 -scale-y-100 text-[#D8A86C]/30 sm:right-4 sm:bottom-[78px] sm:h-14 sm:w-14 lg:right-5 lg:bottom-5 lg:h-[68px] lg:w-[68px] lg:text-[#D8A86C]/34" />

        {/* Subtle etched desk-edge brass hairline frame on desktop */}
        <div className="hidden lg:block absolute inset-x-14 top-[79px] h-px bg-gradient-to-r from-transparent via-[#C8975C]/18 to-transparent" />
        <div className="hidden lg:block absolute inset-x-14 bottom-[23px] h-px bg-gradient-to-r from-transparent via-[#C8975C]/18 to-transparent" />

        {/* Prop 1 (Top-Right): Etched Classical Guitar Rosette & Flowing Sheet Music Staff */}
        <svg
          viewBox="0 0 280 240"
          fill="none"
          className="absolute -top-6 -right-10 h-44 w-52 text-[#DFB278]/[0.075] sm:h-56 sm:w-64 lg:top-8 lg:-right-6 lg:h-[260px] lg:w-[300px] lg:text-[#DFB278]/[0.105]"
        >
          {/* Flowing 5-line aged sheet music staves */}
          <g stroke="currentColor" strokeWidth="0.9" opacity="0.72">
            <path d="M10 92C68 72 118 112 178 96C218 85 246 66 276 70" />
            <path d="M10 100C68 80 118 120 178 104C218 93 246 74 276 78" />
            <path d="M10 108C68 88 118 128 178 112C218 101 246 82 276 86" />
            <path d="M10 116C68 96 118 136 178 120C218 109 246 90 276 94" />
            <path d="M10 124C68 104 118 144 178 128C218 117 246 98 276 102" />
          </g>
          {/* Beamed eighth notes along upper staff */}
          <ellipse cx="64" cy="106" rx="4.2" ry="3" transform="rotate(-18 64 106)" fill="currentColor" opacity="0.75" />
          <ellipse cx="84" cy="100" rx="4.2" ry="3" transform="rotate(-18 84 100)" fill="currentColor" opacity="0.75" />
          <path d="M67.8 104.8V82L87.8 76V98.8" stroke="currentColor" strokeWidth="1.5" opacity="0.75" />
          <path d="M67.8 87.5L87.8 81.5" stroke="currentColor" strokeWidth="1.6" opacity="0.7" />
          {/* Classical guitar ornate concentric soundhole rosette & bridge strings */}
          <circle cx="204" cy="112" r="54" stroke="currentColor" strokeWidth="1.35" />
          <circle cx="204" cy="112" r="46" stroke="currentColor" strokeWidth="0.85" strokeDasharray="3.5 3.5" />
          <circle cx="204" cy="112" r="39" stroke="currentColor" strokeWidth="1.15" />
          <circle cx="204" cy="112" r="31" stroke="currentColor" strokeWidth="0.75" strokeDasharray="2 3" />
          {/* 6 fine acoustic strings sweeping diagonally across rosette */}
          <g stroke="currentColor" strokeWidth="0.75" opacity="0.7">
            <line x1="258" y1="16" x2="152" y2="210" />
            <line x1="263" y1="19" x2="157" y2="213" />
            <line x1="268" y1="22" x2="162" y2="216" />
            <line x1="273" y1="25" x2="167" y2="219" />
            <line x1="278" y1="28" x2="172" y2="222" />
            <line x1="283" y1="31" x2="177" y2="225" />
          </g>
        </svg>

        {/* Prop 2 (Bottom-Left): Subtle Espresso Cup Ring & Antique Library Book Spines */}
        <svg
          viewBox="0 0 250 220"
          fill="none"
          className="absolute bottom-[68px] -left-8 h-40 w-44 text-[#DFB278]/[0.075] sm:h-48 sm:w-52 lg:bottom-4 lg:left-2 lg:h-60 lg:w-64 lg:text-[#DFB278]/[0.10]"
        >
          {/* Organic double coffee cup ring */}
          <circle
            cx="72"
            cy="148"
            r="52"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeDasharray="188 14 74 18"
            opacity="0.7"
          />
          <circle
            cx="74"
            cy="146"
            r="47"
            stroke="currentColor"
            strokeWidth="0.85"
            strokeDasharray="106 24 92 22"
            opacity="0.52"
          />
          {/* Subtle antique leather-bound library book spines silhouette (desktop emphasis) */}
          <g className="hidden lg:inline" stroke="currentColor" opacity="0.88">
            <line x1="126" y1="192" x2="236" y2="192" strokeWidth="1.4" />
            <rect x="134" y="102" width="22" height="90" rx="2" strokeWidth="1.25" />
            <line x1="134" y1="116" x2="156" y2="116" strokeWidth="1" />
            <line x1="134" y1="172" x2="156" y2="172" strokeWidth="1" />
            <ellipse cx="145" cy="144" rx="6.5" ry="9" strokeWidth="1" />
            <rect x="160" y="112" width="24" height="80" rx="2" strokeWidth="1.25" />
            <line x1="160" y1="125" x2="184" y2="125" strokeWidth="1" />
            <line x1="160" y1="176" x2="184" y2="176" strokeWidth="1" />
            <ellipse cx="172" cy="150" rx="7" ry="9.5" strokeWidth="1" />
            <g transform="rotate(-12 204 190)">
              <rect x="190" y="108" width="24" height="84" rx="2" strokeWidth="1.25" />
              <line x1="190" y1="121" x2="214" y2="121" strokeWidth="1" />
              <line x1="190" y1="174" x2="214" y2="174" strokeWidth="1" />
              <ellipse cx="202" cy="147" rx="7" ry="9.2" strokeWidth="1" />
            </g>
          </g>
        </svg>

        {/* Prop 3 (Bottom-Right, Desktop Wide): Etched Vintage Rangefinder Film Camera */}
        <svg
          viewBox="0 0 220 150"
          fill="none"
          className="hidden xl:block absolute right-6 bottom-6 h-36 w-52 text-[#DFB278]/[0.095]"
        >
          {/* Top metal deck & knurled dials */}
          <path
            d="M36 42C36 37 40 33 45 33H175C180 33 184 37 184 42V56H36V42Z"
            stroke="currentColor"
            strokeWidth="1.4"
          />
          <rect x="46" y="21" width="22" height="12" rx="2" stroke="currentColor" strokeWidth="1.3" />
          <rect x="96" y="24" width="18" height="9" rx="1.8" stroke="currentColor" strokeWidth="1.2" />
          <rect x="150" y="22" width="20" height="11" rx="2" stroke="currentColor" strokeWidth="1.25" />
          <rect x="148" y="40" width="20" height="11" rx="1.5" stroke="currentColor" strokeWidth="1.15" />
          {/* Stitched leather camera half-case body */}
          <path
            d="M30 56H190V116C190 123 184 129 177 129H43C36 129 30 123 30 116V56Z"
            stroke="currentColor"
            strokeWidth="1.5"
          />
          <path
            d="M37 62V114C37 118.4 40.6 122 45 122H175C179.4 122 183 118.4 183 114V62"
            stroke="currentColor"
            strokeWidth="0.95"
            strokeDasharray="4 3.5"
            opacity="0.78"
          />
          {/* Engraved rangefinder lens barrel */}
          <circle cx="116" cy="91" r="32" stroke="currentColor" strokeWidth="1.55" />
          <circle cx="116" cy="91" r="26" stroke="currentColor" strokeWidth="0.95" strokeDasharray="3 2.5" />
          <circle cx="116" cy="91" r="19" stroke="currentColor" strokeWidth="1.2" />
          <circle cx="116" cy="91" r="11" stroke="currentColor" strokeWidth="0.95" />
          {/* Left grip self-timer */}
          <rect x="52" y="76" width="16" height="28" rx="7" stroke="currentColor" strokeWidth="1" opacity="0.7" />
          <line x1="60" y1="82" x2="60" y2="96" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" />
        </svg>
      </div>
    </div>
  );
}
