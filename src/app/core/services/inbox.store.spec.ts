import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Subject, of, throwError } from 'rxjs';
import { InboxService } from '../api/api/inbox.service';
import { InboxItemDto } from '../api/model/inboxItemDto';
import { AuthService } from './auth.service';
import { InboxStore } from './inbox.store';
import { SandboxService } from './sandbox.service';
import { UserEventsService } from './user-events.service';

const item = (id: string, over: Partial<InboxItemDto> = {}): InboxItemDto => ({
  id,
  kind: 'operation',
  state: 'done',
  tone: 'success',
  title: id,
  read: false,
  archived: false,
  createdAt: '2026-12-27T10:00:00Z',
  changedAt: '2026-12-27T10:00:00Z',
  ...over,
});
const inbox = (...items: InboxItemDto[]) => ({
  unread: items.filter((i) => !i.read).length,
  waiting: items.filter((i) => i.state === 'waiting').length,
  items,
});
const settled = () => new Promise((resolve) => setTimeout(resolve));

describe('InboxStore', () => {
  const user = signal<{ userId: string } | null>(null);
  const visitor = signal(false);
  const connected = signal(false);
  let changed: () => void;
  let api: jasmine.SpyObj<InboxService>;

  beforeEach(() => {
    user.set(null);
    visitor.set(false);
    connected.set(false);
    api = jasmine.createSpyObj<InboxService>('InboxService', [
      'inboxControllerList',
      'inboxControllerRead',
      'inboxControllerArchive',
      'inboxControllerUnarchive',
      'inboxControllerRemove',
    ]);
    api.inboxControllerList.and.returnValue(of(inbox(item('a'))) as never);
    TestBed.configureTestingModule({
      providers: [
        { provide: InboxService, useValue: api },
        { provide: AuthService, useValue: { currentUser: user } },
        { provide: SandboxService, useValue: { visitor } },
        {
          provide: UserEventsService,
          useValue: {
            isConnected: connected,
            onInboxChanged: (cb: () => void) => {
              changed = cb;
              return () => undefined;
            },
          },
        },
      ],
    });
  });

  async function start(who = 'ada'): Promise<InboxStore> {
    user.set({ userId: who });
    const store = TestBed.inject(InboxStore);
    TestBed.tick();
    await settled();
    return store;
  }

  it('reads again when the server says so, once for several changes', async () => {
    const store = await start();
    expect(store.items().map((i) => i.id)).toEqual(['a']);
    api.inboxControllerList.calls.reset();
    api.inboxControllerList.and.returnValue(of(inbox(item('b'), item('a'))) as never);
    changed();
    changed();
    changed();
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(api.inboxControllerList).toHaveBeenCalledTimes(1);
    expect(store.unread()).toBe(2);
  });

  it('reads what it missed when the connection comes back', async () => {
    const store = await start();
    api.inboxControllerList.and.returnValue(of(inbox(item('missed'))) as never);
    connected.set(true);
    TestBed.tick();
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(store.items()[0].id).toBe('missed');
  });

  it('keeps what it had and says it may be old when it cannot read', async () => {
    const store = await start();
    api.inboxControllerList.and.returnValue(throwError(() => ({ status: 0 })) as never);
    await store.load();
    expect(store.stale()).toBeTrue();
    expect(store.items().length).toBe(1);
  });

  it('shows nothing of one person to the next, not even an answer still on its way', async () => {
    const late = new Subject<unknown>();
    const store = await start();
    api.inboxControllerList.and.returnValue(late as never);
    void store.load();
    api.inboxControllerList.and.returnValue(of(inbox()) as never);
    user.set({ userId: 'bob' });
    TestBed.tick();
    expect(store.items()).toEqual([]);
    late.next(inbox(item('of-ada')));
    late.complete();
    await settled();
    expect(store.items()).toEqual([]);
    expect(store.unread()).toBe(0);
  });

  it('puts a change that was refused back as the server has it, and says why', async () => {
    api.inboxControllerList.and.returnValue(of(inbox(item('q', { state: 'waiting' }))) as never);
    const store = await start();
    api.inboxControllerRemove.and.returnValue(
      throwError(() => ({ status: 409, error: { message: 'Answer it, or archive it.' } })) as never,
    );
    await store.remove('q');
    expect(store.items().map((i) => i.id)).toEqual(['q']);
    expect(store.problem()).toBe('Answer it, or archive it.');
  });

  it('keeps the bell on what is new while the page shows the archive', async () => {
    const store = await start();
    api.inboxControllerList.and.callFake(((view: string) =>
      of(
        view === 'archived' ? inbox(item('old', { archived: true })) : inbox(item('a')),
      )) as never);
    store.show('archived');
    await settled();
    expect(store.items().map((i) => i.id)).toEqual(['old']);
    expect(store.latest().map((i) => i.id)).toEqual(['a']);
  });

  it('asks for nothing on behalf of a visitor', async () => {
    visitor.set(true);
    const store = await start();
    expect(api.inboxControllerList).not.toHaveBeenCalled();
    expect(store.available()).toBeFalse();
  });
});
