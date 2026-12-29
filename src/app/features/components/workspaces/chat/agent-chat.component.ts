import {
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { firstValueFrom, map } from 'rxjs';
import { WorkspacesService } from '../../../../core/api/api/workspaces.service';
import { WorkspaceAgentDto } from '../../../../core/api/model/workspaceAgentDto';
import { WorkspaceChatDto } from '../../../../core/api/model/workspaceChatDto';
import { AuthService } from '../../../../core/services/auth.service';
import { LayoutService } from '../../../../core/services/layout.service';
import { visibleArea } from '../../../../core/state/visible-area';
import { newId } from '../../../../core/utils/new-id';
import { ConfirmService } from '../../../../ui/overlays/confirm';
import { FlIcon } from '../../../../ui/primitives/icon';
import {
  AGENTS,
  Answers,
  agentCalled,
  lastSaid,
  stateOfChat,
  waitingAsk,
} from '../../../model/agent-chat.models';
import { lastPart, terminalFor, whyOf } from '../../../model/workspaces.models';
import { AgentChatService } from '../../../service/agent-chat.service';
import { WorkspaceHandoffService } from '../../../service/workspace-handoff.service';
import { WORKSPACE_ICONS } from '../workspace-icons';
import { AgentChatAsk } from './agent-chat-ask';
import { AgentChatComposer } from './agent-chat-composer';
import { AgentChatList } from './agent-chat-list';
import { AgentChatThread } from './agent-chat-thread';

const ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const LOOK_EVERY_MS = 15_000;
/** Words not sent yet, kept in this page's memory while somebody looks elsewhere. */
const drafts = new Map<string, string>();

/** A conversation with one of the person's own coding agents, on a phone and on a wide screen. */
@Component({
  selector: 'app-agent-chat',
  imports: [RouterLink, FlIcon, AgentChatAsk, AgentChatComposer, AgentChatList, AgentChatThread],
  providers: [WORKSPACE_ICONS, AgentChatService],
  host: {
    class: 'fl-chat',
    '[class.fl-chat--phone]': 'layout.phone()',
    '[style.height.px]': 'layout.phone() ? visible().height : null',
    '[style.top.px]': 'layout.phone() ? visible().top : null',
    '(document:keydown.escape)': 'menu.set(false)',
  },
  template: `
    @if (!layout.phone()) {
      <aside class="fl-chat__rail" aria-label="Conversations">
        <div class="fl-chat__new" role="group" aria-label="New conversation">
          @for (one of installed(); track one.name) {
            <a
              class="fl-can fl-can--link"
              [routerLink]="['/workspaces', id(), 'chats', 'new']"
              [queryParams]="{ agent: one.name, folder: folder() }"
              data-testid="new-with"
              ><fl-icon name="lucidePlus" [size]="14" />{{ one.label }}</a
            >
          }
        </div>
        <app-agent-chat-list [workspaceId]="id()" [chats]="others()" [here]="chatId()" />
      </aside>
    }
    <section class="fl-chat__page">
      <header class="fl-chat__bar">
        <a
          class="fl-chat__round"
          [routerLink]="layout.phone() ? '/workspaces' : ['/workspaces', id()]"
          aria-label="Back"
          data-testid="back"
          ><fl-icon name="lucideChevronLeft" [size]="24"
        /></a>
        <div class="fl-chat__names">
          <h1 data-testid="title">{{ title() }}</h1>
          <p>
            {{ under() }}
            @if (shownState(); as state) {
              <span class="fl-chat__state is-{{ state.tone }}" role="status" data-testid="state">{{
                state.label
              }}</span>
            }
          </p>
        </div>
        @if (agent()) {
          <button
            type="button"
            class="fl-chat__round"
            [attr.aria-label]="menu() ? 'Close' : 'More'"
            [attr.aria-expanded]="menu()"
            (click)="menu.set(!menu())"
            data-testid="more"
          >
            <fl-icon [name]="menu() ? 'lucideX' : 'lucideEllipsis'" [size]="24" />
          </button>
        }
      </header>
      @if (menu()) {
        <div class="fl-chat__scrim" (click)="menu.set(false)"></div>
        <div class="fl-chat__menu" data-testid="menu">
          <a
            [routerLink]="['/workspaces', id(), 'chats', 'new']"
            [queryParams]="{ agent: agent(), folder: folder() }"
            (click)="menu.set(false)"
            data-testid="new"
            ><fl-icon name="lucidePlus" [size]="18" />New conversation</a
          >
          <button type="button" (click)="toTerminal()" data-testid="terminal">
            <fl-icon name="lucideSquareTerminal" [size]="18" />Open its terminal
          </button>
          <a [routerLink]="['/workspaces', id()]" data-testid="to-workspace"
            ><fl-icon name="lucideSettings" [size]="18" />{{ workspaceName() }}</a
          >
          @if (view().items.length) {
            <button type="button" class="is-bad" (click)="remove()" data-testid="delete">
              <fl-icon name="lucideTrash2" [size]="18" />Delete
            </button>
          }
        </div>
      }

      @if (view().items.length) {
        <app-agent-chat-thread
          [view]="view()"
          [live]="live()"
          (terminal)="toTerminal($event)"
          (again)="say($event)"
          (back)="takeBack($event)"
        />
      } @else {
        <div class="fl-chat__empty">
          @if (chat.phase() === 'open' && view().missing) {
            <h2>This conversation is gone</h2>
            <a class="fl-chat__act fl-chat__act--main" [routerLink]="['/workspaces', id()]"
              >See the others</a
            >
          } @else if (live()) {
            @if (notInstalled()) {
              <span class="fl-disc fl-disc--big"
                ><fl-icon name="lucideDownload" [size]="32"
              /></span>
              <h2>{{ label() }} is not installed yet</h2>
              <button
                type="button"
                class="fl-chat__act fl-chat__act--main"
                (click)="toTerminal('install')"
                data-testid="install"
              >
                Install
              </button>
            } @else {
              <span class="fl-disc fl-disc--big"><fl-icon name="lucideBot" [size]="32" /></span>
              <h2>What should {{ label() }} do?</h2>
              @if (planElsewhere()) {
                <div class="fl-chat__hint" data-testid="plan-hint">
                  <p>With a Claude plan, use its terminal. Here it needs an API key.</p>
                  <button
                    type="button"
                    class="fl-chat__act"
                    (click)="toTerminal('plan')"
                    data-testid="plan-terminal"
                  >
                    <fl-icon name="lucideSquareTerminal" [size]="18" />Open the terminal
                  </button>
                </div>
              }
            }
          } @else if (opening()) {
            <fl-icon class="is-turning" name="lucideLoaderCircle" [size]="32" />
            <p role="status">
              {{ chat.phase() === 'starting' ? 'Starting ' + workspaceName() : 'Opening' }}
            </p>
          }
        </div>
      }

      <div class="fl-chat__foot">
        @if (view().missing) {
          @if (view().items.length) {
            <div class="fl-chat__trouble" role="status" data-testid="gone">
              <span>This conversation was deleted.</span>
              <a class="fl-chat__act fl-chat__act--main" [routerLink]="['/workspaces', id()]"
                >See the others</a
              >
            </div>
          }
        } @else if (trouble(); as state) {
          <div class="fl-chat__trouble" role="status" [attr.data-testid]="'phase-' + chat.phase()">
            <span>{{ state.text }}</span>
            <button
              type="button"
              class="fl-chat__act fl-chat__act--main"
              (click)="reopen()"
              data-testid="reopen"
            >
              {{ state.act }}
            </button>
          </div>
        } @else if (view().items.length && chat.phase() !== 'open') {
          <p class="fl-chat__aside" role="status" data-testid="away">
            <fl-icon class="is-turning" name="lucideLoaderCircle" [size]="16" />{{
              chat.phase() === 'starting' ? 'Starting ' + workspaceName() : 'Reconnecting'
            }}
          </p>
        }
        @if (ask(); as question) {
          <app-agent-chat-ask [ask]="question" [live]="live()" (answered)="answer($event)" />
        }
        @if (!view().missing && !(notInstalled() && !view().items.length)) {
          <app-agent-chat-composer
            [(draft)]="draft"
            [hint]="busy() ? 'Write what comes next' : 'Message ' + label()"
            [busy]="busy()"
            [live]="live()"
            (sent)="say($event, true)"
            (stopped)="chat.stop()"
          />
        }
      </div>
    </section>
  `,
})
export class AgentChatComponent {
  private readonly api = inject(WorkspacesService);
  private readonly auth = inject(AuthService);
  private readonly confirmer = inject(ConfirmService);
  private readonly handoff = inject(WorkspaceHandoffService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  protected readonly layout = inject(LayoutService);
  protected readonly chat = inject(AgentChatService);
  protected readonly visible = visibleArea();

  private readonly composer = viewChild(AgentChatComposer);
  private readonly params = toSignal(
    this.route.paramMap.pipe(map((p) => `${p.get('id')} ${p.get('chatId')}`)),
    { requireSync: true },
  );
  protected readonly id = computed(() => this.params().split(' ')[0]);
  protected readonly chatId = computed(() => this.params().split(' ')[1]);

  protected readonly view = this.chat.view;
  protected readonly draft = signal('');
  protected readonly menu = signal(false);
  protected readonly workspaceName = signal('Workspace');
  protected readonly others = signal<WorkspaceChatDto[]>([]);
  private readonly agents = signal<WorkspaceAgentDto[]>([]);
  /** Said by the person on the page before, and sent as soon as this one is open. */
  private first: string | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private gone = false;

  protected readonly agent = computed(() => this.view().agent);
  protected readonly folder = computed(() => this.view().folder);
  protected readonly label = computed(() => {
    const agent = this.agent();
    return agent ? AGENTS[agent] : 'the agent';
  });
  protected readonly installed = computed(() => this.agents().filter((a) => a.version));
  private readonly known = computed(() => this.agents().find((a) => a.name === this.agent()));
  protected readonly notInstalled = computed(() => !!this.known() && !this.known()!.version);
  protected readonly planElsewhere = computed(() => this.known()?.planInChat === false);

  protected readonly live = computed(() => this.chat.phase() === 'open' && this.view().ready);
  protected readonly opening = computed(
    () => ['joining', 'starting', 'away', 'open'].includes(this.chat.phase()) && !this.live(),
  );
  protected readonly busy = computed(() => ['working', 'asking'].includes(this.view().state));
  protected readonly ask = computed(() => waitingAsk(this.view().items));
  protected readonly title = computed(
    () => this.view().title || (this.agent() ? this.label() : ''),
  );
  protected readonly under = computed(() => {
    const where = this.folder() === '/work' ? this.workspaceName() : lastPart(this.folder());
    return this.view().title ? `${this.label()}, ${where}` : where;
  });
  protected readonly shownState = computed(() => {
    const view = this.view();
    const shown = view.items.length && this.live() && !view.missing;
    return shown ? stateOfChat(view.state, view.failed) : null;
  });
  protected readonly trouble = computed(() => {
    const why = whyOf(this.chat.reason());
    switch (this.chat.phase()) {
      case 'off':
        return {
          text: `${this.workspaceName()} is off.${why ? ` ${why}.` : ''}`,
          act: 'Turn on',
        };
      case 'refused':
        return {
          text: this.chat.refusal() ?? 'Not opened',
          act: this.chat.signInAgain() ? 'Sign in again' : 'Try again',
        };
      case 'ended':
        return { text: 'The conversation did not open.', act: 'Try again' };
      default:
        return null;
    }
  });

  constructor() {
    effect(() => {
      this.params();
      untracked(() => this.begin());
    });
    effect(() => {
      const text = this.draft();
      const chat = this.chatId();
      if (text) drafts.set(chat, text);
      else drafts.delete(chat);
    });
    effect(() => {
      if (!this.live()) return;
      untracked(() => {
        const { first } = this;
        this.first = null;
        if (first && !this.say(first, true)) this.draft.set(first);
        if (!this.layout.phone()) this.composer()?.focus();
        void this.lookInside();
      });
    });
    effect(() => {
      this.view().state;
      if (this.live()) untracked(() => void this.lookAround());
    });
    inject(DestroyRef).onDestroy(() => {
      this.gone = true;
      clearTimeout(this.timer);
    });
  }

  private begin(): void {
    const query = this.route.snapshot.queryParamMap;
    const agent = agentCalled(query.get('agent'));
    const folder = query.get('folder') || '/work';
    this.menu.set(false);
    if (this.chatId() === 'new' && agent) {
      void this.router.navigate(['/workspaces', this.id(), 'chats', newId()], {
        replaceUrl: true,
        queryParams: { agent, ...(folder === '/work' ? {} : { folder }) },
      });
      return;
    }
    if (!ID.test(this.chatId())) {
      void this.router.navigate(['/workspaces', this.id()], { replaceUrl: true });
      return;
    }
    const carried = this.handoff.carried();
    const kept = drafts.get(this.chatId()) ?? '';
    this.first = carried?.send ? carried.text : null;
    this.draft.set(kept || (carried && !carried.send ? carried.text : ''));
    if (carried && (carried.send || !kept)) this.handoff.drop();
    this.chat.connect({ workspaceId: this.id(), chat: this.chatId(), agent, folder });
  }

  protected say(text: string, written = false): boolean {
    if (!this.chat.say(text)) return false;
    if (written) this.draft.set('');
    return true;
  }

  protected takeBack({ id, text }: { id: string; text: string }): void {
    this.chat.forget(id);
    this.draft.update((now) => [text, now].filter(Boolean).join('\n\n'));
    this.composer()?.focus();
  }

  protected answer(told: { choice?: string; answers?: Answers }): void {
    const ask = this.ask();
    if (ask) this.chat.answer(ask.id, told);
  }

  protected reopen(): void {
    if (this.chat.phase() === 'refused' && this.chat.signInAgain()) {
      this.auth.signInAgain(this.router.url).subscribe({
        error: () => this.chat.refusal.set('The sign-in did not start. Try again in a moment.'),
      });
      return;
    }
    this.chat.openAgain();
  }

  /** The program itself, for what only its maker's own screen does. */
  protected toTerminal(why?: 'sign-in' | 'plan' | 'install'): void {
    const agent = this.agent();
    if (!agent) return;
    const folder = why === 'install' ? '/work' : this.folder();
    if (why === 'plan') {
      const text = lastSaid(this.view().items) ?? this.draft().trim();
      if (text) this.handoff.carry({ title: text.split('\n')[0].slice(0, 80), text });
    }
    void this.router.navigate(['/workspaces', this.id(), 'terminal'], {
      queryParams: {
        t: terminalFor(agent, folder),
        ...(folder === '/work' ? {} : { folder }),
        chat: this.chatId(),
      },
      state: { opening: { do: why === 'install' ? 'install' : 'run', agent } },
    });
  }

  protected async remove(): Promise<void> {
    this.menu.set(false);
    const sure = await this.confirmer.confirm({
      title: 'Delete this conversation?',
      body: `${this.busy() ? 'What it is doing now stops. ' : ''}The files it changed stay as they are.`,
      confirmLabel: 'Delete',
      destructive: true,
    });
    if (!sure) return;
    this.chat.close();
    try {
      await firstValueFrom(this.api.workspacesControllerRemoveChat(this.id(), this.chatId()));
      drafts.delete(this.chatId());
      await this.router.navigateByUrl(
        this.layout.phone() ? '/workspaces' : `/workspaces/${this.id()}`,
        { replaceUrl: true },
      );
    } catch {
      this.begin();
    }
  }

  private async lookInside(): Promise<void> {
    const id = this.id();
    try {
      const [workspace, agents] = await Promise.all([
        firstValueFrom(this.api.workspacesControllerOne(id)),
        firstValueFrom(this.api.workspacesControllerAgents(id)),
      ]);
      this.workspaceName.set(workspace.name);
      this.agents.set(agents);
    } catch {
      // The conversation itself says when the Workspace cannot be reached.
    }
  }

  private async lookAround(): Promise<void> {
    clearTimeout(this.timer);
    if (this.layout.phone() || this.gone) return;
    if (!document.hidden && this.live()) {
      try {
        this.others.set(await firstValueFrom(this.api.workspacesControllerListChats(this.id())));
      } catch {
        // What was there stays until it can be read again.
      }
    }
    if (this.gone) return;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.lookAround(), LOOK_EVERY_MS);
  }
}
