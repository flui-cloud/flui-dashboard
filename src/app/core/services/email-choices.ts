import { Injectable, computed, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { Observable, firstValueFrom } from 'rxjs';
import { AccountService } from '../api/api/account.service';
import { AlertsService } from '../api/api/alerts.service';
import { AlertDestinationDto } from '../api/model/alertDestinationDto';
import { EmailChoicesDto } from '../api/model/emailChoicesDto';
import { EmailTopicDto } from '../api/model/emailTopicDto';

type State = 'coming' | 'here' | 'failed';

export interface EmailRow {
  /** What the link in an email names: a kind of news, or an address. */
  readonly key: string;
  readonly label: string;
  readonly note: string;
  readonly on: boolean;
  readonly change: () => Promise<void>;
}

const FAILED = 'That did not work. Try again.';
const UNREAD = 'Saved, but Flui did not answer after that. Open the page again.';

/** What the signed-in person is emailed about, and for who runs the installation, who else is. One for each page. */
@Injectable()
export class EmailChoices {
  private readonly account = inject(AccountService);
  private readonly alerts = inject(AlertsService);
  private readonly address = inject(ActivatedRoute).snapshot.queryParamMap.get('address');

  private readonly chosen = signal<EmailChoicesDto | null>(null);
  private readonly addresses = signal<readonly AlertDestinationDto[]>([]);
  private readonly _state = signal<State>('coming');
  private readonly _busy = signal(false);
  private readonly _problem = signal<string | null>(null);

  readonly state = this._state.asReadonly();
  readonly busy = this._busy.asReadonly();
  readonly problem = this._problem.asReadonly();
  readonly sends = computed(() => this.chosen()?.available ?? true);

  readonly mine = computed<EmailRow[]>(() => {
    const { topics = [], warnings } = this.chosen() ?? {};
    return topics.map((topic) => ({
      key: topic.topic,
      label: topic.label,
      note:
        topic.on && topic.onlyWarnings && !warnings ? 'On, but warnings are off' : say(topic.on),
      on: topic.on,
      change: () => this.turn(topic),
    }));
  });

  /** For the whole installation, so only for who runs it. */
  readonly everyone = computed<EmailRow[]>(() => {
    const chosen = this.chosen();
    if (!chosen || !this.runsIt(chosen)) return [];
    const { warnings } = chosen;
    return [
      {
        key: 'warnings',
        label: 'Warnings to administrators',
        note: say(warnings),
        on: warnings,
        change: () =>
          this.save(this.alerts.alertDestinationsControllerSetAdmins({ warnings: !warnings })),
      },
      ...this.addresses().map(({ id, target, enabled }) => ({
        key: id,
        label: target,
        note: enabled ? 'Added by hand' : 'Off',
        on: enabled,
        change: () =>
          this.save(this.alerts.alertDestinationsControllerUpdate(id, { enabled: !enabled })),
      })),
    ];
  });

  /** A link from an email to an address this person cannot stop, or that is gone. */
  readonly notTheirs = computed(() => {
    const { address } = this;
    return (
      !!address && this._state() === 'here' && !this.everyone().some((row) => row.key === address)
    );
  });

  async load(): Promise<void> {
    try {
      const chosen = await firstValueFrom(this.account.emailChoicesControllerChosen());
      const added = this.runsIt(chosen)
        ? await firstValueFrom(this.alerts.alertDestinationsControllerList()).catch(() => [])
        : [];
      this.addresses.set(added.filter((one) => one.kind === 'email'));
      this.chosen.set(chosen);
      this._state.set('here');
    } catch {
      if (this._state() === 'here') this._problem.set(UNREAD);
      else this._state.set('failed');
    }
  }

  private turn({ topic, on }: EmailTopicDto): Promise<void> {
    return this.save(this.account.emailChoicesControllerChoose(topic, { on: !on }));
  }

  private async save(change: Observable<unknown>): Promise<void> {
    this._busy.set(true);
    this._problem.set(null);
    try {
      await firstValueFrom(change);
    } catch {
      this._problem.set(FAILED);
      this._busy.set(false);
      return;
    }
    await this.load();
    this._busy.set(false);
  }

  private runsIt({ topics }: EmailChoicesDto): boolean {
    return topics.some(({ topic }) => topic === 'servers');
  }
}

const say = (on: boolean): string => (on ? 'On' : 'Off');

/** Brings the row an email was about under the eyes, once. */
export function showRow(page: HTMLElement, key: string | null): void {
  if (!key) return;
  const row = page.querySelector<HTMLElement>(`[data-key="${CSS.escape(key)}"]`);
  row?.scrollIntoView({ block: 'center' });
  row?.querySelector<HTMLElement>('button')?.focus({ preventScroll: true });
}

/** The kind of news, or the address, that the email was about. */
export function askedIn({ snapshot }: ActivatedRoute): string | null {
  return snapshot.queryParamMap.get('about') ?? snapshot.queryParamMap.get('address');
}
