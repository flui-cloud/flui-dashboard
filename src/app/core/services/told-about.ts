import { Injectable, computed, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { Observable, firstValueFrom } from 'rxjs';
import { AccountService } from '../api/api/account.service';
import { AlertsService } from '../api/api/alerts.service';
import { AlertDestinationDto } from '../api/model/alertDestinationDto';
import { CreateAlertDestinationDto } from '../api/model/createAlertDestinationDto';
import { EmailTopicDto } from '../api/model/emailTopicDto';
import { NotificationTopicDto } from '../api/model/notificationTopicDto';
import { NotificationTopicsDto } from '../api/model/notificationTopicsDto';

type State = 'coming' | 'here' | 'failed';
type Edit = (chosen: NotificationTopicsDto) => NotificationTopicsDto;
export type EmailHow = NotificationTopicDto.ByEmailEnum;
export type Solved = NotificationTopicsDto.SolvedEnum;

/** Somebody or something else that hears about the installation. */
export interface AlsoSent {
  /** What the link in an email names. `administrators` has no address. */
  readonly key: string;
  readonly label: string;
  readonly kind: 'admins' | 'email' | 'webhook';
  readonly warnings: boolean;
  readonly on: boolean;
  /** Why the last delivery did not arrive. */
  readonly failed: string | null;
}

export const EMAIL_CHOICES: readonly { value: EmailHow; label: string; note?: string }[] = [
  { value: 'now', label: 'At once' },
  { value: 'daily', label: 'Once a day', note: 'One email with all of it' },
  { value: 'never', label: 'Never' },
];
const WEEKLY: typeof EMAIL_CHOICES = [
  { value: 'now', label: 'Every Monday' },
  { value: 'never', label: 'Never' },
];
export const SOLVED_CHOICES: readonly { value: Solved; label: string }[] = [
  { value: 'email', label: 'By email' },
  { value: 'same', label: 'By email and on your devices' },
  { value: 'inbox', label: 'Only in the Inbox' },
];

const FAILED = 'That did not work. Try again.';
const UNREAD = 'Saved, but Flui did not answer after that. Open the page again.';

/** What reaches the signed-in person besides the Inbox, and for who runs the installation, who else hears of it. One for each page. */
@Injectable()
export class ToldAbout {
  private readonly account = inject(AccountService);
  private readonly alerts = inject(AlertsService);
  private readonly address = inject(ActivatedRoute).snapshot.queryParamMap.get('address');

  private readonly chosen = signal<NotificationTopicsDto | null>(null);
  private readonly addresses = signal<readonly AlertDestinationDto[]>([]);
  private readonly _state = signal<State>('coming');
  private readonly _busy = signal(false);
  private readonly _problem = signal<string | null>(null);
  private readonly _unlisted = signal(false);
  private last: Promise<unknown> = Promise.resolve();
  private pending = 0;

  readonly state = this._state.asReadonly();
  readonly busy = this._busy.asReadonly();
  readonly problem = this._problem.asReadonly();
  /** The other addresses exist and could not be read. */
  readonly unlisted = this._unlisted.asReadonly();
  readonly sends = computed(() => this.chosen()?.emailAvailable ?? true);
  readonly topics = computed(() => this.chosen()?.topics ?? []);
  readonly solved = computed(() => this.chosen()?.solved ?? 'email');
  readonly solvedLabel = computed(
    () => SOLVED_CHOICES.find((one) => one.value === this.solved())?.label ?? '',
  );
  /** For the whole installation, so only for who runs it. */
  readonly runsIt = computed(() => this.topics().some(({ topic }) => topic === 'servers'));

  readonly alsoSent = computed<AlsoSent[]>(() => {
    const chosen = this.chosen();
    if (!chosen || !this.runsIt()) return [];
    return [
      {
        key: 'administrators',
        label: 'Administrators',
        kind: 'admins',
        warnings: chosen.emailWarnings,
        on: true,
        failed: null,
      },
      ...this.addresses().map(
        ({ id, target, kind, minSeverity, enabled, lastError }): AlsoSent => ({
          key: id,
          label: kind === 'webhook' ? hostOf(target) : target,
          kind,
          warnings: minSeverity === 'warning',
          on: enabled,
          failed: lastError ?? null,
        }),
      ),
    ];
  });

  /** A link from an email to an address this person cannot stop, or that is gone. */
  readonly notTheirs = computed(() => {
    const { address } = this;
    return (
      !!address &&
      this._state() === 'here' &&
      !this._unlisted() &&
      !this.alsoSent().some((one) => one.key === address)
    );
  });

  async load(): Promise<void> {
    try {
      const chosen = await firstValueFrom(this.account.notificationTopicsControllerTold());
      const runsIt = chosen.topics.some(({ topic }) => topic === 'servers');
      const added = runsIt
        ? await firstValueFrom(this.alerts.alertDestinationsControllerList()).catch(() => null)
        : [];
      this._unlisted.set(!added);
      if (added) this.addresses.set(added);
      this.chosen.set(chosen);
      this._state.set('here');
    } catch {
      if (this._state() === 'here') this._problem.set(UNREAD);
      else this._state.set('failed');
    }
  }

  emailsOf({ topic }: NotificationTopicDto): typeof EMAIL_CHOICES {
    return topic === 'weekly-report' ? WEEKLY : EMAIL_CHOICES;
  }

  /** Why an email that is chosen does not come. */
  unheard({ byEmail, onlyWarnings }: NotificationTopicDto): string | null {
    if (!byEmail || byEmail === 'never' || !onlyWarnings) return null;
    return this.chosen()?.emailWarnings ? null : 'Administrators are not emailed warnings';
  }

  onDevices(topic: NotificationTopicDto, on: boolean): Promise<boolean> {
    return this.save(this.account.notificationTopicsControllerChoose(topic.topic, { on }), {
      now: withTopic({ ...topic, devices: on }),
      undo: withTopic(topic),
    });
  }

  byEmail(topic: NotificationTopicDto, how: EmailHow): Promise<boolean> {
    return this.save(
      this.account.emailChoicesControllerChoose(topic.topic as EmailTopicDto.TopicEnum, { how }),
      { now: withTopic({ ...topic, byEmail: how }), undo: withTopic(topic) },
    );
  }

  whenSolved(solved: Solved): Promise<boolean> {
    const before = this.solved();
    return this.save(this.account.notificationTopicsControllerChooseSolved({ solved }), {
      now: (chosen) => ({ ...chosen, solved }),
      undo: (chosen) => ({ ...chosen, solved: before }),
    });
  }

  /** Only what is critical, or warnings too. */
  warn({ key, kind }: AlsoSent, warnings: boolean): Promise<boolean> {
    return this.save<unknown>(
      kind === 'admins'
        ? this.alerts.alertDestinationsControllerSetAdmins({ warnings })
        : this.alerts.alertDestinationsControllerUpdate(key, {
            minSeverity: warnings ? 'warning' : 'critical',
          }),
    );
  }

  turn({ key }: AlsoSent, enabled: boolean): Promise<boolean> {
    return this.save(this.alerts.alertDestinationsControllerUpdate(key, { enabled }));
  }

  remove({ key }: AlsoSent): Promise<boolean> {
    return this.save(this.alerts.alertDestinationsControllerRemove(key));
  }

  /** The secret of a webhook is said once, here. */
  async add(what: CreateAlertDestinationDto): Promise<{ added: boolean; secret: string | null }> {
    let secret: string | null = null;
    const added = await this.save(this.alerts.alertDestinationsControllerCreate(what), {
      then: (made) => {
        secret = made.secret ?? null;
      },
    });
    return { added, secret };
  }

  /** What the destination answered to a test, in a few words. */
  async test({ key }: AlsoSent): Promise<{ ok: boolean; said: string }> {
    try {
      const { ok, error } = await firstValueFrom(this.alerts.alertDestinationsControllerTest(key));
      return { ok, said: ok ? 'Test sent' : (error ?? 'The test did not arrive') };
    } catch {
      return { ok: false, said: 'The test could not be sent' };
    }
  }

  /** One change at a time. A choice shows at once, and goes back if it could not be saved. */
  private async save<T>(
    change: Observable<T>,
    { now, undo, then }: { now?: Edit; undo?: Edit; then?: (made: T) => void } = {},
  ): Promise<boolean> {
    this.pending++;
    this._busy.set(true);
    this._problem.set(null);
    if (now) this.edit(now);
    const saving = this.last.then(() => firstValueFrom(change));
    this.last = saving.catch(() => undefined);
    let saved = true;
    try {
      const made = await saving;
      then?.(made);
    } catch (error) {
      saved = false;
      const told = error as { status?: number; error?: { message?: unknown } };
      const why = told.status === 400 ? told.error?.message : null;
      if (undo) this.edit(undo);
      this._problem.set(typeof why === 'string' ? why : FAILED);
    }
    if (--this.pending) return saved;
    if (saved) await this.load();
    if (!this.pending) this._busy.set(false);
    return saved;
  }

  private edit(change: Edit): void {
    this.chosen.update((chosen) => chosen && change(chosen));
  }
}

const withTopic =
  (topic: NotificationTopicDto): Edit =>
  (chosen) => ({
    ...chosen,
    topics: chosen.topics.map((one) => (one.topic === topic.topic ? topic : one)),
  });

function hostOf(address: string): string {
  try {
    return new URL(address).host;
  } catch {
    return address;
  }
}

/** Brings the row an email was about under the eyes, once. */
export function showRow(page: HTMLElement, key: string | null): void {
  if (!key) return;
  const row = page.querySelector<HTMLElement>(`[data-key="${CSS.escape(key)}"]`);
  row?.scrollIntoView({ block: 'center' });
  const to = row?.querySelector<HTMLElement>('select') ?? row?.querySelector('button');
  to?.focus({ preventScroll: true });
}

/** The kind of news, or the address, that the email was about. */
export function askedIn({ snapshot }: ActivatedRoute): string | null {
  return snapshot.queryParamMap.get('about') ?? snapshot.queryParamMap.get('address');
}
