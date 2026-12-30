import { Type, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { mergeMap, of, throwError, timer } from 'rxjs';
import { NotificationsComponent } from '../../features/components/account/notifications.component';
import { NotifyDialogService } from '../../features/components/notify/notify-dialog.service';
import { AgentKeyApplicationsService } from '../../features/components/settings/agent-keys/agent-key-applications.service';
import { AgentKeyProjectsService } from '../../features/components/settings/agent-keys/agent-key-projects.service';
import { NotificationsScreen } from '../../phone/screens/notifications.screen';
import { AccountService } from '../api/api/account.service';
import { AlertsService } from '../api/api/alerts.service';
import { LayoutService } from './layout.service';
import { NotifyChoicesService } from './notify-choices.service';
import { PushService } from './push.service';

/** Not at once: what was chosen is on the page meanwhile, as it is in a browser. */
const failing = () => timer(5).pipe(mergeMap(() => throwError(() => new Error('no'))));

const account = {
  notificationTopicsControllerTold: jasmine.createSpy('told'),
  notificationTopicsControllerChoose: jasmine.createSpy('choose'),
  notificationTopicsControllerChooseSolved: jasmine.createSpy('solved'),
  emailChoicesControllerChoose: jasmine.createSpy('email'),
  accountSessionsControllerList: jasmine.createSpy('sessions'),
  pushControllerTurnOffOther: jasmine.createSpy('mute'),
};
const alerts = {
  alertDestinationsControllerList: jasmine.createSpy('list'),
  alertDestinationsControllerUpdate: jasmine.createSpy('update'),
  alertDestinationsControllerSetAdmins: jasmine.createSpy('admins'),
  alertDestinationsControllerCreate: jasmine.createSpy('create'),
};
const push = {
  status: signal('off'),
  names: signal(true),
  busy: signal(false),
  known: signal(true),
  problem: signal<string | null>(null),
  look: jasmine.createSpy('look'),
  turnOn: jasmine.createSpy('on'),
  turnOff: jasmine.createSpy('off'),
};
const dialog = { open: jasmine.createSpy('open') };
const chosen = signal<object[]>([]);

const topic = (name: string, over: object = {}) => ({
  topic: name,
  label: `About ${name}`,
  hint: `Hint of ${name}`,
  devices: true,
  byEmail: 'now',
  onlyWarnings: false,
  ...over,
});
const answer = (topics: object[], over: object = {}) =>
  account.notificationTopicsControllerTold.and.returnValue(
    of({ emailAvailable: true, emailWarnings: true, solved: 'email', topics, ...over }),
  );

async function shown(page: Type<unknown>, query: Record<string, string> = {}) {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: AccountService, useValue: account },
      { provide: AlertsService, useValue: alerts },
      { provide: PushService, useValue: push },
      { provide: LayoutService, useValue: { narrow: () => false } },
      { provide: NotifyDialogService, useValue: dialog },
      {
        provide: NotifyChoicesService,
        useValue: { chosen, available: () => true, load: () => Promise.resolve() },
      },
      {
        provide: AgentKeyApplicationsService,
        useValue: {
          list: () =>
            of([
              { id: 'a1', name: 'shop', category: 'user' },
              { id: 'a2', name: 'lab-web', category: 'user' },
              { id: 'a3', name: 'traefik', category: 'system' },
            ]),
        },
      },
      {
        provide: AgentKeyProjectsService,
        useValue: { list: () => of([{ id: 'p1', name: 'Lab' }]) },
      },
      {
        provide: ActivatedRoute,
        useValue: { snapshot: { queryParamMap: convertToParamMap(query) } },
      },
    ],
  });
  const fixture = TestBed.createComponent(page);
  fixture.autoDetectChanges();
  const settle = async () => {
    await new Promise((done) => setTimeout(done, 20));
    await fixture.whenStable();
  };
  await settle();
  const el = fixture.nativeElement as HTMLElement;
  const at = <T extends HTMLElement>(id: string, within: ParentNode = el) =>
    within.querySelector<T>(`[data-testid="${id}"]`);
  const row = (key: string) => el.querySelector<HTMLElement>(`[data-key="${key}"]`);
  const press = async (what: HTMLElement | null) => {
    what!.click();
    await settle();
  };
  const pick = async (select: HTMLElement | null, value: string) => {
    (select as HTMLSelectElement).value = value;
    select!.dispatchEvent(new Event('change'));
    await settle();
  };
  return { el, at, row, press, pick, settle };
}

beforeEach(() => {
  for (const spy of [...Object.values(account), ...Object.values(alerts)]) {
    spy.calls.reset();
    spy.and.returnValue(of({}));
  }
  for (const spy of [push.turnOn, push.turnOff, dialog.open]) spy.calls.reset();
  push.look.and.resolveTo();
  push.status.set('off');
  chosen.set([]);
  account.accountSessionsControllerList.and.returnValue(of([]));
  alerts.alertDestinationsControllerList.and.returnValue(
    of([
      {
        id: 'd1',
        kind: 'email',
        target: 'oncall@example.test',
        minSeverity: 'critical',
        enabled: true,
      },
      {
        id: 'd2',
        kind: 'webhook',
        target: 'https://chat.example.test/x/secret',
        minSeverity: 'warning',
        enabled: true,
        lastError: 'HTTP 500',
      },
    ]),
  );
});

const pages: [string, Type<unknown>][] = [
  ['on a computer', NotificationsComponent],
  ['on a phone', NotificationsScreen],
];

for (const [where, page] of pages) {
  describe(`what reaches a person, ${where}`, () => {
    it('keeps the installation to who runs it', async () => {
      answer([topic('applications'), topic('backups')]);
      const { row, at } = await shown(page);
      expect(row('backups')).not.toBeNull();
      expect(at('also')).toBeNull();
      expect(alerts.alertDestinationsControllerList).not.toHaveBeenCalled();
    });

    it('shows the address an email was sent to, never the whole of a webhook', async () => {
      answer([topic('servers')]);
      const { row, el } = await shown(page, { address: 'd1' });
      expect(row('d1')!.dataset['asked']).toBe('true');
      expect(row('d2')!.textContent).toContain('chat.example.test');
      expect(el.textContent).not.toContain('secret');
    });

    it('explains an email this person cannot stop', async () => {
      answer([topic('applications')]);
      expect((await shown(page, { address: 'd1' })).el.textContent).toContain(
        'Only who runs the installation can stop that email',
      );
    });

    it('says when Flui does not answer, and tries again', async () => {
      account.notificationTopicsControllerTold.and.returnValue(throwError(() => new Error('no')));
      const { el, press, row } = await shown(page);
      expect(el.textContent).toContain('Flui did not answer');
      answer([topic('applications')]);
      await press(
        [...el.querySelectorAll('button')].find((b) => /try again/i.test(b.textContent ?? ''))!,
      );
      expect(row('applications')).not.toBeNull();
    });

    it('opens what was chosen for one app', async () => {
      answer([topic('applications')]);
      chosen.set([{ about: 'application', id: 'a1', name: 'shop', level: 'nothing' }]);
      const { at, press } = await shown(page);
      expect(at('notify-choice')!.textContent).toContain('Nothing');
      await press(at('notify-choice'));
      expect(dialog.open).toHaveBeenCalledOnceWith('application', 'a1');
    });
  });
}

describe('the notifications page', () => {
  const page = NotificationsComponent;

  it('opens on what the email was about and changes how it comes', async () => {
    answer([topic('servers'), topic('sign-in-attempts', { onlyWarnings: true, devices: false })], {
      emailWarnings: false,
    });
    const { row, at, press, pick } = await shown(page, { about: 'sign-in-attempts' });
    const asked = row('sign-in-attempts')!;
    expect(asked.dataset['asked']).toBe('true');
    expect(document.activeElement).toBe(at('by-email', asked));
    expect(asked.textContent).toContain('Administrators are not emailed warnings');

    await pick(at('by-email', asked), 'daily');
    expect(account.emailChoicesControllerChoose).toHaveBeenCalledOnceWith('sign-in-attempts', {
      how: 'daily',
    });
    await press(at('on-devices', asked));
    expect(account.notificationTopicsControllerChoose).toHaveBeenCalledOnceWith(
      'sign-in-attempts',
      { on: true },
    );
  });

  it('has no daily report of the week, and no email about questions', async () => {
    answer([topic('questions', { byEmail: undefined }), topic('weekly-report')]);
    const { row, at } = await shown(page);
    expect(at('by-email', row('questions')!)).toBeNull();
    const choices = [...at('by-email', row('weekly-report')!)!.querySelectorAll('option')];
    expect(choices.map((o) => o.textContent?.trim())).toEqual(['Every Monday', 'Never']);
  });

  it('chooses how one hears that a problem is over', async () => {
    answer([topic('applications')], { solved: 'inbox' });
    const { at, pick } = await shown(page);
    expect((at('solved') as HTMLSelectElement).value).toBe('inbox');
    await pick(at('solved'), 'same');
    expect(account.notificationTopicsControllerChooseSolved).toHaveBeenCalledOnceWith({
      solved: 'same',
    });
  });

  it('does not call a saved change undone when the page cannot be read again', async () => {
    answer([topic('applications')]);
    const { el, at, press } = await shown(page);
    account.notificationTopicsControllerTold.and.returnValue(throwError(() => new Error('no')));
    await press(at('on-devices'));
    expect(el.textContent).toContain('Saved, but Flui did not answer');

    account.notificationTopicsControllerChoose.and.returnValue(throwError(() => new Error('no')));
    await press(at('on-devices'));
    expect(el.textContent).toContain('That did not work. Try again.');
  });

  it('goes back to what is true when a choice could not be saved', async () => {
    answer([topic('servers')]);
    account.emailChoicesControllerChoose.and.returnValue(failing());
    const { el, at, pick } = await shown(page);
    await pick(at('by-email'), 'never');
    expect((at('by-email') as HTMLSelectElement).value).toBe('now');
    expect(el.textContent).toContain('That did not work');
  });

  it('does not say an address is not theirs when the addresses could not be read', async () => {
    answer([topic('servers')]);
    alerts.alertDestinationsControllerList.and.returnValue(throwError(() => new Error('no')));
    const { el, at } = await shown(page, { address: 'd1' });
    expect(at('unlisted')).not.toBeNull();
    expect(el.textContent).not.toContain('Only who runs the installation');
  });

  it('shows the signing key of a new webhook, once', async () => {
    answer([topic('servers')]);
    alerts.alertDestinationsControllerCreate.and.returnValue(of({ id: 'd3', secret: 'whsec-1' }));
    const { at, press, settle } = await shown(page);
    await press(at('also-add'));
    const form = at('also-form')!;
    const kind = form.querySelector('select')!;
    kind.value = 'webhook';
    kind.dispatchEvent(new Event('change'));
    const input = form.querySelector('input')!;
    input.value = ' https://x.example.test ';
    input.dispatchEvent(new Event('input'));
    await settle();
    await press(form.querySelector('button'));
    expect(alerts.alertDestinationsControllerCreate).toHaveBeenCalledOnceWith({
      kind: 'webhook',
      target: 'https://x.example.test',
    });
    expect(at('also-secret')!.textContent).toContain('whsec-1');
    expect(at('also-form')).toBeNull();
    await press(at('also-add'));
    expect(at('also-secret')).toBeNull();
  });

  it('offers the apps and projects nothing was chosen for', async () => {
    answer([topic('applications')]);
    chosen.set([{ about: 'application', id: 'a1', name: 'shop', level: 'nothing' }]);
    const { at, press, pick } = await shown(page);
    await press(at('different-add'));
    const names = [...at('different-pick')!.querySelectorAll('option')].map((o) =>
      o.textContent?.trim(),
    );
    expect(names).toEqual(['Choose one', 'lab-web', 'Lab']);
    await pick(at('different-pick'), 'project:p1');
    expect(dialog.open).toHaveBeenCalledOnceWith('project', 'p1');
    expect(at('different-pick')).toBeNull();
  });

  it('turns this browser on and another one off', async () => {
    answer([topic('applications')]);
    const now = new Date().toISOString();
    const session = { lastSeenAt: now, current: false, notifications: true };
    account.accountSessionsControllerList.and.returnValue(
      of([
        { ...session, id: 's1', device: 'Chrome on Mac', current: true, notifications: false },
        { ...session, id: 's2', device: 'Safari on iPhone' },
        { ...session, id: 's3', device: 'Firefox', notifications: false },
      ]),
    );
    const { el, at, press } = await shown(page);
    expect(at('this-device')!.textContent).toContain('Chrome on Mac');
    expect(el.querySelectorAll('[data-testid="other-device"]')).toHaveSize(1);
    await press(at('push'));
    expect(push.turnOn).toHaveBeenCalled();
    await press(at('mute'));
    expect(account.pushControllerTurnOffOther).toHaveBeenCalledOnceWith('s2');
  });

  it('says why this browser cannot ring', async () => {
    answer([topic('applications')]);
    push.status.set('blocked');
    const { at } = await shown(page);
    expect(at('this-device')!.textContent).toContain('Blocked');
    expect(at('push')).toBeNull();
  });
});

describe('the notifications screen', () => {
  const page = NotificationsScreen;

  it('opens the kind the email was about, and saves what is touched', async () => {
    answer([topic('servers'), topic('sign-in-attempts')]);
    const { el, at, press } = await shown(page, { about: 'sign-in-attempts' });
    expect(el.querySelector('[role=dialog]')!.getAttribute('aria-label')).toBe(
      'About sign-in-attempts',
    );
    answer([topic('servers'), topic('sign-in-attempts', { byEmail: 'never' })]);
    await press(at('email-never'));
    expect(account.emailChoicesControllerChoose).toHaveBeenCalledOnceWith('sign-in-attempts', {
      how: 'never',
    });
    expect((at('email-never') as HTMLInputElement).checked).toBeTrue();
    await press(at('topic-done'));
    expect(el.querySelector('[role=dialog]')).toBeNull();
  });

  it('goes back to what is true when a choice could not be saved', async () => {
    answer([topic('servers')], { solved: 'email' });
    account.notificationTopicsControllerChooseSolved.and.returnValue(failing());
    const { el, at, press } = await shown(page);
    await press(at('solved'));
    await press(at('solved-inbox'));
    expect((at('solved-email') as HTMLInputElement).checked).toBeTrue();
    expect((at('solved-inbox') as HTMLInputElement).checked).toBeFalse();
    expect(el.querySelector('[role=dialog] [role=alert]')).not.toBeNull();
  });

  it('says where each kind arrives', async () => {
    answer([
      topic('questions', { byEmail: undefined }),
      topic('finished-work', { byEmail: undefined, devices: false }),
      topic('servers', { byEmail: 'daily', devices: false }),
    ]);
    const { row } = await shown(page);
    expect(row('questions')!.textContent).toContain('On your devices');
    expect(row('finished-work')!.textContent).toContain('Inbox only');
    expect(row('servers')!.textContent).toContain('In one email');
    expect(row('servers')!.textContent).not.toContain('Inbox only');
  });

  it('turns an address off, and the warnings to administrators on', async () => {
    answer([topic('servers')], { emailWarnings: false });
    const { row, press } = await shown(page);
    await press(row('d1')!.querySelector('button'));
    expect(alerts.alertDestinationsControllerUpdate).toHaveBeenCalledOnceWith('d1', {
      enabled: false,
    });
    await press(row('administrators')!.querySelector('button'));
    expect(alerts.alertDestinationsControllerSetAdmins).toHaveBeenCalledOnceWith({
      warnings: true,
    });
  });

  it('has the switch of this phone, or says how to have it', async () => {
    answer([topic('applications')]);
    push.status.set('on');
    const { at, press, settle } = await shown(page);
    await press(at('push-names'));
    expect(push.turnOn).toHaveBeenCalledOnceWith(false);
    await press(at('push'));
    expect(push.turnOff).toHaveBeenCalled();
    push.status.set('install');
    await settle();
    expect(at('push')).toBeNull();
    expect(at('push-not')!.textContent).toContain('home screen');
  });
});
