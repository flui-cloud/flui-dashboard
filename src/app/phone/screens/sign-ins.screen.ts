import { Component, computed, effect, inject, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { combineLatest } from 'rxjs';
import { RefusedAddressDto } from '../../core/api/model/refusedAddressDto';
import { saySpan } from '../../features/model/log.models';
import { SIGN_IN_RANGES, SignIns } from '../../features/service/sign-ins';
import { FlIcon } from '../../ui/primitives/icon';
import { serverLink } from '../model/condition';
import { PhoneBar } from '../ui/bar';
import { PHONE_ICONS } from '../ui/icons';
import { PhoneWaiting } from '../ui/waiting';

/** Who tried to open a server, and whether anybody did. */
@Component({
  selector: 'app-sign-ins-screen',
  imports: [RouterLink, FlIcon, PhoneBar, PhoneWaiting],
  providers: [PHONE_ICONS, SignIns],
  host: { class: 'fa-screen fa-screen--ground' },
  template: `
    <app-bar title="Sign-ins" [back]="home()" />
    <div class="fa-chips" role="group" aria-label="How far back">
      @if (page.span(); as span) {
        <button type="button" class="fa-chip" aria-pressed="true" data-testid="span">
          {{ sayWhen(span) }}
        </button>
      }
      @for (one of ranges; track one.value) {
        <button
          type="button"
          class="fa-chip"
          [attr.aria-pressed]="!page.span() && page.range() === one.value"
          (click)="page.look(one.value)"
          [attr.data-testid]="'range-' + one.value"
        >
          {{ one.label }}
        </button>
      }
    </div>
    <div class="fa-body fa-body--cards">
      @switch (page.state()) {
        @case ('coming') {
          <app-waiting like="card" />
        }
        @case ('here') {
          @let said = page.verdict()!;
          @let seen = page.found()!;
          <div class="fa-card" data-testid="verdict">
            <span
              class="fa-disc fa-disc--square"
              [class.fa-disc--good]="said.tone === 'good'"
              [class.fa-disc--warn]="said.tone === 'warn'"
              [class.fa-disc--bad]="said.tone === 'bad'"
              ><fl-icon
                [name]="said.tone === 'good' ? 'lucideShieldCheck' : 'lucideShieldAlert'"
                [size]="24"
            /></span>
            <h2 class="fa-card__title" style="margin-top: 16px">{{ said.title }}</h2>
            <p class="fa-card__text">{{ server() }}. {{ said.text }}</p>
          </div>
          @if (page.people().length) {
            <h2 class="fa-heading">Got in</h2>
            <div class="fa-card fa-card--rows">
              <ul class="fa-list">
                @for (one of page.people(); track one.user + one.address) {
                  <li class="fa-line fa-line--still" data-testid="person">
                    <span class="fa-line__text fa-address">{{ one.address }}</span>
                    <span class="fa-line__value">{{ number(one.times) }}, as {{ one.user }}</span>
                  </li>
                }
              </ul>
            </div>
          }
          @if (seen.addresses.length) {
            <h2 class="fa-heading">Refused, from</h2>
            <div class="fa-card fa-card--rows">
              <ul class="fa-list">
                @for (one of seen.addresses; track one.address) {
                  <li class="fa-line fa-line--still" data-testid="address">
                    <span class="fa-line__text fa-address">{{ one.address }}</span>
                    <span class="fa-line__value">{{ tried(one) }}</span>
                  </li>
                }
              </ul>
            </div>
          }
          <div class="fa-card fa-card--rows">
            <ul class="fa-list">
              @if (page.lines(); as query) {
                <li>
                  <a class="fa-line" routerLink="/logs" [queryParams]="query" data-testid="lines">
                    <fl-icon name="lucideScrollText" [size]="20" />
                    <span class="fa-line__text">See the lines</span>
                    <fl-icon name="lucideChevronRight" [size]="18" />
                  </a>
                </li>
              }
              <li>
                <a class="fa-line" [routerLink]="['/cluster', cluster(), 'security']">
                  <fl-icon name="lucideShield" [size]="20" />
                  <span class="fa-line__text">Choose who reaches SSH</span>
                  <fl-icon name="lucideChevronRight" [size]="18" />
                </a>
              </li>
              <li>
                <a
                  class="fa-line"
                  routerLink="/account/notifications"
                  [queryParams]="{ about: 'sign-in-attempts' }"
                >
                  <fl-icon name="lucideMail" [size]="20" />
                  <span class="fa-line__text">Emails like this</span>
                  <fl-icon name="lucideChevronRight" [size]="18" />
                </a>
              </li>
            </ul>
          </div>
        }
        @default {
          <div class="fa-empty">
            <span class="fa-disc fa-disc--large"
              ><fl-icon
                [name]="page.state() === 'refused' ? 'lucideLock' : 'lucideCloudOff'"
                [size]="32"
            /></span>
            <h2 class="fa-empty__title">
              {{ unread[page.state()] }}
            </h2>
            @if (page.state() === 'failed') {
              <button type="button" class="fa-btn" (click)="page.load()">Try again</button>
            }
          </div>
        }
      }
    </div>
  `,
})
export class SignInsScreen {
  protected readonly page = inject(SignIns);
  protected readonly unread: Record<string, string> = {
    refused: 'You cannot see who signs in here',
    old: 'Flui keeps this for 7 days',
    failed: 'Flui did not answer',
  };
  private readonly route = inject(ActivatedRoute);
  private readonly asked = toSignal(
    combineLatest([this.route.paramMap, this.route.queryParamMap]),
    { requireSync: true },
  );
  protected readonly cluster = computed(() => this.asked()[0].get('cluster') ?? '');
  protected readonly server = computed(() => this.asked()[0].get('server') ?? '');
  protected readonly home = computed(() =>
    serverLink({ clusterId: this.cluster(), node: this.server() }),
  );
  protected readonly ranges = SIGN_IN_RANGES;
  protected readonly sayWhen = saySpan;
  protected readonly number = (n: number) => n.toLocaleString('en-GB');

  constructor() {
    effect(() => {
      const [path, query] = this.asked();
      untracked(() => this.page.open(path, query));
    });
  }

  protected tried({ times, names }: RefusedAddressDto): string {
    const count = this.number(times);
    if (!names.length) return count;
    return names.length === 1
      ? `${count}, as ${names[0]}`
      : `${count}, as ${names[0]} and ${names.length - 1} more`;
  }
}
