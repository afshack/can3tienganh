import { KEY_PREPOSITIONS } from '../../engine/grader';
import type { LexicalGroup } from '../../types';

interface TermHighlightProps {
  term: string;
  group?: LexicalGroup;
  className?: string;
}

/**
 * Renders an English term/collocation completely intact (never splitting phrases)
 * while subtly emphasizing key prepositions/particles and the leading verb/headword.
 */
export function TermHighlight({
  term,
  group,
  className = '',
}: TermHighlightProps) {
  const words = term.trim().split(/(\s+)/);
  const nonSpaceCount = words.filter((w) => w.trim().length > 0).length;
  let wordIndex = 0;

  return (
    <span className={`inline-flex flex-wrap items-baseline ${className}`}>
      {words.map((token, idx) => {
        if (/^\s+$/.test(token)) {
          return (
            <span key={idx} className="whitespace-pre">
              {token}
            </span>
          );
        }

        const clean = token.toLowerCase().replace(/^[^a-z]+|[^a-z]+$/g, '');
        const currentWordIndex = wordIndex;
        wordIndex++;

        const isKeyPrep =
          nonSpaceCount > 1 && KEY_PREPOSITIONS.has(clean);
        const isLeadVerbOrHead =
          nonSpaceCount > 1 &&
          currentWordIndex === 0 &&
          (group === 'PHRASAL_VERB' || group === 'COLLOCATION' || group === 'IDIOM');

        if (isKeyPrep) {
          return (
            <span
              key={idx}
              className="font-bold text-[#9E4F19] underline decoration-[#C77A34]/75 decoration-2 underline-offset-4"
            >
              {token}
            </span>
          );
        }

        if (isLeadVerbOrHead) {
          return (
            <span
              key={idx}
              className="font-extrabold text-[#2C1A0E]"
            >
              {token}
            </span>
          );
        }

        return <span key={idx}>{token}</span>;
      })}
    </span>
  );
}
