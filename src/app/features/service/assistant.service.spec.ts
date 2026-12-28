import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { Configuration } from '../../core/api';
import { AssistantService } from '../../core/api/api/assistant.service';
import { AuthService } from '../../core/services/auth.service';
import { CurrentSurfaceService } from '../../core/services/current-surface.service';
import { AssistantChatService } from './assistant.service';

const kept = (over: object = {}) => ({
  id: 'c-1',
  title: 'Restart it',
  projectId: null,
  lastUsedAt: '2026-12-27T10:00:00.000Z',
  answering: false,
  waiting: false,
  messages: [],
  pending: [],
  ...over,
});

const stream = (...events: object[]): Response =>
  new Response(events.map((e) => `data: ${JSON.stringify(e)}\n\n`).join(''), { status: 200 });

const done = (content: string, before: object[] = []) => ({
  type: 'done',
  result: { type: 'message', messages: [...before, { role: 'assistant', content }] },
});

const settle = async (): Promise<void> => {
  for (let i = 0; i < 20; i++) await new Promise((r) => setTimeout(r));
};

describe('the chat with the assistant', () => {
  let user: ReturnType<typeof signal<{ userId: string } | null>>;
  let holdsToken: boolean;
  let api: jasmine.SpyObj<AssistantService>;
  let fetched: jasmine.Spy;

  const service = async (): Promise<AssistantChatService> => {
    const chat = TestBed.inject(AssistantChatService);
    TestBed.tick();
    await settle();
    return chat;
  };

  const sent = (call = 0) => JSON.parse(fetched.calls.argsFor(call)[1].body);

  beforeEach(() => {
    user = signal<{ userId: string } | null>({ userId: 'ada' });
    holdsToken = false;
    api = jasmine.createSpyObj('AssistantService', [
      'assistantControllerInfo',
      'assistantConversationsControllerList',
      'assistantConversationsControllerCreate',
      'assistantConversationsControllerGet',
      'assistantConversationsControllerRemove',
    ]);
    api.assistantControllerInfo.and.returnValue(of({}) as never);
    api.assistantConversationsControllerList.and.returnValue(of([]) as never);
    api.assistantConversationsControllerCreate.and.returnValue(of(kept()) as never);
    api.assistantConversationsControllerRemove.and.returnValue(of(null) as never);
    fetched = spyOn(window, 'fetch');
    TestBed.configureTestingModule({
      providers: [
        { provide: AssistantService, useValue: api },
        { provide: Configuration, useValue: new Configuration({ basePath: '' }) },
        { provide: CurrentSurfaceService, useValue: { current: signal(null) } },
        {
          provide: AuthService,
          useValue: { currentUser: user, holdsToken: () => holdsToken, getToken: () => null },
        },
      ],
    });
  });

  it('forgets the chats an earlier release left in the browser, without importing them', async () => {
    localStorage.setItem('flui.assistant.history', '[{"id":"x","title":"Old","messages":[]}]');
    const chat = await service();
    expect(localStorage.getItem('flui.assistant.history')).toBeNull();
    expect(chat.conversations().map((c) => c.title)).toEqual(['New chat']);
  });

  it('sends only what was just typed, in the chat Flui keeps', async () => {
    fetched.and.returnValues(
      Promise.resolve(stream(done('Hello', [{ role: 'user', content: 'Hi' }]))),
      Promise.resolve(stream(done('Bye'))),
    );
    const chat = await service();
    chat.send('Hi');
    await settle();
    chat.send('And now?');
    await settle();

    expect(api.assistantConversationsControllerCreate).toHaveBeenCalledTimes(1);
    expect(sent(0)).toEqual({
      conversationId: 'c-1',
      messages: [{ role: 'user', content: 'Hi' }],
    });
    expect(sent(1)).toEqual({
      conversationId: 'c-1',
      messages: [{ role: 'user', content: 'And now?' }],
    });
    expect(chat.activeId()).toBe('c-1');
  });

  it('shows nothing of the previous person, not even an answer that arrives late', async () => {
    let answer!: (r: Response) => void;
    fetched.and.returnValue(new Promise<Response>((resolve) => (answer = resolve)));
    const chat = await service();
    chat.send('My secret');
    await settle();

    user.set({ userId: 'bob' });
    TestBed.tick();
    answer(stream(done('About your secret')));
    await settle();

    expect(chat.messages()).toEqual([]);
    expect(chat.conversations().length).toBe(1);
    expect(chat.sending()).toBe(false);
    expect(api.assistantConversationsControllerList).toHaveBeenCalledTimes(2);
  });

  it('waits for the answer after the connection is lost, without asking twice', async () => {
    const question = { role: 'user', content: 'Hi' };
    fetched.and.rejectWith(new TypeError('network'));
    api.assistantConversationsControllerGet.and.returnValue(
      of(kept({ messages: [question, { role: 'assistant', content: 'Hello' }] })) as never,
    );
    const chat = await service();
    chat.send('Hi');
    await settle();

    expect(fetched).toHaveBeenCalledTimes(1);
    expect(chat.messages().at(-1)?.content).toBe('Hello');
    expect(chat.error()).toBeNull();
    expect(chat.sending()).toBe(false);
  });

  it('says so when the message never reached Flui, and does not send it again', async () => {
    fetched.and.rejectWith(new TypeError('network'));
    api.assistantConversationsControllerGet.and.returnValue(of(kept()) as never);
    const chat = await service();
    chat.send('Hi');
    await settle();

    expect(fetched).toHaveBeenCalledTimes(1);
    expect(chat.error()).toContain('did not reach Flui');
  });

  it('shows why Flui refused a turn', async () => {
    fetched.and.resolveTo(
      new Response(JSON.stringify({ message: 'Still answering.', code: 'CONVERSATION_BUSY' }), {
        status: 409,
      }),
    );
    const chat = await service();
    chat.send('Hi');
    await settle();
    expect(chat.error()).toBe('Still answering.');
    expect(api.assistantConversationsControllerGet).not.toHaveBeenCalled();
  });

  it('opens a kept chat with what still waits for an answer, and sends only the decision', async () => {
    const pending = [{ toolCallId: 'tc-1', name: 'app_restart', arguments: {}, tier: 'write' }];
    api.assistantConversationsControllerList.and.returnValue(
      of([kept({ waiting: true })]) as never,
    );
    api.assistantConversationsControllerGet.and.returnValue(
      of(kept({ messages: [{ role: 'user', content: 'Restart it' }], pending })) as never,
    );
    fetched.and.resolveTo(stream(done('Done')));
    const chat = await service();
    expect(chat.messages()).toEqual([]);

    chat.switchTo('c-1');
    await settle();
    expect(chat.pendingActions().length).toBe(1);

    chat.approvePending({ approved: ['tc-1'], typedNames: { 'tc-1': 'my-api' } });
    await settle();
    expect(sent()).toEqual({
      conversationId: 'c-1',
      approvedToolCallIds: ['tc-1'],
      typedNames: { 'tc-1': 'my-api' },
    });
  });

  it('drops a chat that is no longer there', async () => {
    api.assistantConversationsControllerList.and.returnValue(of([kept()]) as never);
    api.assistantConversationsControllerGet.and.returnValue(
      throwError(() => new HttpErrorResponse({ status: 404, error: { message: 'Gone.' } })),
    );
    const chat = await service();
    chat.switchTo('c-1');
    await settle();
    expect(chat.conversations().some((c) => c.id === 'c-1')).toBe(false);
    expect(chat.error()).toBe('Gone.');
  });

  it('keeps the chat of a demo visit in the page only', async () => {
    holdsToken = true;
    fetched.and.returnValues(
      Promise.resolve(stream(done('Hello', [{ role: 'user', content: 'Hi' }]))),
      Promise.resolve(stream(done('Bye'))),
    );
    const chat = await service();
    chat.send('Hi');
    await settle();
    chat.send('And now?');
    await settle();

    expect(api.assistantConversationsControllerList).not.toHaveBeenCalled();
    expect(api.assistantConversationsControllerCreate).not.toHaveBeenCalled();
    expect(sent(1).conversationId).toBeUndefined();
    expect(sent(1).messages.map((m: { content: string }) => m.content)).toEqual([
      'Hi',
      'Hello',
      'And now?',
    ]);
  });
});
