import { useCallback, useEffect, useRef, useState } from 'react';
import { Snail, Volume2 } from 'lucide-react';
import type { VoiceAccent } from '../../types';
import { speakEnglish, stopSpeaking } from '../../utils/sound';

interface AudioControlsProps {
  text: string;
  accent: VoiceAccent;
  autoPlay?: boolean;
  /** Unique identifier for the current card/question so autoPlay fires once per card */
  autoPlayKey?: string;
  showEqualizer?: boolean;
  disableShortcuts?: boolean;
  compact?: boolean;
  variant?: 'default' | 'paper' | 'cassette';
  onUsedSlowAudio?: () => void;
}

export function AudioControls({
  text,
  accent,
  autoPlay = false,
  autoPlayKey,
  showEqualizer = false,
  disableShortcuts = false,
  compact = false,
  variant = 'default',
  onUsedSlowAudio,
}: AudioControlsProps) {
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [activeRate, setActiveRate] = useState<1.0 | 0.75 | null>(null);
  const onUsedSlowAudioRef = useRef(onUsedSlowAudio);
  const lastAutoPlayedRef = useRef<string | null>(null);
  const speakRef = useRef<(rate: 1.0 | 0.75) => void>(() => {});

  useEffect(() => {
    onUsedSlowAudioRef.current = onUsedSlowAudio;
  }, [onUsedSlowAudio]);

  const handleSpeak = useCallback(
    (rate: 1.0 | 0.75) => {
      if (rate === 0.75) {
        onUsedSlowAudioRef.current?.();
      }
      setActiveRate(rate);
      speakEnglish(text, {
        accent,
        rate,
        onStart: () => setIsSpeaking(true),
        onEnd: () => {
          setIsSpeaking(false);
          setActiveRate(null);
        },
      });
    },
    [accent, text],
  );

  useEffect(() => {
    speakRef.current = handleSpeak;
  }, [handleSpeak]);

  const effectiveAutoPlayKey =
    autoPlay && text.trim() ? (autoPlayKey ?? `${text}__${accent}`) : null;

  useEffect(() => {
    if (!effectiveAutoPlayKey) return;
    if (lastAutoPlayedRef.current === effectiveAutoPlayKey) return;
    lastAutoPlayedRef.current = effectiveAutoPlayKey;

    let fired = false;
    const timer = window.setTimeout(() => {
      fired = true;
      speakRef.current(1.0);
    }, 120);
    return () => {
      window.clearTimeout(timer);
      if (!fired && lastAutoPlayedRef.current === effectiveAutoPlayKey) {
        lastAutoPlayedRef.current = null;
      }
    };
  }, [effectiveAutoPlayKey]);

  useEffect(() => {
    return () => {
      stopSpeaking();
    };
  }, []);

  useEffect(() => {
    if (disableShortcuts) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const isTyping =
        e.isComposing ||
        (!!target &&
          (target.tagName === 'INPUT' ||
            target.tagName === 'TEXTAREA' ||
            target.tagName === 'SELECT' ||
            target.isContentEditable));
      if (isTyping) return;

      const key = e.key.toLowerCase();
      if (key === 'r') {
        e.preventDefault();
        handleSpeak(1.0);
      } else if (key === 's') {
        e.preventDefault();
        handleSpeak(0.75);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [disableShortcuts, handleSpeak]);

  const isCassette = variant === 'cassette';

  return (
    <div className="flex flex-wrap items-center gap-2">
      {showEqualizer && (
        <div
          aria-hidden="true"
          className={`flex h-9 items-end gap-1 rounded-[10px] border border-[#C9B18C] bg-[#F4E7CF] px-2.5 py-2 shadow-[inset_0_1.5px_3px_rgba(84,52,22,0.12)] ${
            isSpeaking ? 'eq-active' : ''
          }`}
        >
          {[1, 2, 3, 4, 5].map((bar) => (
            <span
              key={bar}
              className={`eq-bar-${bar} block w-1 rounded-full transition-colors ${
                isSpeaking
                  ? 'h-full bg-[#B24C2B]'
                  : 'h-1.5 bg-[#B89A72]'
              }`}
            />
          ))}
        </div>
      )}

      <button
        type="button"
        onClick={() => handleSpeak(1.0)}
        title="Nghe phát âm chuẩn 1.0x (phím tắt R)"
        className={`inline-flex items-center gap-1.5 font-bold whitespace-nowrap transition-all active:scale-95 ${
          compact ? 'px-2.5 py-1.5 text-xs' : 'px-3 py-1.5 text-xs sm:text-[13px]'
        } ${
          isSpeaking && activeRate === 1.0
            ? isCassette
              ? 'vintage-btn-sienna'
              : 'vintage-amber-btn rounded-xl border border-[#D99652] text-[#FFF6E5]'
            : isCassette
              ? 'vintage-btn-paper'
              : variant === 'paper'
                ? 'cozy-btn-paper rounded-xl'
                : 'rounded-lg border border-[#C9AA7F] bg-[#EFE3CB] text-[#2C1A0E] hover:bg-[#E5D3B3]'
        }`}
      >
        <Volume2 className="h-3.5 w-3.5 shrink-0" />
        <span>1.0x</span>
        <kbd
          className={`ml-0.5 inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-[4px] px-1 font-mono text-[10px] leading-none font-bold ${
            (variant === 'paper' || isCassette) && !(isSpeaking && activeRate === 1.0)
              ? 'border border-[#C9B08C] bg-[#EFE1C6] text-[#5C3D22] shadow-[inset_0_1px_0_rgba(255,255,255,0.75)]'
              : 'border border-current/25 opacity-85'
          }`}
        >
          R
        </kbd>
      </button>

      <button
        type="button"
        onClick={() => handleSpeak(0.75)}
        title="Nghe chậm 0.75x (phím tắt S — khóa mức Easy)"
        className={`inline-flex items-center gap-1.5 font-bold whitespace-nowrap transition-all active:scale-95 ${
          compact ? 'px-2.5 py-1.5 text-xs' : 'px-3 py-1.5 text-xs sm:text-[13px]'
        } ${
          isSpeaking && activeRate === 0.75
            ? isCassette
              ? 'vintage-btn-sienna'
              : 'vintage-amber-btn rounded-xl border border-[#D99652] text-[#FFF6E5]'
            : isCassette
              ? 'vintage-btn-paper'
              : variant === 'paper'
                ? 'cozy-btn-paper rounded-xl'
                : 'rounded-lg border border-[#C9AA7F] bg-[#EFE3CB] text-[#2C1A0E] hover:bg-[#E5D3B3]'
        }`}
      >
        <Snail className="h-3.5 w-3.5 shrink-0" />
        <span>0.75x</span>
        <kbd
          className={`ml-0.5 inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-[4px] px-1 font-mono text-[10px] leading-none font-bold ${
            (variant === 'paper' || isCassette) && !(isSpeaking && activeRate === 0.75)
              ? 'border border-[#C9B08C] bg-[#EFE1C6] text-[#5C3D22] shadow-[inset_0_1px_0_rgba(255,255,255,0.75)]'
              : 'border border-current/25 opacity-85'
          }`}
        >
          S
        </kbd>
      </button>

      <span
        className={
          isCassette
            ? 'inline-flex h-[30px] items-center justify-center rounded-full border border-[#C9B18C] bg-[#F7ECDA] px-2.5 font-mono text-[11px] font-bold tracking-wide text-[#5B3D24] shadow-[inset_0_1px_0_rgba(255,255,255,0.8)]'
            : 'font-mono text-[11px] font-bold tracking-wide text-[#7A573B]'
        }
      >
        {accent === 'en-GB' ? 'UK' : 'US'}
      </span>
    </div>
  );
}
