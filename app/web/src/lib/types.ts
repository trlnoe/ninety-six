export type WordState = "new" | "seen" | "recognised" | "recalled" | "used";

export interface WordItem {
  id: string;
  lemma: string;
  pos: string;
  inflections: string[];
  level: "L1" | "L2" | "L3";
  ipa: string;
  phonemes: string[];
  stress: number[];
  syllables: number;
  gloss_vi: string;
  example: string | null;
  natural_example?: string | null;
  /** Vietnamese translation of natural_example (authored lessons only). */
  example_vi?: string | null;
  /** Usage tip, register warning, pronunciation note (authored lessons only). */
  note_vi?: string | null;
  /** Offensive word taught for recognition only: never a speaking target. */
  dialogue_exempt?: boolean;
  chunks: string[];
  flags: string[];
  reviewed: boolean;
}

/** One row of word_map.json. */
export interface MapWord {
  id: string;
  lemma: string;
  pos: string;
  unit: string;
  level: UnitBundle["level"];
  ipa: string;
  gloss_vi: string;
  inflections: string[];
  example: string | null;
  flags: string[];
  /** Vietnamese of the Model Sentence (authored lessons only). */
  example_vi?: string;
  /** Other right wordings of the Model Sentence, besides the sentence itself. */
  accepted?: string[];
}

export interface DrillItem {
  type:
    | "shadowing"
    | "cue_to_sentence"
    | "rapid_qa"
    | "picture_describe"
    | "taboo"
    | "retell"
    | "four_three_two"
    | "roleplay"
    | "minimal_pair";
  prompt: string;
  target_ids: string[];
  answer?: string;
  accept?: string[];
  time_limit_s?: number;
}

export interface ResourceItem {
  url: string;
  title: string;
  kind: "article" | "video" | "podcast" | "search" | "pronunciation";
  source: string;
  duration_s?: number;
  coverage?: { L1: number; L2: number; L3: number };
  target_hits?: string[];
  checked_at?: string;
  note?: string;
  /** What the learner should do with this resource. */
  task_vi?: string;
  targets?: string[];
  isCustom?: boolean;
}

export interface UnitBundle {
  id: string;
  level: "L1" | "L2" | "L3";
  theme: string;
  title_en: string;
  title_vi: string;
  words: string[];
  chunks: string[];
  model_sentences: string[];
  model_sentences_vi?: string[];
  reading_passage?: {
    title: string;
    text: string;
    summary_vi: string;
  };
  conversations?: Conversation[];
  /** True when a human/AI-written lesson exists; false for draft units. */
  authored?: boolean;
  intro_vi?: string;
  theme_title_vi?: string;
  missions?: Mission[];
  extra_vocab?: Record<string, string>;
  speaking_task: string;
  reviewed: boolean;
  word_details: WordItem[];
  drills: DrillItem[];
  resources: ResourceItem[];
}

export interface DialogueLine {
  speaker: string;
  text: string;
  vi?: string;
}

export interface Conversation {
  title: string;
  title_en?: string;
  situation_vi?: string;
  lines: DialogueLine[];
}

export interface Mission {
  prompt_vi: string;
  prompt_en: string;
  targets: string[];
  sample: string;
}

/** What the learner has to spend in the Games and the Shop. */
export interface Money {
  coins: number;
  diamonds: number;
}

export interface GameSettings {
  /** Mix a few New Words into each Stage. */
  newWords: boolean;
  /** Background music in the Games; missing in files from before it existed means on. */
  music?: boolean;
}

export interface LearnerStats {
  xp: number;
  /** Consecutive days with any practice, ending today or yesterday. */
  streak: number;
  lastDay: string | null;
}

export interface UnitSummary {
  id: string;
  level: "L1" | "L2" | "L3";
  theme: string;
  title_en: string;
  title_vi: string;
  theme_title_vi?: string | null;
  authored?: boolean;
  /** Characters and proper nouns the lesson declares (authored lessons only). */
  names?: string[];
  word_count: number;
  drill_count: number;
  resource_count: number;
  word_ids: string[];
}

export interface WordProgress {
  id: string;
  state: WordState;
  spokenDays: string[]; // YYYY-MM-DD dates (GMT+7) when produced in speech
  lastPracticedAt: string;
  fsrsCard?: unknown;
}

export interface RecordingEntry {
  id: string;
  unitId: string;
  label: string;
  createdAt: string;
  transcript: string;
  matchedWordIds: string[];
  blob: Blob;
}

export interface UnitProgress {
  unitId: string;
  currentStep: number;
  completedSteps: number[];
  updatedAt: string;
}
