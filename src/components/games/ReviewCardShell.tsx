import type { ReactNode } from 'react';
import { BrassBinderClip } from '../CozyIllustrations';
import { PixelCatMascot } from '../PixelStudyArt';

interface ReviewCardShellProps {
  /** Tilted double-bordered brick-red CEFR stamp (e.g. "B1", "B2", "C1"). Pass null to omit. */
  cefr?: string | null;
  /** Instruction / prompt label next to the CEFR stamp */
  promptLabel?: ReactNode;
  /** Optional main heading/target display below promptLabel */
  headline?: ReactNode;
  /** Optional subtle right-aligned format badge (e.g., "G4 · Bậc 1") */
  metaRight?: ReactNode;
  /** Optional cassette audio control row */
  audioSlot?: ReactNode;
  /** Optional cat mascot sparkle trigger */
  catSparkle?: boolean;
  /** Optional extra classes on the main parchment card */
  cardClassName?: string;
  children: ReactNode;
}

/**
 * Universal Vintage Analog Lo-fi Study card shell shared across all 9 Review formats (G1–G9).
 * Renders stacked index-card layers, antique brass binder clip (top-left),
 * original cream-caramel cat mascot with glasses, headphones & pencil (top-right, NO headband),
 * tilted brick-red CEFR ink stamp, and aged stitched parchment interior.
 */
export function ReviewCardShell({
  cefr,
  promptLabel,
  headline,
  metaRight,
  audioSlot,
  catSparkle = false,
  cardClassName = '',
  children,
}: ReviewCardShellProps) {
  return (
    <div className="vintage-review-shell">
      {/* Stacked library index-card backing layers */}
      <div aria-hidden="true" className="vintage-review-layer-2" />
      <div aria-hidden="true" className="vintage-review-layer-1" />

      {/* Top-left Antique Brass Binder Clip clamped over paper stack */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-2 left-3 z-20 sm:left-5"
      >
        <BrassBinderClip className="h-[52px] w-[49px] drop-shadow-[0_4px_6px_rgba(12,5,2,0.42)] sm:h-[58px] sm:w-[54px]" />
      </div>

      {/* Top-right Calico Pixel Cat Mascot */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-9 right-2 z-20 sm:-top-11 sm:right-4"
      >
        <PixelCatMascot
          variant="cheer"
          size={78}
          className="drop-shadow-[0_4px_0_rgba(26,14,8,0.55)] sm:scale-110"
        />
      </div>

      {/* Main Aged Parchment Card */}
      <div
        className={`vintage-review-card-main px-4 pt-8 pb-4 sm:px-6 sm:pt-9 sm:pb-6 ${cardClassName}`}
      >
        <div className="relative z-[2] space-y-3.5 sm:space-y-4">
          {/* Universal Card Header: Tilted CEFR Stamp + Prompt + Meta */}
          {(cefr || promptLabel || headline || metaRight) && (
            <div className="flex items-start gap-3">
              {cefr && (
                <span
                  aria-label={`Trình độ ${cefr}`}
                  className="vintage-cefr-stamp mt-0.5 shrink-0 text-base leading-tight sm:text-lg"
                >
                  {cefr}
                </span>
              )}

              <div className="min-w-0 flex-1 pr-10 sm:pr-14">
                {(promptLabel || metaRight) && (
                  <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
                    {promptLabel && (
                      <div className="text-[12px] font-semibold leading-snug text-[#634329] sm:text-[13px]">
                        {promptLabel}
                      </div>
                    )}
                    {metaRight && (
                      <span className="font-mono text-[10.5px] font-bold tracking-wide text-[#8A6138] whitespace-nowrap">
                        {metaRight}
                      </span>
                    )}
                  </div>
                )}

                {headline && <div className="mt-1">{headline}</div>}
              </div>
            </div>
          )}

          {/* Optional Cassette Audio Cluster */}
          {audioSlot && <div className="pt-0.5">{audioSlot}</div>}

          {/* Format-Specific Interactive Content */}
          <div>{children}</div>
        </div>
      </div>
    </div>
  );
}
