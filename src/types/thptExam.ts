export type ThptExamAnswerOption = 'A' | 'B' | 'C' | 'D';

export type ThptExamPassageType = 'advertisement' | 'leaflet' | 'gap_clause';

export interface ThptExamVocabRef {
  stt?: number;
  term: string;
  level?: string;
  note?: string;
}

export interface ThptExamQuestion {
  number: number;
  options: Record<ThptExamAnswerOption, string>;
  answer: ThptExamAnswerOption;
  trapType: string;
  explanation: string;
  vocabRefs?: ThptExamVocabRef[];
}

export interface ThptExamPassage {
  id: string;
  type: ThptExamPassageType;
  title: string;
  subtitle?: string;
  content: string;
  questions: ThptExamQuestion[];
}

export interface ThptExamSet {
  id: string;
  title: string;
  level: string;
  description?: string;
  createdAt?: string;
  passages: ThptExamPassage[];
}

export interface ThptExamRecord {
  examId: string;
  attempts: number;
  bestCorrect: number;
  totalQuestions: number;
  bestScore10: number;
  bestDurationSec: number;
  lastPlayedAt: string;
  wrongQuestionNumbers: number[];
}
