import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { WorkspacesService } from '../../core/api/api/workspaces.service';
import { AppConfigService } from '../../core/services/app-config.service';
import { WebSocketAuthService } from '../../core/services/websocket-auth.service';
import { AgentChatService } from './agent-chat.service';
import { FakeSocket } from './fake-socket.testing';
import { OPEN_SOCKET } from './workspace-line';

const settled = () => new Promise((resolve) => setTimeout(resolve));

describe('AgentChatService', () => {
  let socket: FakeSocket;
  let status: string;
  let chat: AgentChatService;

  beforeEach(() => {
    socket = new FakeSocket();
    status = 'running';
    TestBed.configureTestingModule({
      providers: [
        AgentChatService,
        { provide: OPEN_SOCKET, useValue: () => socket },
        { provide: AppConfigService, useValue: { wsUrl: 'http://x' } },
        {
          provide: WebSocketAuthService,
          useValue: { authOptions: () => ({}), attach: () => undefined, close: () => undefined },
        },
        {
          provide: WorkspacesService,
          useValue: { workspacesControllerOne: () => of({ status, reason: null }) },
        },
      ],
    });
    chat = TestBed.inject(AgentChatService);
    chat.connect({ workspaceId: 'w', chat: 'c', agent: 'claude', folder: '/work' });
  });

  const open = () => {
    socket.connect();
    socket.hear('state', { status: 'running', reason: null });
    socket.hear('opened', { chat: 'c' });
    socket.hear('events', [
      { type: 'hello', agent: 'claude', folder: '/work' },
      { type: 'state', state: 'off' },
      { type: 'ready' },
    ]);
  };

  it('sends nothing before it has read what is there', () => {
    socket.connect();
    socket.hear('opened', { chat: 'c' });
    expect(chat.say('early')).toBeFalse();
    open();
    expect(chat.say('hello')).toBeTrue();
    expect(socket.asked('say')).toEqual([jasmine.objectContaining({ text: 'hello' })]);
  });

  it('shows what was written once, sent and then kept', () => {
    open();
    chat.say('hello');
    const [{ id }] = socket.asked('say') as { id: string }[];
    expect(chat.view().items).toEqual([{ kind: 'you', id, text: 'hello', at: 'sending' }]);
    socket.hear('events', [{ type: 'you', id, n: 1, text: 'hello' }]);
    expect(chat.view().items).toEqual([{ kind: 'you', id, text: 'hello', at: 'sent' }]);
  });

  it('comes back asking only for what it missed, and gives back what never arrived', async () => {
    open();
    socket.hear('events', [{ type: 'text', id: 't', n: 7, text: 'before' }]);
    chat.say('lost');
    socket.fall();
    expect(chat.phase()).toBe('away');
    socket.connect();
    await settled();
    expect(socket.asked('open').at(-1)).toEqual(jasmine.objectContaining({ after: 7 }));
    open();
    expect(chat.view().items.at(-1)).toEqual(
      jasmine.objectContaining({ text: 'lost', at: 'unsent' }),
    );
    expect(socket.asked('say').length).toBe(1);
  });

  it('gives back what could not even start', () => {
    open();
    chat.say('go');
    socket.hear('events', [{ type: 'note', code: 'broken', text: 'It did not start.' }]);
    expect(chat.view().items[0]).toEqual(jasmine.objectContaining({ at: 'unsent' }));
  });

  it('gives back what the server would not take', () => {
    open();
    chat.say('much');
    socket.reply('say', false);
    expect(chat.view().items[0]).toEqual(jasmine.objectContaining({ at: 'unsent' }));
  });

  it('says that it was deleted elsewhere, and gives back what was on its way', () => {
    open();
    chat.say('hello');
    socket.hear('events', [{ type: 'missing' }]);
    expect(chat.view().missing).toBeTrue();
    expect(chat.view().items[0]).toEqual(jasmine.objectContaining({ at: 'unsent' }));
  });

  it('asks for the Workspace to be turned on only when a person opens it', async () => {
    open();
    socket.fall();
    socket.connect();
    await settled();
    expect(socket.asked('open').map((asked) => (asked as { wake: boolean }).wake)).toEqual([
      true,
      false,
    ]);
  });

  it('does not ask for it again for one that never got to open', async () => {
    socket.connect();
    socket.hear('state', { status: 'starting', reason: null });
    socket.fall();
    socket.connect();
    await settled();
    expect(socket.asked('open').map((asked) => (asked as { wake: boolean }).wake)).toEqual([
      true,
      false,
    ]);
  });

  it('says whether the page is in front of somebody', () => {
    open();
    expect(socket.asked('look')).toEqual([true]);
    const hidden = spyOnProperty(document, 'hidden').and.returnValue(true);
    document.dispatchEvent(new Event('visibilitychange'));
    hidden.and.returnValue(false);
    document.dispatchEvent(new Event('visibilitychange'));
    expect(socket.asked('look')).toEqual([true, false, true]);
  });

  it('gives back what was said to one that was leaving', () => {
    open();
    chat.say('hello');
    socket.hear('events', [{ type: 'lost' }]);
    expect(chat.view().items[0]).toEqual(jasmine.objectContaining({ at: 'unsent' }));
  });

  it('never turns a Workspace on by itself', async () => {
    open();
    status = 'stopped';
    socket.fall();
    socket.connect();
    await settled();
    expect(chat.phase()).toBe('off');
    expect(socket.asked('open').length).toBe(1);
    chat.openAgain();
    expect(socket.asked('open').length).toBe(2);
  });

  it('answers and stops only while connected', () => {
    open();
    expect(chat.answer('q', { choice: 'allow' })).toBeTrue();
    expect(socket.asked('answer')).toEqual([{ id: 'q', choice: 'allow' }]);
    socket.fall();
    expect(chat.answer('q', { choice: 'allow' })).toBeFalse();
    chat.stop();
    expect(socket.asked('stop')).toEqual([]);
  });
});
