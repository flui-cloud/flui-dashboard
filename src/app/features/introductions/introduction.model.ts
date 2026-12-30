export type IntroSection =
  'workspaces' | 'operators' | 'agents' | 'applications' | 'data' | 'clusters';

export type IntroTone = 'good' | 'fault' | 'quiet' | 'accent';

export interface IntroNote {
  readonly title: string;
  /** Pieces of one sentence; the strong ones are names of other sections. */
  readonly text: readonly (string | { readonly strong: string })[];
}

export interface IntroStep {
  readonly title: string;
  readonly text: string;
}

export interface IntroRow {
  readonly icon: string;
  readonly tone?: IntroTone;
  readonly text: string;
  readonly look?: 'strong' | 'link' | 'code';
  readonly note?: string;
  readonly noteTone?: 'good';
  readonly button?: string;
}

/** What is drawn above the picture while a step is told. White is for what reaches a person. */
export type IntroPanel = { readonly paper?: boolean; readonly label?: string } & (
  | {
      readonly kind: 'sizes';
      readonly sizes: readonly { name: string; memory: string; cpu: string }[];
      readonly picked: number;
    }
  | {
      readonly kind: 'talk';
      readonly who: string;
      readonly said: string;
      readonly question: string;
      readonly code: string;
      readonly answered: string;
    }
  | { readonly kind: 'news'; readonly title: string; readonly note: string }
  | {
      readonly kind: 'scope';
      readonly names: readonly { name: string; on: boolean }[];
      readonly then: string;
      readonly chips: readonly { icon: string; text: string }[];
    }
  | { readonly kind: 'progress'; readonly items: readonly IntroRow[] }
  | {
      readonly kind: 'decision';
      readonly title: string;
      readonly note: string;
      readonly buttons: readonly string[];
      readonly result: string;
    }
  | {
      readonly kind: 'levels';
      readonly levels: readonly string[];
      /** `of`: how many of the levels this one offers, when not all. */
      readonly rows: readonly { name: string; at: number; of?: number }[];
    }
  | {
      readonly kind: 'options';
      readonly options: readonly { icon?: string; text: string }[];
      readonly picked: number;
      readonly after?: { icon: string; text: string };
    }
  | { readonly kind: 'rows'; readonly rows: readonly IntroRow[] }
  | {
      readonly kind: 'swap';
      readonly heads: readonly [string, string];
      /** The rows that have no room in the narrow picture say so. */
      readonly pairs: readonly { from: string; to: string; wideOnly?: boolean }[];
    }
);

export interface Introduction {
  readonly section: IntroSection;
  readonly title: string;
  readonly headline: string;
  readonly lead: string;
  readonly steps: readonly [IntroStep, IntroStep, IntroStep];
  readonly panels: readonly [IntroPanel, IntroPanel, IntroPanel];
  readonly similar?: IntroNote;
  readonly note: IntroNote;
  /** What it needs or costs, in one or two sentences. */
  readonly needs: string;
  /** Where the note already says it, for the page that shows both at once. */
  readonly noteHasNeeds?: boolean;
  readonly questions: readonly [string, string, string];
  /** Asked by the one button there is room for on a phone. */
  readonly question: string;
  readonly guide: string;
}
