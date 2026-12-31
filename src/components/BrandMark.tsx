interface BrandMarkProps {
  size?: 'sm' | 'md' | 'lg';
}

export function BrandMark({ size = 'md' }: BrandMarkProps) {
  const dimensions =
    size === 'sm' ? 'h-8 w-8' : size === 'lg' ? 'h-11 w-11' : 'h-9 w-9';

  return (
    <div
      className={`${dimensions} relative flex shrink-0 items-center justify-center rounded-lg border border-[#C69354] bg-gradient-to-b from-[#6B3E1E] via-[#4E2B14] to-[#341B0B] text-[#F5E1BE] shadow-[inset_0_1px_0_rgba(255,224,174,0.42),0_2px_6px_rgba(0,0,0,0.5)]`}
      aria-hidden="true"
    >
      <span className="pointer-events-none absolute inset-[2px] rounded-[6px] border border-[#D4A262]/45" />
      <svg
        viewBox="0 0 36 36"
        className="relative z-10 h-5 w-5"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        {/* Stylized radical sign √ */}
        <path
          d="M5.5 20.5L9.5 20.5L13.1 27.8L17.9 9.8H30.5"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Crisp numeral 3 inside radical */}
        <path
          d="M21 15.2H27.4L23.9 19.3C26.1 19.3 27.7 20.7 27.7 22.7C27.7 24.9 25.9 26.3 23.6 26.3C22 26.3 20.7 25.6 19.9 24.5"
          stroke="currentColor"
          strokeWidth="2.3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}

/**
 * Carved Antique Bronze & Walnut Nameplate ("√3 Căn 3 Study")
 * Pure CSS & inline SVG matching the vintage header plaque.
 */
export function VintageBrandPlaque({ compact = false }: { compact?: boolean }) {
  return (
    <div className="inline-flex min-w-0 shrink-0 items-center">
      {/* Left Carved Bronze √3 Crest */}
      <div
        className={`relative z-10 flex shrink-0 items-center justify-center rounded-lg border border-[#C69354] bg-gradient-to-b from-[#734321] via-[#532E15] to-[#361C0C] text-[#F5E1BE] shadow-[inset_0_1px_0_rgba(255,226,178,0.45),0_2px_6px_rgba(0,0,0,0.55)] ${
          compact ? 'h-8 w-8' : 'h-9 w-9'
        }`}
        aria-hidden="true"
      >
        <span className="pointer-events-none absolute inset-[2px] rounded-[5px] border border-[#D9A96A]/45" />
        <svg
          viewBox="0 0 36 36"
          className={compact ? 'relative z-10 h-5 w-5' : 'relative z-10 h-5.5 w-5.5'}
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <path
            d="M5.5 20.5L9.5 20.5L13.1 27.8L17.9 9.8H30.5"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M21 15.2H27.4L23.9 19.3C26.1 19.3 27.7 20.7 27.7 22.7C27.7 24.9 25.9 26.3 23.6 26.3C22 26.3 20.7 25.6 19.9 24.5"
            stroke="currentColor"
            strokeWidth="2.3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>

      {/* Engraved Double-Border Brass Plaque */}
      <div
        className={`relative -ml-1.5 flex items-center rounded-r-lg border border-l-0 border-[#B8874B] bg-gradient-to-b from-[#3A2315] to-[#27160D] shadow-[inset_0_1px_0_rgba(244,206,150,0.22),0_2px_6px_rgba(0,0,0,0.48)] ${
          compact ? 'h-[28px] pl-3 pr-2.5' : 'h-[32px] pl-3.5 pr-3'
        }`}
      >
        <span className="pointer-events-none absolute inset-[2.5px] left-1 rounded-r-[5px] border border-l-0 border-[#9B6E3B]/55" />
        <span
          className={`font-vintage relative z-10 font-bold tracking-tight whitespace-nowrap text-[#F3E2C7] drop-shadow-[0_1px_1px_rgba(0,0,0,0.65)] ${
            compact ? 'text-[13.5px]' : 'text-[15px]'
          }`}
        >
          Căn 3 Study
        </span>
      </div>
    </div>
  );
}

/**
 * Vintage Brass Studio Headphones Inline SVG (replaces generic speaker icon)
 */
export function VintageHeadphonesIcon({
  enabled,
  className = 'h-5 w-5',
}: {
  enabled: boolean;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 28 28"
      className={className}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      {/* Outer vintage steel headband arch */}
      <path
        d="M5.5 16V13.5C5.5 8.8 9.3 5 14 5C18.7 5 22.5 8.8 22.5 13.5V16"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
      {/* Inner padded headband rim */}
      <path
        d="M8.2 12.8C8.8 9.8 11.1 7.8 14 7.8C16.9 7.8 19.2 9.8 19.8 12.8"
        stroke="currentColor"
        strokeOpacity="0.5"
        strokeWidth="1.2"
        strokeLinecap="round"
      />
      {/* Left leather earcup */}
      <rect
        x="4"
        y="14.5"
        width="4.4"
        height="8"
        rx="2.1"
        fill="currentColor"
        fillOpacity={enabled ? '0.26' : '0.1'}
        stroke="currentColor"
        strokeWidth="1.8"
      />
      {/* Right leather earcup */}
      <rect
        x="19.6"
        y="14.5"
        width="4.4"
        height="8"
        rx="2.1"
        fill="currentColor"
        fillOpacity={enabled ? '0.26' : '0.1'}
        stroke="currentColor"
        strokeWidth="1.8"
      />
      {/* Earcup brass hinge studs */}
      <circle cx="6.2" cy="18.5" r="0.9" fill="currentColor" />
      <circle cx="21.8" cy="18.5" r="0.9" fill="currentColor" />
      {/* Diagonal muted slash when sound is disabled */}
      {!enabled && (
        <path
          d="M5 23L23 5"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        />
      )}
    </svg>
  );
}
