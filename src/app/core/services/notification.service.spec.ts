import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { NotificationService } from './notification.service';
import { AuthService } from './auth.service';
import { InboxStore } from './inbox.store';
import { UserEventsService } from './user-events.service';
import { AppRuntimeWebSocketService } from '../../features/service/app-runtime-websocket.service';
import { ClusterIssuerWebSocketService } from '../../features/service/cluster-issuer-websocket.service';

const stored = (title: string) =>
  JSON.stringify([
    {
      id: title,
      title,
      type: 'warning',
      read: false,
      createdAt: new Date().toISOString(),
      source: 'websocket',
      ttl: 24 * 60 * 60 * 1000,
    },
  ]);

describe('NotificationService', () => {
  let currentUser: ReturnType<typeof signal<{ userId: string } | null>>;
  let userEvents: jasmine.SpyObj<UserEventsService>;
  const hasInbox = signal(true);

  beforeEach(() => {
    localStorage.clear();
    currentUser = signal<{ userId: string } | null>(null);
    userEvents = jasmine.createSpyObj<UserEventsService>('UserEventsService', [
      'connect',
      'disconnect',
      'onGithubConnected',
    ]);
    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: { currentUser } },
        { provide: UserEventsService, useValue: userEvents },
        { provide: InboxStore, useValue: { available: hasInbox } },
        { provide: AppRuntimeWebSocketService, useValue: {} },
        { provide: ClusterIssuerWebSocketService, useValue: {} },
      ],
    });
  });

  afterEach(() => localStorage.clear());

  function start(): NotificationService {
    const service = TestBed.inject(NotificationService);
    TestBed.tick();
    return service;
  }

  it('drops the bell every account on this browser used to share', () => {
    localStorage.setItem('flui-notifications', stored('Sign-in from a new address'));
    currentUser.set({ userId: 'member' });
    const service = start();

    expect(localStorage.getItem('flui-notifications')).toBeNull();
    expect(service.notifications()).toEqual([]);
  });

  it('shows the signed-in person their own bell and keeps new notices under their name', () => {
    localStorage.setItem('flui-notifications:admin', stored('Sign-in from a new address'));
    localStorage.setItem('flui-notifications:member', stored('Build completed'));
    currentUser.set({ userId: 'member' });
    const service = start();

    expect(service.notifications().map((n) => n.title)).toEqual(['Build completed']);
    expect(userEvents.connect).toHaveBeenCalledWith('member');

    service.add({ title: 'Rollout completed', source: 'websocket', type: 'success' });
    TestBed.tick();
    expect(localStorage.getItem('flui-notifications:member')).toContain('Rollout completed');
    expect(localStorage.getItem('flui-notifications:admin')).not.toContain('Rollout completed');
  });

  it('leaves to the Inbox what it tells on every device, and tells it here to who has none', () => {
    currentUser.set({ userId: 'member' });
    const service = start();
    const built = { title: 'Build completed', type: 'success', source: 'websocket' } as const;

    hasInbox.set(true);
    service.add({ ...built, inInbox: true });
    expect(service.notifications()).toEqual([]);

    hasInbox.set(false);
    service.add({ ...built, inInbox: true });
    expect(service.notifications().map((n) => n.title)).toEqual(['Build completed']);
    hasInbox.set(true);
  });

  it('leaves nothing of a person who signs out to the next account', () => {
    localStorage.setItem('flui-notifications:admin', stored('Sign-in from a new address'));
    currentUser.set({ userId: 'admin' });
    const service = start();
    expect(service.notifications().length).toBe(1);

    currentUser.set(null);
    TestBed.tick();
    expect(service.notifications()).toEqual([]);
    expect(localStorage.getItem('flui-notifications:admin')).toBeNull();
    expect(userEvents.disconnect).toHaveBeenCalled();

    currentUser.set({ userId: 'member' });
    TestBed.tick();
    expect(service.notifications()).toEqual([]);
    expect(userEvents.connect).toHaveBeenCalledWith('member');
  });
});
