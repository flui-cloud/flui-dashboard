import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject, of } from 'rxjs';
import { WorkspacesService } from '../../../../core/api/api/workspaces.service';
import { AppConfigService } from '../../../../core/services/app-config.service';
import { AuthService } from '../../../../core/services/auth.service';
import { LayoutService } from '../../../../core/services/layout.service';
import { WebSocketAuthService } from '../../../../core/services/websocket-auth.service';
import { FakeSocket } from '../../../service/fake-socket.testing';
import { WorkspaceHandoffService } from '../../../service/workspace-handoff.service';
import { OPEN_SOCKET } from '../../../service/workspace-line';
import { Ask } from '../../../model/agent-chat.models';
import { AgentChatAsk, ARMED_AFTER_MS } from './agent-chat-ask';
import { AgentChatComponent } from './agent-chat.component';
import { agentHtml } from './agent-text';

const CHAT = '11111111-2222-4333-8444-555555555555';

describe('What an agent wrote', () => {
  it('loads no picture and lets no page in', () => {
    const html = agentHtml('![a](https://x.test/p.png)\n\n<img src="https://x.test/q.png"> **b**');
    expect(html).not.toContain('<img');
    expect(html).toContain('<a href="https://x.test/p.png">a</a>');
    expect(html).toContain('<strong>b</strong>');
  });

  it('keeps the name of a language from being anything else', () => {
    expect(agentHtml('```<b>x\nls\n```')).not.toContain('<b>');
  });
});

describe('What an agent asks', () => {
  let answers: unknown[];
  let fixture: ComponentFixture<AgentChatAsk>;
  const find = (id: string) =>
    [...fixture.nativeElement.querySelectorAll(`[data-testid="${id}"]`)] as HTMLButtonElement[];
  const show = (ask: Partial<Ask>) => {
    answers = [];
    fixture = TestBed.createComponent(AgentChatAsk);
    fixture.componentInstance.answered.subscribe((answer) => answers.push(answer));
    fixture.componentRef.setInput('ask', {
      kind: 'ask',
      id: 'q',
      what: 'command',
      title: 'Run it',
      choices: [],
      questions: [],
      ...ask,
    });
    fixture.detectChanges();
  };
  const armed = async () => {
    await new Promise((resolve) => setTimeout(resolve, ARMED_AFTER_MS + 20));
    fixture.detectChanges();
  };

  it('is not answered by a tap that was already on its way', async () => {
    show({
      choices: [
        { id: 'n', label: 'Deny', kind: 'deny' },
        { id: 'y', label: 'Allow', kind: 'allow' },
      ],
    });
    find('choice-allow')[0].click();
    expect(answers).toEqual([]);
    await armed();
    expect(fixture.nativeElement.querySelector('.fl-chat__act').textContent).toContain('Allow');
    find('choice-allow')[0].click();
    expect(answers).toEqual([{ choice: 'y' }]);
  });

  it('says when a command is not shown whole', () => {
    show({ detail: 'rm -rf …', left: 1200 });
    expect(find('ask-left')[0].textContent).toContain('1200 characters');
  });

  it('takes one answer, or the person’s own words, for each question', async () => {
    show({
      questions: [
        {
          id: 'db',
          text: 'Which?',
          many: false,
          other: true,
          options: [{ label: 'A' }, { label: 'B' }],
        },
      ],
    });
    await armed();
    expect(find('reply')[0].disabled).toBeTrue();
    find('option')[0].click();
    find('option')[1].click();
    fixture.detectChanges();
    find('reply')[0].click();
    const own = fixture.nativeElement.querySelector('[data-testid="own"]') as HTMLInputElement;
    own.value = 'C';
    own.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    find('reply')[0].click();
    find('skip')[0].click();
    expect(answers).toEqual([{ answers: { db: ['B'] } }, { answers: { db: ['C'] } }, {}]);
  });
});

describe('The page of a conversation', () => {
  let socket: FakeSocket;
  let api: jasmine.SpyObj<WorkspacesService>;
  let params: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let query: Record<string, string>;
  let fixture: ComponentFixture<AgentChatComponent>;
  let agent: Record<string, unknown>;

  const find = (id: string) =>
    fixture.nativeElement.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;
  const settle = async () => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };
  const show = async (chatId = CHAT) => {
    params = new BehaviorSubject(convertToParamMap({ id: 'w', chatId }));
    fixture = TestBed.createComponent(AgentChatComponent);
    await settle();
  };
  const open = async (...events: object[]) => {
    socket.connect();
    socket.hear('opened', { chat: CHAT });
    socket.hear('events', [
      { type: 'hello', agent: 'claude', folder: '/work' },
      ...events,
      { type: 'ready' },
    ]);
    await settle();
  };

  beforeEach(() => {
    socket = new FakeSocket();
    query = { agent: 'claude' };
    agent = { name: 'claude', label: 'Claude Code', version: '2', planInChat: false };
    api = jasmine.createSpyObj('WorkspacesService', [
      'workspacesControllerOne',
      'workspacesControllerAgents',
      'workspacesControllerListChats',
    ]);
    api.workspacesControllerOne.and.returnValue(of({ name: 'Lab', status: 'running' }) as never);
    api.workspacesControllerAgents.and.callFake((() => of([agent])) as never);
    api.workspacesControllerListChats.and.returnValue(of([]) as never);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: OPEN_SOCKET, useValue: () => socket },
        { provide: AppConfigService, useValue: { wsUrl: 'http://x' } },
        { provide: AuthService, useValue: {} },
        { provide: LayoutService, useValue: { phone: () => true } },
        {
          provide: WebSocketAuthService,
          useValue: { authOptions: () => ({}), attach: () => undefined, close: () => undefined },
        },
        { provide: WorkspacesService, useValue: api },
        {
          provide: ActivatedRoute,
          useFactory: () => ({
            paramMap: params,
            snapshot: { queryParamMap: convertToParamMap(query) },
          }),
        },
      ],
    });
  });

  it('gives a new conversation an address of its own', async () => {
    const go = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    query = { agent: 'codex', folder: '/work/shop' };
    await show('new');
    const [path, extras] = go.calls.mostRecent().args;
    expect(path.slice(0, 3)).toEqual(['/workspaces', 'w', 'chats']);
    expect(path[3]).toMatch(/^[0-9a-f-]{36}$/);
    expect(extras?.queryParams).toEqual({ agent: 'codex', folder: '/work/shop' });
    expect(socket.asked('open')).toEqual([]);
  });

  it('sends once what the person already pressed Start for', async () => {
    const handoff = TestBed.inject(WorkspaceHandoffService);
    handoff.carry({ title: 'x', text: 'fix the shop', send: true });
    await show();
    await open({ type: 'state', state: 'idle' });
    expect(socket.asked('say')).toEqual([jasmine.objectContaining({ text: 'fix the shop' })]);
    expect(handoff.carried()).toBeNull();
    socket.fall();
    await open();
    expect(socket.asked('say').length).toBe(1);
  });

  it('only writes down what comes from another page', async () => {
    TestBed.inject(WorkspaceHandoffService).carry({ title: 'x', text: 'look at this' });
    await show();
    await open();
    expect(socket.asked('say')).toEqual([]);
    expect((find('message') as HTMLTextAreaElement).value).toBe('look at this');
  });

  it('says before anything is sent that a plan works in the terminal', async () => {
    await show();
    await open();
    await settle();
    expect(find('plan-hint')).not.toBeNull();
  });

  it('takes the last words along to the terminal when a plan is turned away', async () => {
    const go = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    await show();
    await open(
      { type: 'you', id: 'a', n: 1, text: 'fix it' },
      { type: 'note', n: 2, code: 'plan', text: 'Plans work in its own terminal.' },
      { type: 'state', state: 'idle', failed: true },
    );
    expect(find('state')!.textContent).toContain('Not done');
    find('to-terminal')!.click();
    expect(TestBed.inject(WorkspaceHandoffService).carried()?.text).toBe('fix it');
    expect(go.calls.mostRecent().args[1]).toEqual({
      queryParams: { t: 'claude', chat: CHAT },
      state: { opening: { do: 'run', agent: 'claude' } },
    });
  });

  it('shows a no with its mark, and that it was stopped', async () => {
    await show();
    await open(
      {
        type: 'ask',
        id: 'q',
        n: 1,
        title: 'Run it',
        choices: [{ id: 'n', label: 'Deny', kind: 'deny' }],
      },
      { type: 'answered', id: 'q', n: 2, choice: 'n' },
      { type: 'stopped', n: 3 },
      { type: 'state', state: 'idle', stopped: true },
    );
    expect(find('answered')!.textContent).toContain('Deny');
    expect(find('answered')!.querySelector('svg')).not.toBeNull();
    expect(find('state')!.textContent).toContain('Stopped');
  });

  it('keeps in sight one deleted elsewhere, and takes nothing more for it', async () => {
    await show();
    await open({ type: 'you', id: 'a', n: 1, text: 'fix it' }, { type: 'state', state: 'idle' });
    expect(find('state')).not.toBeNull();
    socket.hear('events', [{ type: 'missing' }]);
    await settle();
    expect(find('gone')).not.toBeNull();
    expect(find('you')).not.toBeNull();
    expect(find('message')).toBeNull();
    expect(find('state')).toBeNull();
  });

  it('keeps words too many for one message with the person', async () => {
    TestBed.inject(WorkspaceHandoffService).carry({ title: 'x', text: 'x'.repeat(65_537) });
    await show('22222222-2222-4333-8444-555555555555');
    await open();
    expect(find('too-long')).not.toBeNull();
    find('send')!.click();
    expect(socket.asked('say')).toEqual([]);
  });

  it('leads to installing an agent that is not there', async () => {
    agent = { ...agent, version: null };
    await show();
    await open();
    await settle();
    expect(find('install')).not.toBeNull();
    expect(find('message')).toBeNull();
  });

  it('keeps what was said in sight when the Workspace goes off', async () => {
    await show();
    await open({ type: 'text', id: 't', n: 1, text: 'here it is' });
    socket.hear('state', { status: 'stopped', reason: 'idle' });
    await settle();
    expect(find('text')!.textContent).toContain('here it is');
    expect(find('phase-off')!.textContent).toContain('Nobody was using it');
    expect((find('send') as HTMLButtonElement).disabled).toBeTrue();
  });
});
