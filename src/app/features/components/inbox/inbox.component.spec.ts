import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { InboxItemDto } from '../../../core/api/model/inboxItemDto';
import { InboxStore, InboxView } from '../../../core/services/inbox.store';
import { NotifyChoicesService } from '../../../core/services/notify-choices.service';
import { NotificationService } from '../../../core/services/notification.service';
import { NotificationPanelComponent } from '../../../layout/components/notifications/notification-panel.component';
import { InboxItemComponent } from './inbox-item.component';
import { InboxComponent } from './inbox.component';

const item = (over: Partial<InboxItemDto> = {}): InboxItemDto => ({
  id: 'a',
  kind: 'operation',
  state: 'failed',
  tone: 'error',
  title: 'shop: installation failed',
  read: false,
  archived: false,
  createdAt: '2026-12-27T10:00:00Z',
  changedAt: '2026-12-27T10:00:00Z',
  ...over,
});

describe('Inbox on screen', () => {
  let store: ReturnType<typeof fakeStore>;
  const choices = { available: signal(true) };
  const fakeStore = () => ({
    items: signal<InboxItemDto[]>([]),
    latest: signal<InboxItemDto[]>([]),
    unread: signal(0),
    waiting: signal(0),
    view: signal<InboxView>('inbox'),
    readAt: signal<Date | null>(new Date()),
    stale: signal(false),
    problem: signal<string | null>(null),
    available: signal(true),
    ...jasmine.createSpyObj('InboxStore', [
      'show',
      'load',
      'markRead',
      'archive',
      'unarchive',
      'remove',
    ]),
  });

  beforeEach(() => {
    store = fakeStore();
    choices.available.set(true);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: InboxStore, useValue: store },
        { provide: NotifyChoicesService, useValue: choices },
        { provide: ActivatedRoute, useValue: { data: of({ view: 'waiting' }) } },
        {
          provide: NotificationService,
          useValue: { notifications: signal([]), unreadCount: signal(0), markAllRead: () => null },
        },
      ],
    });
  });

  function draw(of: InboxItemDto) {
    const fixture = TestBed.createComponent(InboxItemComponent);
    fixture.componentRef.setInput('item', of);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const press = (label: string) =>
      el.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)?.click();
    return { fixture, el, press };
  }
  function page() {
    const fixture = TestBed.createComponent(InboxComponent);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  const asked = { kind: 'request', state: 'waiting', tone: 'warning' } as const;

  it('keeps all of a request whose title was cut, closed', () => {
    const clause = 'the data of "db"';
    const { el } = draw(
      item({
        ...asked,
        title: 'Copy shop — the da…',
        sentence: `copy shop — ${clause}`,
        clause,
      }),
    );
    expect(el.textContent).toContain('Copy shop');
    expect(el.textContent).not.toContain('…');
    const details = el.querySelector('details')!;
    expect(details.open).toBeFalse();
    expect(details.textContent).toContain('The data of "db"');
  });

  it('says the risk and the place of a request before it is opened', () => {
    const { el } = draw(
      item({
        ...asked,
        title: 'Copy Shop — staging',
        risks: [{ code: 'x', message: 'Anybody can open it.', level: 'risk' }],
        destination: { project: 'Trials', cluster: 'second', sameAsOriginal: false },
      }),
    );
    expect(el.textContent).toContain('Copy Shop — staging');
    expect(el.querySelector('[data-testid="request-risk"]')?.textContent).toContain('Anybody');
    expect(el.textContent).toContain('Trials, second');
    expect(el.querySelector('details')).toBeNull();
  });

  it('says neither once the request is answered', () => {
    const { el } = draw(
      item({
        kind: 'request',
        state: 'done',
        title: 'Copy Shop — staging',
        risks: [{ code: 'x', message: 'Anybody can open it.', level: 'risk' }],
        destination: { project: 'Trials', cluster: 'second', sameAsOriginal: false },
      }),
    );
    expect(el.textContent).toContain('Copy Shop — staging');
    expect(el.textContent).not.toContain('Anybody can open it.');
    expect(el.textContent).not.toContain('Trials');
  });

  it('puts a request away without offering to delete it', () => {
    const { el, press } = draw(item({ kind: 'request', state: 'waiting' }));
    expect(el.textContent).toContain('Needs your answer');
    expect(el.querySelector('button[aria-label="Delete"]')).toBeNull();
    press('Archive');
    expect(store['archive']).toHaveBeenCalledOnceWith(['a']);
  });

  it('brings an archived item back, and deletes one that is over', () => {
    const { press } = draw(item({ archived: true }));
    press('Move back to the Inbox');
    press('Delete');
    expect(store['unarchive']).toHaveBeenCalledOnceWith(['a']);
    expect(store['remove']).toHaveBeenCalledOnceWith('a');
  });

  it('offers the choice of notifications only to who can make one', () => {
    const bell = () =>
      draw(item({ applicationId: 'app' })).el.querySelector('[data-testid="item-notify"]');
    expect(bell()).not.toBeNull();
    choices.available.set(false);
    expect(bell()).toBeNull();
  });

  it('keeps the query of the page it points to', () => {
    const { el } = draw(item({ link: '/apps/1/view?tab=logs', linkLabel: 'See the logs' }));
    const link = el.querySelector('a')!;
    expect(link.getAttribute('href')).toBe('/apps/1/view?tab=logs');
    expect(link.textContent).toBe('See the logs');
  });

  it('shows the view its address names', () => {
    page();
    expect(store['show']).toHaveBeenCalledOnceWith('waiting');
  });

  it('says that what it shows may be old, and keeps showing it', () => {
    store.items.set([item()]);
    store.stale.set(true);
    const el = page();
    expect(el.querySelector('[data-testid="inbox-stale"]')?.textContent).toContain(
      'This may be out of date',
    );
    expect(el.querySelectorAll('app-inbox-item').length).toBe(1);
  });

  it('never says "nothing new" before it has been told so', () => {
    store.readAt.set(null);
    expect(page().textContent).not.toContain('Nothing new');
    store.stale.set(true);
    expect(page().textContent).toContain('Could not load your Inbox');
  });

  it('counts in the bell what the Inbox holds', () => {
    store.latest.set([item()]);
    store.unread.set(1);
    store.waiting.set(2);
    const fixture = TestBed.createComponent(NotificationPanelComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const bell = el.querySelector<HTMLButtonElement>('button')!;
    expect(bell.getAttribute('aria-label')).toBe('Notifications, 1 unread');
    bell.click();
    fixture.detectChanges();
    expect(el.textContent).toContain('shop: installation failed');
    expect(el.textContent).toContain('2 waiting for you');
  });
});
