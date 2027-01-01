import { Component, OnInit, computed, input, output, signal } from '@angular/core';
import { provideIcons } from '@ng-icons/core';
import { lucidePlus, lucideX } from '@ng-icons/lucide';
import { FlAlert } from '../../../ui/patterns/alert';
import { FlButton } from '../../../ui/primitives/button';
import { FlIcon } from '../../../ui/primitives/icon';
import {
  DEFAULT_NAME_SERVERS,
  MOST_NAME_SERVERS,
  NameServersChoice,
  READY_NAME_SERVERS,
  SLOW_FOR_NEW_NAMES,
  describeNameServers,
  providerHasItsOwn,
  readyOf,
  slowForNewNames,
  wrongNameServer,
} from '../../model/name-servers.models';

const PROVIDER = 'provider';
const OTHERS = 'others';

interface Option {
  readonly id: string;
  readonly title: string;
  readonly desc: string;
}

/** Who a cluster asks for names: a ready choice, the provider's own, or a list written by hand. */
@Component({
  selector: 'app-name-servers-choice',
  imports: [FlAlert, FlButton, FlIcon],
  providers: [provideIcons({ lucidePlus, lucideX })],
  host: { class: 'block' },
  template: `
    <fieldset class="fl-fieldset" data-testid="name-servers-choice">
      <legend>Name servers</legend>
      @if (folded() && !open()) {
        <div class="flex flex-wrap items-center justify-between gap-3">
          <span class="text-fl-body-sm">
            {{ summary() }}
            <span class="block text-fl-ink-muted"
              >Who the cluster asks when it looks up a name.</span
            >
          </span>
          <button
            flButton
            size="sm"
            type="button"
            data-testid="name-servers-open"
            (click)="open.set(true)"
          >
            Change
          </button>
        </div>
      } @else {
        <div class="grid grid-cols-1 gap-3 md:grid-cols-2">
          @for (one of options(); track one.id) {
            <label class="fl-radiocard">
              <input
                type="radio"
                [name]="group"
                [value]="one.id"
                [checked]="picked() === one.id"
                [attr.data-testid]="'name-servers-' + one.id"
                (change)="pick(one.id)"
              />
              <span class="fl-radiocard__text">
                <span class="fl-radiocard__title">{{ one.title }}</span>
                <span class="fl-radiocard__desc">{{ one.desc }}</span>
              </span>
            </label>
          }
        </div>
        @if (picked() === others) {
          <div class="flex max-w-sm flex-col gap-2" data-testid="name-servers-list">
            @for (address of typed(); track $index; let at = $index) {
              <div>
                <div class="flex items-center gap-2">
                  <div class="fl-input fl-input--lg min-w-0 flex-1">
                    <input
                      type="text"
                      inputmode="decimal"
                      autocomplete="off"
                      class="fl-mono"
                      placeholder="9.9.9.10"
                      [value]="address"
                      [attr.aria-label]="'Name server ' + (at + 1)"
                      [attr.aria-invalid]="!!problems()[at]"
                      (input)="write(at, $any($event.target).value)"
                    />
                  </div>
                  @if (typed().length > 1) {
                    <button
                      flButton="ghost"
                      type="button"
                      [attr.aria-label]="'Remove ' + (address || 'name server ' + (at + 1))"
                      (click)="drop(at)"
                    >
                      <fl-icon name="lucideX" />
                    </button>
                  }
                </div>
                @if (problems()[at]; as problem) {
                  <span class="fl-field__error" role="alert">{{ problem }}</span>
                }
              </div>
            }
            @if (typed().length < most) {
              <button
                flButton="ghost"
                size="sm"
                type="button"
                class="self-start"
                data-testid="name-servers-add"
                (click)="add()"
              >
                <fl-icon name="lucidePlus" />
                Add another
              </button>
            }
          </div>
        }
        @if (slow()) {
          <fl-alert tone="warning" title="New certificates may take longer">
            <span data-testid="name-servers-slow">{{ slowNote }}</span>
          </fl-alert>
        }
      }
    </fieldset>
  `,
})
export class NameServersChoiceField implements OnInit {
  /** What is chosen when it appears. */
  readonly start = input<NameServersChoice | null>(DEFAULT_NAME_SERVERS);
  readonly provider = input<string | null | undefined>(null);
  /** Shows only what is chosen until the person wants another. */
  readonly folded = input(false);
  /** Null while what is written cannot be used. */
  readonly chosen = output<NameServersChoice | null>();

  protected readonly group = `name-servers-${crypto.randomUUID()}`;
  protected readonly others = OTHERS;
  protected readonly most = MOST_NAME_SERVERS;
  protected readonly slowNote = SLOW_FOR_NEW_NAMES;
  protected readonly open = signal(false);
  protected readonly picked = signal('');
  protected readonly typed = signal<readonly string[]>(['']);

  protected readonly options = computed<Option[]>(() => [
    ...READY_NAME_SERVERS.map((one) => ({
      id: one.id,
      title: one.label,
      desc: one.servers.join(' and '),
    })),
    ...(providerHasItsOwn(this.provider())
      ? [
          {
            id: PROVIDER,
            title: "The provider's own",
            desc: 'Whatever the provider gives each server',
          },
        ]
      : []),
    {
      id: OTHERS,
      title: 'Other addresses',
      desc: `Your company's, for example. Up to ${MOST_NAME_SERVERS}`,
    },
  ]);

  protected readonly problems = computed(() =>
    this.typed().map((one, at, all) =>
      one.trim() ? wrongNameServer(one.trim(), trimmed(all.slice(0, at))) : null,
    ),
  );

  protected readonly choice = computed<NameServersChoice | null>(() => {
    const picked = this.picked();
    if (picked === PROVIDER) return { source: 'provider' };
    const ready = READY_NAME_SERVERS.find((one) => one.id === picked);
    if (ready) return { source: 'addresses', servers: [...ready.servers] };
    const servers = trimmed(this.typed());
    return servers.length && this.problems().every((one) => !one)
      ? { source: 'addresses', servers }
      : null;
  });

  protected readonly slow = computed(() => {
    const choice = this.choice();
    return !!choice && slowForNewNames(choice);
  });

  protected readonly summary = computed(() => {
    const choice = this.choice();
    return choice ? describeNameServers(choice) : 'None yet';
  });

  ngOnInit(): void {
    const start = this.start();
    if (!start) {
      this.picked.set(OTHERS);
      this.open.set(true);
      return;
    }
    if (start.source === 'provider') {
      this.picked.set(PROVIDER);
      return;
    }
    this.typed.set(start.servers);
    this.picked.set(readyOf(start)?.id ?? OTHERS);
  }

  protected pick(id: string): void {
    this.picked.set(id);
    this.tell();
  }

  protected write(at: number, text: string): void {
    this.typed.update((all) => all.map((one, index) => (index === at ? text : one)));
    this.tell();
  }

  protected add(): void {
    this.typed.update((all) => [...all, '']);
  }

  protected drop(at: number): void {
    this.typed.update((all) => all.filter((_, index) => index !== at));
    this.tell();
  }

  private tell(): void {
    this.chosen.emit(this.choice());
  }
}

const trimmed = (all: readonly string[]): string[] =>
  all.map((one) => one.trim()).filter((one) => one !== '');
