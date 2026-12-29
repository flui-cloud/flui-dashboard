import { WorkspaceCopyDto } from '../../core/api/model/workspaceCopyDto';
import { WorkspaceDto } from '../../core/api/model/workspaceDto';
import { WorkspaceJobRunDto } from '../../core/api/model/workspaceJobRunDto';
import { Shown } from './operators.models';

type Status = WorkspaceDto.StatusEnum;
type Reason = WorkspaceDto.ReasonEnum;

const STATES: Record<Status, Shown> = {
  running: { tone: 'success', label: 'On', icon: 'lucideSquareTerminal' },
  starting: { tone: 'progress', label: 'Starting', icon: 'lucideLoaderCircle' },
  stopping: { tone: 'progress', label: 'Turning off', icon: 'lucideLoaderCircle' },
  stopped: { tone: 'neutral', label: 'Off', icon: 'lucideMoon' },
  failed: { tone: 'error', label: 'Did not start', icon: 'lucideCircleX' },
  deleting: { tone: 'progress', label: 'Deleting', icon: 'lucideLoaderCircle' },
};

const REASONS: Record<Reason, string> = {
  idle: 'Nobody was using it',
  no_room: 'Not enough free memory',
  slow_start: 'It took too long',
  volume_unavailable: 'Its files could not be reached',
  image_unavailable: 'Its tools could not be downloaded',
  not_isolated: 'The servers cannot keep it apart',
  access_lost: 'You may no longer use it',
  blocked: 'Stopped by an administrator',
  restarted: 'Its server restarted',
  unknown: 'Something went wrong',
};

export function stateOfWorkspace(workspace: Pick<WorkspaceDto, 'status' | 'blocked'>): Shown {
  if (workspace.blocked) return { tone: 'warning', label: 'Blocked', icon: 'lucideLock' };
  return STATES[workspace.status];
}

export function whyOf(reason: Reason | null | undefined): string | null {
  return reason ? REASONS[reason] : null;
}

/** Off because nobody was using it is how it is meant to work, not news. */
export function newsOf(workspace: Pick<WorkspaceDto, 'reason' | 'blocked'>): string | null {
  const { reason, blocked } = workspace;
  if (blocked) return REASONS.blocked;
  return reason && reason !== 'idle' ? REASONS[reason] : null;
}

export const isMoving = (workspace: Pick<WorkspaceDto, 'status'>): boolean =>
  ['starting', 'stopping', 'deleting'].includes(workspace.status);

const RUNS: Record<WorkspaceJobRunDto.StatusEnum, Shown> = {
  waiting: { tone: 'progress', label: 'Getting ready', icon: 'lucideClock' },
  running: { tone: 'progress', label: 'Running', icon: 'lucideLoaderCircle' },
  done: { tone: 'success', label: 'Done', icon: 'lucideCheck' },
  failed: { tone: 'error', label: 'Failed', icon: 'lucideCircleX' },
  missed: { tone: 'warning', label: 'Missed', icon: 'lucideCircleMinus' },
  uncertain: { tone: 'warning', label: 'Check it', icon: 'lucideTriangleAlert' },
  cancelled: { tone: 'neutral', label: 'Cancelled', icon: 'lucideCircleMinus' },
};

const RUN_REASONS: Record<WorkspaceJobRunDto.ReasonEnum, string> = {
  changed: 'The job was changed',
  paused: 'Jobs were paused',
  access_lost: 'You may no longer use this Workspace',
  blocked: 'Stopped by an administrator',
  no_room: 'Not enough free memory',
  not_ready: 'The Workspace was not ready in time',
  flui_was_off: 'Flui was off at that time',
  timed_out: 'It ran for too long',
  exit_code: 'The command ended with an error',
  interrupted: 'Interrupted, nobody knows how far it got',
  still_running: 'The run before it was still going',
};

export function shownRun(run: Pick<WorkspaceJobRunDto, 'status' | 'reason'>): Shown {
  const shown = RUNS[run.status];
  return run.reason ? { ...shown, label: RUN_REASONS[run.reason] } : shown;
}

const COPIES: Record<WorkspaceCopyDto.StatusEnum, Shown> = {
  running: { tone: 'progress', label: 'Under way', icon: 'lucideLoaderCircle' },
  done: { tone: 'success', label: 'Saved', icon: 'lucideCheck' },
  failed: { tone: 'error', label: 'Failed', icon: 'lucideCircleX' },
};

export function shownCopy(copy: Pick<WorkspaceCopyDto, 'status' | 'broughtBack'>): Shown {
  if (copy.broughtBack === 'running') {
    return { ...COPIES.running, label: 'Bringing back' };
  }
  if (copy.broughtBack === 'failed') {
    return { ...COPIES.failed, label: 'Could not be brought back' };
  }
  return COPIES[copy.status];
}

export const lastPart = (folder: string): string => folder.split('/').pop() || folder;

/** One terminal per program and folder, so two of them never share a screen by accident. */
export function terminalFor(program: string, folder = '/work'): string {
  const place = lastPart(folder)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  if (folder === '/work') return program;
  const name = `${program}-${place}`;
  if (place === lastPart(folder) && name.length <= 30) return name;
  let hash = 0;
  for (const letter of folder) hash = (hash * 31 + letter.charCodeAt(0)) >>> 0;
  return `${name.slice(0, 22).replace(/-$/, '')}-${hash.toString(36).slice(-7)}`;
}

/**
 * Text on its way into a terminal by a person's hand. Control characters could
 * press keys, and an end of line would run it: neither gets through unless the
 * program reading says it takes pasted text as text.
 */
export function pasteable(text: string, takesLines: boolean): string {
  const plain = text
    .replace(/\r\n?/g, '\n')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/g, '');
  if (takesLines) return plain;
  return plain
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .join(' ')
    .replaceAll('\t', ' ');
}

const LINK = /https:\/\/[^\s"'<>`│┃|\\^{}]+/g;

/**
 * The addresses on the screen. A program that draws its own lines breaks a
 * long address at the edge, so a line filled to the edge goes on into the next.
 */
export function linksIn(lines: readonly string[], cols: number): string[] {
  let text = '';
  let goesOn = '';
  for (const line of lines) {
    const next = goesOn && line.startsWith(goesOn) ? line.slice(goesOn.length) : line;
    const full = line.length >= cols;
    text += full ? next : `${next}\n`;
    goesOn = full && /https:\/\/\S*$/.test(text) ? (/^ */.exec(line)?.[0] ?? '') : '';
  }
  const found = (text.match(LINK) ?? []).map((link) => link.replace(/[.,;:!?)\]]+$/, ''));
  return [...new Set(found)].filter((link) => URL.canParse(link)).reverse();
}

/** A program on the screen asking the person to sign in on a page of its own maker. */
export interface ScreenSignIn {
  readonly address: string;
  readonly host: string;
  /** The page gives a code that this screen waits for. */
  readonly wantsCode: boolean;
  /** The screen gives a code that the page asks for. */
  readonly code: string | null;
}

const SIGN_IN_PAGE = /(^|[/.-])(oauth2?|authori[sz]e|device|login|sign-?in|activate)([/.-]|$)/i;
const WANTS_CODE =
  /\bpaste (the |your |this )?(authori[sz]ation |auth |login |sign-?in |verification )?code\b/i;
const ONE_TIME_CODE = /\b(?=[A-Z0-9-]*[A-Z])[A-Z0-9]{4}-[A-Z0-9]{4,5}\b/;
const TAIL = 12;

export function signInOn(lines: readonly string[], cols: number): ScreenSignIn | null {
  const page = linksIn(lines, cols)
    .map((address) => ({ address, url: new URL(address) }))
    .find(({ url }) => SIGN_IN_PAGE.test(url.host + url.pathname));
  if (!page) return null;
  const text = lines.join('\n');
  const wantsCode = WANTS_CODE.test(text);
  return {
    address: page.address,
    host: page.url.host,
    wantsCode,
    code: wantsCode || !/\bcode\b/i.test(text) ? null : (ONE_TIME_CODE.exec(text)?.[0] ?? null),
  };
}

/**
 * Whether the screen is still at it, by what is left of it: a keyboard that
 * opens leaves few lines, and the start of the address may not be among them.
 */
export function stillAsks(page: ScreenSignIn, lines: readonly string[]): boolean {
  const text = lines.join('\n');
  return (
    text.replace(/\s+/g, '').includes(page.address.slice(-TAIL)) ||
    (page.wantsCode && WANTS_CODE.test(text)) ||
    (!!page.code && text.includes(page.code))
  );
}

/** What a sign-in page gives to copy: one word, and never the address of the page itself. */
export function codeIn(text: string): string | null {
  const code = text.trim();
  return /^[\w#.~+/=-]{6,2000}$/.test(code) && !/^https?:/i.test(code) ? code : null;
}
