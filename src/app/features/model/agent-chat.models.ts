import { WorkspaceChatDto } from '../../core/api/model/workspaceChatDto';
import { Shown } from './operators.models';

export type AgentName = WorkspaceChatDto.AgentEnum;
export type ChatState = WorkspaceChatDto.StateEnum;

export const AGENTS: Record<AgentName, string> = {
  claude: 'Claude Code',
  codex: 'Codex',
  opencode: 'OpenCode',
  pi: 'Pi',
  vibe: 'Mistral Vibe',
};

export const agentCalled = (name: string | null | undefined): AgentName | null =>
  name && Object.hasOwn(AGENTS, name) ? (name as AgentName) : null;

const STATES: Record<ChatState, Shown> = {
  asking: { tone: 'warning', label: 'Your turn', icon: 'lucideHand' },
  working: { tone: 'progress', label: 'Working', icon: 'lucideLoaderCircle' },
  idle: { tone: 'success', label: 'Finished', icon: 'lucideCheck' },
  /** Its program let go of it. The next message goes on from there. */
  off: { tone: 'success', label: 'Finished', icon: 'lucideCheck' },
};

const NOT_DONE: Shown = { tone: 'warning', label: 'Not done', icon: 'lucideTriangleAlert' };

const STOPPED: Shown = { tone: 'neutral', label: 'Stopped', icon: 'lucideSquare' };

export function stateOfChat(chat: {
  readonly state: ChatState;
  readonly failed?: boolean;
  readonly stopped?: boolean;
}): Shown {
  if (chat.state === 'working' || chat.state === 'asking') return STATES[chat.state];
  if (chat.failed) return NOT_DONE;
  return chat.stopped ? STOPPED : STATES[chat.state];
}

export type StepKind = 'command' | 'edit' | 'read' | 'web' | 'agent' | 'plan' | 'tool';

export interface Choice {
  readonly id: string;
  readonly label: string;
  readonly kind: 'allow' | 'always' | 'deny';
}

export interface Question {
  readonly id: string;
  readonly text: string;
  readonly many: boolean;
  /** An answer in the person's own words is taken too. */
  readonly other: boolean;
  readonly options: readonly { readonly label: string; readonly about?: string }[];
}

export type Answers = Readonly<Record<string, readonly string[]>>;

export interface You {
  readonly kind: 'you';
  readonly id: string;
  readonly text: string;
  /** Sending until the Workspace has it; it waits while the agent is on something else. */
  readonly at: 'sending' | 'waits' | 'sent' | 'unsent';
}

export interface Told {
  readonly kind: 'text';
  readonly id: string;
  readonly text: string;
  readonly growing: boolean;
}

export interface Step {
  readonly kind: 'step';
  readonly id: string;
  readonly what: StepKind;
  readonly title: string;
  readonly detail?: string;
  readonly output?: string;
  readonly state: 'running' | 'done' | 'failed';
}

export interface Ask {
  readonly kind: 'ask';
  readonly id: string;
  readonly what: StepKind;
  readonly title: string;
  readonly detail?: string;
  /** How many characters of it are not shown. */
  readonly left?: number;
  readonly choices: readonly Choice[];
  readonly questions: readonly Question[];
  /** Null once nobody can answer it any more. */
  readonly answered?: { readonly choice: string | null; readonly answers?: Answers } | null;
}

export interface Note {
  readonly kind: 'note';
  readonly id: string;
  readonly text: string;
  readonly code?: 'sign-in' | 'plan' | 'error' | 'broken';
}

export interface Stopped {
  readonly kind: 'stopped';
  readonly id: string;
}

export type ChatItem = You | Told | Step | Ask | Note | Stopped;

export interface ChatView {
  readonly agent: AgentName | null;
  readonly folder: string;
  readonly title: string | null;
  readonly state: ChatState;
  /** Its last turn went wrong, or was cut off half way. */
  readonly failed: boolean;
  readonly stopped: boolean;
  /** The last thing kept that this page has. */
  readonly n: number;
  readonly ready: boolean;
  readonly missing: boolean;
  /** The beginning is no longer kept. */
  readonly cut: boolean;
  readonly items: readonly ChatItem[];
}

export const NO_CHAT: ChatView = {
  agent: null,
  folder: '/work',
  title: null,
  state: 'off',
  failed: false,
  stopped: false,
  n: 0,
  ready: false,
  missing: false,
  cut: false,
  items: [],
};

/** As it comes from the Workspace, already written again by Flui from what it knows. */
export interface ChatEvent {
  readonly type: string;
  readonly id?: string;
  readonly n?: number;
  readonly agent?: AgentName;
  readonly folder?: string;
  readonly title?: string;
  readonly state?: string;
  readonly failed?: boolean;
  readonly stopped?: boolean;
  readonly text?: string;
  readonly waits?: boolean;
  readonly whole?: boolean;
  readonly kind?: StepKind;
  readonly detail?: string;
  readonly left?: number;
  readonly output?: string;
  readonly choices?: Choice[];
  readonly questions?: Question[];
  readonly choice?: string | null;
  readonly answers?: Answers;
  readonly code?: Note['code'];
}

/** The conversation with these events in it. Seen twice, one of them changes nothing. */
export function withEvents(view: ChatView, events: readonly ChatEvent[]): ChatView {
  const next: { -readonly [K in keyof ChatView]: ChatView[K] } & { items: ChatItem[] } = {
    ...view,
    items: [...view.items],
  };
  const places = new Map(next.items.map((item, at) => [keyOf(item), at]));
  const add = (item: ChatItem): void => {
    places.set(keyOf(item), next.items.push(item) - 1);
  };
  const put = <T extends ChatItem>(kind: T['kind'], id: string, fields: Partial<T>): boolean => {
    const at = places.get(`${kind} ${id}`);
    if (at === undefined) return false;
    next.items[at] = { ...next.items[at], ...fields } as ChatItem;
    return true;
  };
  const drop = (gone: (item: ChatItem) => boolean): void => {
    next.items = next.items.filter((item) => !gone(item));
    places.clear();
    next.items.forEach((item, at) => places.set(keyOf(item), at));
  };
  /** Nothing runs any more: what was under way did not end by itself. */
  const settle = (): void => {
    next.items = next.items.map((item): ChatItem => {
      if (item.kind === 'text' && item.growing) return { ...item, growing: false };
      if (item.kind === 'step' && item.state === 'running') return { ...item, state: 'failed' };
      if (item.kind === 'ask' && item.answered === undefined) return { ...item, answered: null };
      if (item.kind === 'you' && item.at === 'waits') return { ...item, at: 'unsent' };
      return item;
    });
  };

  for (const event of events) {
    if (event.n) {
      if (event.n <= next.n) continue;
      next.n = event.n;
    }
    const id = event.id ?? `n${event.n ?? `-${next.items.length}`}`;
    switch (event.type) {
      case 'hello':
        next.agent = event.agent ?? next.agent;
        next.folder = event.folder ?? next.folder;
        next.title = event.title ?? next.title;
        break;
      case 'ready':
        next.ready = true;
        break;
      case 'missing':
        next.missing = true;
        next.state = 'off';
        settle();
        break;
      case 'cut':
        next.cut = true;
        break;
      case 'state':
        next.state = (event.state as ChatState | undefined) ?? next.state;
        next.failed = !!event.failed;
        next.stopped = !!event.stopped;
        if (next.state === 'off') settle();
        break;
      case 'you': {
        const said: You = {
          kind: 'you',
          id,
          text: event.text ?? '',
          at: event.waits ? 'waits' : 'sent',
        };
        next.title ??= said.text.trim().split('\n')[0].slice(0, 80);
        if (!put<You>('you', id, said)) add(said);
        break;
      }
      case 'sent': {
        const at = places.get(`you ${id}`);
        const said = at === undefined ? undefined : next.items[at];
        if (said?.kind !== 'you') break;
        drop((item) => item === said);
        add({ ...said, at: 'sent' });
        break;
      }
      case 'unsent':
        put<You>('you', id, { at: 'unsent' });
        break;
      case 'grow': {
        const at = places.get(`text ${id}`);
        const now = at === undefined ? undefined : (next.items[at] as Told);
        const text = event.whole || !now ? (event.text ?? '') : now.text + (event.text ?? '');
        if (!put<Told>('text', id, { text, growing: true })) {
          add({ kind: 'text', id, text, growing: true });
        }
        break;
      }
      case 'text':
        if (!event.text?.trim()) drop((item) => item.kind === 'text' && item.id === id);
        else if (!put<Told>('text', id, { text: event.text, growing: false })) {
          add({ kind: 'text', id, text: event.text, growing: false });
        }
        break;
      case 'step': {
        const step: Step = {
          kind: 'step',
          id,
          what: event.kind ?? 'tool',
          title: event.title ?? '',
          detail: event.detail,
          output: event.output,
          state: (event.state as Step['state'] | undefined) ?? 'running',
        };
        if (!put<Step>('step', id, step)) add(step);
        break;
      }
      case 'ask': {
        const ask: Ask = {
          kind: 'ask',
          id,
          what: event.kind ?? 'tool',
          title: event.title ?? '',
          detail: event.detail,
          left: event.left,
          choices: event.choices ?? [],
          questions: event.questions ?? [],
        };
        if (!put<Ask>('ask', id, { ...ask, answered: undefined })) add(ask);
        break;
      }
      case 'answered':
        put<Ask>('ask', id, {
          answered:
            event.choice || event.answers
              ? { choice: event.choice ?? null, answers: event.answers }
              : null,
        });
        break;
      case 'note':
        add({ kind: 'note', id, text: event.text ?? '', code: event.code });
        break;
      case 'stopped':
        add({ kind: 'stopped', id });
        break;
    }
  }
  return next;
}

const keyOf = (item: ChatItem): string => `${item.kind} ${item.id}`;

/** Steps that follow each other, which a person reads as one piece of work. */
export interface Steps {
  readonly kind: 'steps';
  readonly id: string;
  readonly steps: readonly Step[];
}

export type Block = Exclude<ChatItem, Step> | Steps;

/** What to show, in order. What still waits for an answer is asked below, not here. */
export function blocksOf(items: readonly ChatItem[]): Block[] {
  const blocks: Block[] = [];
  for (const item of items) {
    if (item.kind === 'ask' && item.answered === undefined) continue;
    const last = blocks.at(-1);
    if (item.kind !== 'step') blocks.push(item);
    else if (last?.kind === 'steps') {
      blocks[blocks.length - 1] = { ...last, steps: [...last.steps, item] };
    } else blocks.push({ kind: 'steps', id: item.id, steps: [item] });
  }
  return blocks;
}

/** As much as one message may hold: Flui takes no longer one. */
export const MESSAGE_MAX = 64 * 1024;

export const waitingAsk = (items: readonly ChatItem[]): Ask | null =>
  items.find((item): item is Ask => item.kind === 'ask' && item.answered === undefined) ?? null;

/** The person's last words that reached the agent, to say them again. */
export const lastSaid = (items: readonly ChatItem[]): string | null =>
  items.filter((item): item is You => item.kind === 'you' && item.at === 'sent').at(-1)?.text ??
  null;

/** What became of a question, in a few words. */
export function sayAnswer({ answered, choices, questions }: Ask): string {
  if (!answered) return questions.length ? 'Skipped' : 'Not answered';
  if (answered.answers) return Object.values(answered.answers).flat().join(', ') || 'Skipped';
  return choices.find((c) => c.id === answered.choice)?.label ?? 'Answered';
}
