import {
  AfterViewInit,
  Component,
  ElementRef,
  OnDestroy,
  computed,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { FitAddon } from '@xterm/addon-fit';
import { firstValueFrom, map } from 'rxjs';
import { Terminal } from 'xterm';
import { WorkspacesService } from '../../../core/api/api/workspaces.service';
import { WorkspaceDto } from '../../../core/api/model/workspaceDto';
import { AuthService } from '../../../core/services/auth.service';
import { FreshnessService } from '../../../core/services/freshness.service';
import { LayoutService } from '../../../core/services/layout.service';
import { storedSignal } from '../../../core/state/stored-signal';
import { visibleArea } from '../../../core/state/visible-area';
import { FlButton } from '../../../ui/primitives/button';
import { FlIcon } from '../../../ui/primitives/icon';
import { programOf } from '../../../phone/model/tasks';
import { SessionAct, SessionBar } from '../../../phone/ui/session-bar';
import {
  ScreenSignIn,
  codeIn,
  linksIn,
  pasteable,
  signInOn,
  stillAsks,
  whyOf,
} from '../../model/workspaces.models';
import { WorkspaceHandoffService } from '../../service/workspace-handoff.service';
import {
  TerminalRequest,
  WorkspaceTerminalService,
} from '../../service/workspace-terminal.service';
import { readTerminalTheme } from '../compute/ssh-terminal-theme';
import { saidBy } from '../operators/operators.component';
import { WorkspaceActions } from './workspace-actions';
import { WORKSPACE_ICONS } from './workspace-icons';
import { WorkspaceKeysComponent } from './workspace-keys.component';
import { WorkspaceScreenComponent } from './workspace-screen.component';
import { WorkspaceSignInComponent } from './workspace-sign-in.component';

const NAME = /^[a-z0-9-]{1,30}$/;
const CHAT = /^[0-9a-f-]{36}$/i;
const TOUCH_LINE_PX = 18;
/** A copy asked by a program counts only right after the person selected something. */
const SELECTED_MS = 1_500;
const DRAG_PX = 6;
const READ_EVERY_MS = 250;
/** A program that is handed the text and Enter at once takes both for the text. */
const ENTER_AFTER_MS = 200;
/** Still asking by then, what was sent did not arrive or was not taken. */
const ASKS_AGAIN_MS = 6_000;
const PHONE_FONT = '"IBM Plex Mono", Menlo, monospace';

@Component({
  selector: 'app-workspace-terminal',
  imports: [
    RouterLink,
    FlButton,
    FlIcon,
    SessionBar,
    WorkspaceKeysComponent,
    WorkspaceScreenComponent,
    WorkspaceSignInComponent,
  ],
  providers: [WORKSPACE_ICONS, WorkspaceTerminalService],
  host: {
    class: 'fl-term',
    '[class.fl-term--phone]': 'layout.phone()',
    '[style.height.px]': 'layout.phone() ? visible().height : null',
    '[style.top.px]': 'layout.phone() ? visible().top : null',
  },
  template: `
    @if (layout.phone()) {
      <app-session-bar
        [workspace]="id()"
        [workspaceName]="workspace()?.name ?? 'Workspace'"
        [terminal]="terminal()"
        [names]="names()"
        [fresh]="fresh()"
        [open]="open()"
        [back]="chat() ? before() : '/workspaces'"
        (act)="fromBar($event)"
        (shut)="close($event)"
      />
    } @else {
      <header class="fl-term__bar">
        <a
          class="fl-term__key"
          [routerLink]="before()"
          [attr.aria-label]="chat() ? 'Back to the conversation' : 'Back to the Workspace'"
          data-testid="back"
          ><fl-icon name="lucideChevronLeft" [size]="20"
        /></a>
        <span
          class="fl-term__dot"
          [class.is-on]="session.phase() === 'open'"
          [class.is-busy]="waiting() || session.phase() === 'away'"
        ></span>
        <span class="fl-term__name">{{ workspace()?.name ?? 'Workspace' }}</span>
        <div class="fl-term__tabs" role="group" aria-label="Terminals">
          @for (name of names(); track name) {
            <span class="fl-term__tab" [class.is-here]="name === terminal()">
              <a
                [routerLink]="[]"
                [queryParams]="{ t: name }"
                [replaceUrl]="true"
                [attr.aria-current]="name === terminal() ? 'page' : null"
                data-testid="tab"
                >{{ name }}</a
              >
              <button
                type="button"
                [attr.aria-label]="'Close ' + name"
                [title]="'Close ' + name"
                [disabled]="closing()"
                (click)="close(name)"
                data-testid="close-tab"
              >
                <fl-icon name="lucideX" [size]="14" />
              </button>
            </span>
          }
          <a
            class="fl-term__tab fl-term__tab--new"
            [routerLink]="[]"
            [queryParams]="{ t: fresh() }"
            [replaceUrl]="true"
            aria-label="New terminal"
            data-testid="new-terminal"
            ><fl-icon name="lucidePlus" [size]="16"
          /></a>
        </div>
        <button
          type="button"
          class="fl-term__key"
          aria-label="Copy from the screen"
          title="Copy from the screen"
          (click)="readScreen()"
          data-testid="copy"
        >
          <fl-icon name="lucideCopy" [size]="18" />
        </button>
        <button
          type="button"
          class="fl-term__key"
          aria-label="Paste"
          title="Paste"
          [disabled]="!open()"
          (click)="paste()"
          data-testid="paste"
        >
          <fl-icon name="lucideClipboardPaste" [size]="18" />
        </button>
      </header>
    }

    @if (handoff.carried(); as carried) {
      <div class="fl-term__carried" data-testid="carried">
        <fl-icon name="lucideClipboardPaste" [size]="18" />
        <span class="min-w-0 flex-1 truncate">{{ carried.title }}</span>
        <button flButton type="button" (click)="copy(carried.text)" data-testid="carried-copy">
          Copy
        </button>
        <button
          flButton="primary"
          type="button"
          [disabled]="!open()"
          (click)="bring(carried.text)"
          data-testid="carried-paste"
        >
          Paste
        </button>
        <button
          type="button"
          class="fl-term__key"
          aria-label="Forget it"
          (click)="handoff.drop()"
          data-testid="carried-drop"
        >
          <fl-icon name="lucideX" [size]="18" />
        </button>
      </div>
    }

    <div class="fl-term__screen">
      <div
        #screen
        class="fl-term__xterm"
        [class.is-dim]="!open()"
        (click)="focus()"
        (focusin)="keyboard(true)"
        (focusout)="keyboard(false)"
        (pointerdown)="pressedAt = [$event.clientX, $event.clientY]"
        (pointerup)="letGo($event)"
        (dblclick)="selectedAt = now()"
      ></div>
      @if (session.phase() === 'away') {
        <span class="fl-term__away" role="status" data-testid="away"
          ><fl-icon name="lucideLoaderCircle" [size]="14" class="is-turning" />Reconnecting</span
        >
      } @else if (veil(); as over) {
        <div class="fl-term__veil" role="status" [attr.data-testid]="'phase-' + session.phase()">
          <span class="fl-disc fl-disc--{{ over.tone }} fl-disc--big">
            <fl-icon [name]="over.icon" [size]="20" [class.is-turning]="over.tone === 'progress'" />
          </span>
          <span class="text-fl-section-title">{{ over.label }}</span>
          @if (over.note) {
            <span class="text-fl-body-sm text-fl-ink-muted">{{ over.note }}</span>
          }
          @if (over.act) {
            <button
              flButton="primary"
              class="fl-btn--touch"
              type="button"
              (click)="again()"
              data-testid="again"
            >
              <fl-icon [name]="over.actIcon" />{{ over.act }}
            </button>
          }
        </div>
      }
      @if (said()) {
        <span class="fl-term__away fl-term__said" role="status">{{ said() }}</span>
      }
    </div>

    <span class="sr-only" role="status">{{ signIn() ? 'Sign in on ' + signIn()!.host : '' }}</span>
    @if (signIn(); as page) {
      <app-workspace-sign-in
        [page]="page"
        [open]="open()"
        (copied)="copy($event)"
        (paste)="pasteCode()"
        (hidden)="hideSignIn(page)"
      />
    }
    @if (layout.phone()) {
      <div class="fa-session__foot">
        <app-workspace-keys
          [ctrl]="ctrl()"
          [disabled]="!open()"
          (key)="press($event)"
          (ctrlFlip)="ctrl.set(!ctrl())"
        />
        @if (claude() && !signIn()) {
          <button
            type="button"
            class="fa-session__carry"
            [disabled]="!open()"
            (mousedown)="$event.preventDefault()"
            (click)="carryOn()"
            data-testid="claude-app"
          >
            Continue in the Claude app
          </button>
        }
      </div>
    }
    @if (reading(); as shown) {
      <app-workspace-screen
        [text]="shown.text"
        [links]="shown.links"
        [typing]="shown.typing"
        (copied)="copy($event)"
        (typed)="bringTyped($event)"
        (closed)="closeReading()"
      />
    }
  `,
})
export class WorkspaceTerminalComponent implements AfterViewInit, OnDestroy {
  private readonly api = inject(WorkspacesService);
  private readonly actions = inject(WorkspaceActions);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);
  protected readonly layout = inject(LayoutService);
  private readonly back = inject(FreshnessService);
  protected readonly session = inject(WorkspaceTerminalService);
  protected readonly handoff = inject(WorkspaceHandoffService);

  private readonly screen = viewChild.required<ElementRef<HTMLDivElement>>('screen');
  protected readonly id = toSignal(this.route.paramMap.pipe(map((p) => p.get('id') ?? '')), {
    requireSync: true,
  });
  private readonly query = toSignal(this.route.queryParamMap, { requireSync: true });
  protected readonly terminal = computed(() => {
    const name = this.query().get('t') ?? 'main';
    return NAME.test(name) ? name : 'main';
  });

  /** The conversation it was opened from, which is where Back leads. */
  protected readonly chat = computed(() => {
    const chat = this.query().get('chat');
    return chat && CHAT.test(chat) ? chat : null;
  });
  protected readonly before = computed(() => [
    '/workspaces',
    this.id(),
    ...(this.chat() ? ['chats', this.chat()!] : []),
  ]);

  protected readonly workspace = signal<WorkspaceDto | null>(null);
  protected readonly ctrl = signal(false);
  protected readonly closing = signal(false);
  protected readonly said = signal<string | null>(null);
  protected readonly reading = signal<{ text: string; links: string[]; typing: boolean } | null>(
    null,
  );
  protected readonly visible = visibleArea();
  protected readonly signIn = signal<ScreenSignIn | null>(null);
  private answered = '';
  private answering: ScreenSignIn | null = null;
  private asksAgain: ReturnType<typeof setTimeout> | undefined;
  private reader: ReturnType<typeof setTimeout> | undefined;
  private readonly textSize = storedSignal('terminal-text', 14);
  protected selectedAt = 0;
  protected pressedAt = [0, 0];

  private xterm: Terminal | null = null;
  private fit: FitAddon | null = null;
  private watcher: ResizeObserver | null = null;
  private saidTimer: ReturnType<typeof setTimeout> | undefined;
  private opening = openingOf(this.router.currentNavigation()?.extras.state);

  protected readonly open = computed(() => this.session.phase() === 'open');
  protected readonly waiting = computed(() =>
    ['joining', 'starting'].includes(this.session.phase()),
  );
  protected readonly claude = computed(() => programOf(this.terminal()).program === 'Claude Code');
  protected readonly names = computed(() => {
    const names = (this.workspace()?.terminals ?? []).map((t) => t.name);
    return names.includes(this.terminal()) ? names : [...names, this.terminal()];
  });
  protected readonly fresh = computed(() => {
    const taken = this.names();
    for (let n = 2; ; n++) if (!taken.includes(`shell-${n}`)) return `shell-${n}`;
  });
  protected readonly veil = computed(() => {
    const why = whyOf(this.session.reason());
    switch (this.session.phase()) {
      case 'joining':
        return { tone: 'progress', icon: 'lucideLoaderCircle', label: 'Opening', note: null };
      case 'starting':
        return { tone: 'progress', icon: 'lucideLoaderCircle', label: 'Starting', note: null };
      case 'ended':
        return {
          tone: 'neutral',
          icon: 'lucideSquareTerminal',
          label: 'This terminal ended',
          note: null,
          act: 'Open again',
          actIcon: 'lucidePlus',
        };
      case 'off':
        return {
          tone: 'neutral',
          icon: 'lucideMoon',
          label: 'Off',
          note: why ? `${why}. What was running has ended.` : 'What was running has ended.',
          act: 'Turn on',
          actIcon: 'lucidePower',
        };
      case 'refused':
        return {
          tone: 'error',
          icon: 'lucideCircleX',
          label: 'Not opened',
          note: this.session.refusal(),
          act: this.session.signInAgain() ? 'Sign in again' : 'Try again',
          actIcon: this.session.signInAgain() ? 'lucideExternalLink' : 'lucidePower',
        };
      default:
        return null;
    }
  });

  constructor() {
    effect(() => {
      const phase = this.session.phase();
      untracked(() => {
        if (phase === 'open') {
          this.focus();
          this.opening = undefined;
          setTimeout(() => void this.look(), 500);
        }
        if (['ended', 'off', 'refused'].includes(phase)) void this.look();
      });
    });
    // The page is held while Flui checks who is back, which takes the keyboard away.
    effect(() => {
      if (!this.back.checking() && this.typing) setTimeout(() => this.focus());
    });
  }

  ngAfterViewInit(): void {
    const place = this.screen().nativeElement;
    const xterm = new Terminal({
      cursorBlink: true,
      fontSize: this.layout.phone() ? this.textSize() : 14,
      lineHeight: this.layout.phone() ? 1.25 : 1,
      fontFamily: this.layout.phone()
        ? PHONE_FONT
        : '"Cascadia Code", "Fira Code", Menlo, Monaco, "Courier New", monospace',
      theme: readTerminalTheme(),
      scrollback: 5_000,
      allowProposedApi: true,
    });
    this.xterm = xterm;
    this.fit = new FitAddon();
    xterm.loadAddon(this.fit);
    xterm.open(place);
    xterm.onData((text) => this.type(text));
    xterm.onWriteParsed(() => this.readSoon());
    xterm.parser.registerOscHandler(52, (said) => this.selected(said));
    this.scrollByTouch(place);
    this.fit.fit();
    if (this.layout.phone()) void this.useFont(xterm);
    this.watcher = new ResizeObserver(() => this.measure());
    this.watcher.observe(place);
    this.connect();
    let shown = this.terminal();
    this.follow = this.route.queryParamMap.subscribe(() => {
      if (this.terminal() === shown) return;
      shown = this.terminal();
      this.opening = undefined;
      this.connect();
    });
  }

  /** The size of a character is measured once: again when its font has arrived. */
  private async useFont(xterm: Terminal): Promise<void> {
    await document.fonts.load(`${this.textSize()}px ${PHONE_FONT}`).catch(() => null);
    if (this.xterm !== xterm) return;
    xterm.options.fontFamily = 'monospace';
    xterm.options.fontFamily = PHONE_FONT;
    this.measure();
  }

  private follow: { unsubscribe(): void } | undefined;

  ngOnDestroy(): void {
    this.follow?.unsubscribe();
    clearTimeout(this.saidTimer);
    clearTimeout(this.reader);
    clearTimeout(this.asksAgain);
    this.watcher?.disconnect();
    this.xterm?.dispose();
    this.xterm = null;
  }

  private typing = false;

  protected keyboard(here: boolean): void {
    if (here || !this.back.checking()) this.typing = here;
  }

  protected now(): number {
    return Date.now();
  }

  protected focus(): void {
    this.xterm?.focus();
  }

  protected again(): void {
    if (this.session.phase() === 'refused' && this.session.signInAgain()) {
      this.auth.signInAgain(this.router.url).subscribe({
        error: () => this.say('The sign-in did not start. Try again in a moment.'),
      });
      return;
    }
    this.xterm?.reset();
    this.session.openAgain();
  }

  /** As its row says it: a phone calls a terminal after its program. */
  private shownName(name: string): string {
    const { program, rest } = programOf(name);
    return this.layout.phone() && program && !rest ? program : name;
  }

  protected async close(name: string): Promise<void> {
    if (this.closing()) return;
    this.closing.set(true);
    const id = this.id();
    const names = this.names();
    try {
      if (!(await this.actions.closeTerminal(id, name, this.shownName(name)))) return;
      if (name === this.terminal()) {
        const at = names.indexOf(name);
        const next = names[at + 1] ?? names[at - 1];
        await (next
          ? this.router.navigate([], { queryParams: { t: next }, replaceUrl: true })
          : this.router.navigate(['/workspaces', id], { replaceUrl: true }));
      }
      await this.look();
      if (!this.layout.phone()) this.focus();
    } catch (error) {
      this.say(saidBy(error));
    } finally {
      this.closing.set(false);
    }
  }

  protected press(key: string): void {
    const arrow = /^arrow-([ABCD])$/.exec(key)?.[1];
    if (arrow) {
      this.session.send(`\x1b${this.xterm?.modes.applicationCursorKeysMode ? 'O' : '['}${arrow}`);
    } else this.type(key);
    this.focus();
  }

  protected fromBar(act: SessionAct): void {
    if (act === 'copy') this.readScreen();
    else if (act === 'paste') void this.paste();
    else this.resizeText();
  }

  /** Written, not sent: with a question open on the screen, Enter would answer it. */
  protected carryOn(): void {
    this.session.send('/remote-control');
    this.say('Press ↵ to continue in the Claude app');
    this.focus();
  }

  protected resizeText(): void {
    this.textSize.update((now) => (now >= 18 ? 10 : now + 2));
    if (this.xterm) this.xterm.options.fontSize = this.textSize();
    this.measure();
  }

  protected readScreen(): void {
    const picked = this.xterm?.getSelection();
    if (picked) {
      void this.copy(picked);
      return;
    }
    const lines = this.lines();
    this.reading.set({
      text: lines.join('\n').trimEnd(),
      links: linksIn(lines, this.xterm?.cols ?? 80),
      typing: false,
    });
  }

  protected async copy(text: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(text);
      this.say('Copied');
    } catch {
      this.say('This browser does not let Flui copy');
    }
  }

  /** What somebody copied themselves goes in as they copied it. */
  protected async paste(): Promise<void> {
    try {
      const text = await navigator.clipboard.readText();
      if (text) this.xterm?.paste(this.clean(text));
      this.focus();
    } catch {
      this.reading.set({ text: '', links: [], typing: true });
    }
  }

  protected async pasteCode(): Promise<void> {
    const page = this.signIn();
    if (!page) return;
    let text: string;
    try {
      text = await navigator.clipboard.readText();
    } catch {
      this.answering = page;
      this.reading.set({ text: '', links: [], typing: true });
      return;
    }
    this.answer(page, text);
  }

  /** Sent as well, being all this screen waits for; anything but a code is not typed at all. */
  private answer(page: ScreenSignIn, text: string): void {
    const code = codeIn(text);
    if (!this.open()) {
      this.say('Nothing was sent: not connected. Try again in a moment');
      return;
    }
    if (this.signIn()?.address !== page.address) {
      this.say('Nothing was sent: the screen no longer asks for this code');
      return;
    }
    if (!code) {
      this.say('Copy the code from the page first');
      return;
    }
    this.xterm?.paste(code);
    this.setAside(page);
    setTimeout(() => this.session.send('\r'), ENTER_AFTER_MS);
    clearTimeout(this.asksAgain);
    this.asksAgain = setTimeout(() => {
      this.answered = '';
      this.readSoon();
    }, ASKS_AGAIN_MS);
    this.focus();
  }

  protected hideSignIn(page: ScreenSignIn): void {
    this.setAside(page);
    if (!this.layout.phone()) this.focus();
  }

  private setAside(page: ScreenSignIn): void {
    this.answered = keyOf(page);
    this.signIn.set(null);
  }

  private readSoon(): void {
    this.reader ??= setTimeout(() => {
      this.reader = undefined;
      const lines = this.lines();
      const now = this.signIn();
      const page = signInOn(lines, this.xterm?.cols ?? 80);
      const shown = page && keyOf(page) !== this.answered ? page : null;
      if (now && !shown && stillAsks(now, lines)) return;
      if (JSON.stringify(shown) !== JSON.stringify(now)) this.signIn.set(shown);
    }, READ_EVERY_MS);
  }

  protected closeReading(): void {
    this.answering = null;
    this.reading.set(null);
  }

  protected bringTyped(text: string): void {
    const answering = this.answering;
    this.closeReading();
    if (answering) {
      this.answer(answering, text);
      return;
    }
    this.xterm?.paste(this.clean(text));
    this.focus();
  }

  /**
   * What comes from a page of Flui goes in on one line: the person reads it, then presses
   * Enter. It stays at hand: what runs may not have been waiting for words yet.
   */
  protected bring(text: string): void {
    this.xterm?.paste(pasteable(text, false));
    this.focus();
  }

  private clean(text: string): string {
    return pasteable(text, this.xterm?.modes.bracketedPasteMode ?? false);
  }

  private type(text: string): void {
    if (this.ctrl() && text.length === 1) {
      this.ctrl.set(false);
      const code = text.toUpperCase().charCodeAt(0);
      if (code >= 64 && code <= 95) {
        this.session.send(String.fromCharCode(code - 64));
        return;
      }
    }
    this.session.send(text);
  }

  /** Only a drag selects: a program that writes at every tap copies nothing. */
  protected letGo({ clientX, clientY }: PointerEvent): void {
    const [x, y] = this.pressedAt;
    if (Math.hypot(clientX - x, clientY - y) > DRAG_PX) this.selectedAt = this.now();
  }

  private selected(said: string): boolean {
    const data = said.slice(said.indexOf(';') + 1);
    if (data === '?' || Date.now() - this.selectedAt > SELECTED_MS) return true;
    this.selectedAt = 0;
    try {
      const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
      void this.copy(new TextDecoder().decode(bytes));
    } catch {
      // Not text: nothing to copy.
    }
    return true;
  }

  private lines(): string[] {
    const buffer = this.xterm?.buffer.active;
    if (!buffer) return [];
    return Array.from(
      { length: this.xterm!.rows },
      (_, row) => buffer.getLine(buffer.viewportY + row)?.translateToString(true) ?? '',
    );
  }

  private connect(): void {
    const folder = this.query().get('folder') ?? undefined;
    const request: TerminalRequest = {
      workspaceId: this.id(),
      terminal: this.terminal(),
      folder,
      opening: this.opening,
    };
    this.xterm?.reset();
    this.signIn.set(null);
    this.answered = '';
    this.answering = null;
    clearTimeout(this.asksAgain);
    this.session.connect(
      request,
      { cols: this.xterm?.cols ?? 80, rows: this.xterm?.rows ?? 24 },
      (text, done) => this.xterm?.write(text, done),
    );
  }

  private measure(): void {
    if (!this.screen().nativeElement.clientHeight) return;
    this.fit?.fit();
    if (this.xterm) this.session.resize(this.xterm.cols, this.xterm.rows);
  }

  private async look(): Promise<void> {
    try {
      this.workspace.set(await firstValueFrom(this.api.workspacesControllerOne(this.id())));
    } catch {
      // The terminal itself says when the Workspace cannot be reached.
    }
  }

  private say(text: string): void {
    this.said.set(text);
    clearTimeout(this.saidTimer);
    this.saidTimer = setTimeout(() => this.said.set(null), 1_500 + text.length * 40);
  }

  /** A finger moves what is above into view, as it does everywhere else on a phone. */
  private scrollByTouch(place: HTMLElement): void {
    let from = 0;
    place.addEventListener(
      'touchstart',
      (event) => {
        from = event.touches[0].clientY;
      },
      { passive: true },
    );
    place.addEventListener(
      'touchmove',
      (event) => {
        if (event.touches.length !== 1) return;
        event.preventDefault();
        event.stopPropagation();
        const { clientX, clientY } = event.touches[0];
        const lines = Math.trunc((from - clientY) / TOUCH_LINE_PX);
        if (!lines) return;
        from -= lines * TOUCH_LINE_PX;
        const target = place.querySelector('.xterm-screen') ?? place;
        for (let n = 0; n < Math.abs(lines); n++) {
          target.dispatchEvent(
            new WheelEvent('wheel', {
              deltaY: Math.sign(lines),
              deltaMode: WheelEvent.DOM_DELTA_LINE,
              clientX,
              clientY,
              bubbles: true,
              cancelable: true,
            }),
          );
        }
      },
      { passive: false, capture: true },
    );
  }
}

const keyOf = ({ address, code }: ScreenSignIn) => `${address} ${code ?? ''}`;

/** What to start is handed over by the page before, never by an address somebody could send. */
function openingOf(state: unknown): TerminalRequest['opening'] {
  const opening = (state as { opening?: TerminalRequest['opening'] } | undefined)?.opening;
  return opening && ['install', 'run'].includes(opening.do) ? opening : undefined;
}
