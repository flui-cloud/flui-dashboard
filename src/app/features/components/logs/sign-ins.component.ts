import { Component, computed, effect, inject, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { provideIcons } from '@ng-icons/core';
import {
  lucideMail,
  lucideScrollText,
  lucideShield,
  lucideShieldAlert,
  lucideShieldCheck,
  lucideX,
} from '@ng-icons/lucide';
import { combineLatest } from 'rxjs';
import { FlPageHeader } from '../../../ui/patterns/page-header';
import { FlPanel } from '../../../ui/patterns/panel';
import { FlEmptyState, FlErrorState, FlLoadingState } from '../../../ui/patterns/states';
import { FlSegmented } from '../../../ui/patterns/filter-bar';
import { FlButton } from '../../../ui/primitives/button';
import { FlIcon } from '../../../ui/primitives/icon';
import { LogRange, saySpan, sayMoment } from '../../model/log.models';
import { SIGN_IN_RANGES, SignIns } from '../../service/sign-ins';

/** Who tried to open a server, and whether anybody did. */
@Component({
  selector: 'app-sign-ins',
  imports: [
    RouterLink,
    FlButton,
    FlEmptyState,
    FlErrorState,
    FlIcon,
    FlLoadingState,
    FlPageHeader,
    FlPanel,
    FlSegmented,
  ],
  providers: [
    SignIns,
    provideIcons({
      lucideMail,
      lucideScrollText,
      lucideShield,
      lucideShieldAlert,
      lucideShieldCheck,
      lucideX,
    }),
  ],
  host: { class: 'fl-page' },
  template: `
    <fl-page-header [title]="'Sign-ins to ' + server()" [breadcrumb]="crumbs()">
      <ng-container headerActions>
        @if (page.state() !== 'refused') {
          <a
            flButton
            routerLink="/account/notifications"
            [queryParams]="{ about: 'sign-in-attempts' }"
          >
            <fl-icon name="lucideMail" />Emails like this
          </a>
          <a flButton [routerLink]="['/cluster', cluster(), 'security']">
            <fl-icon name="lucideShield" />Choose who reaches SSH
          </a>
        }
      </ng-container>
    </fl-page-header>
    <div class="fl-row">
      <fl-segmented
        label="How far back"
        [options]="ranges"
        [value]="page.span() ? '' : page.range()"
        (valueChange)="page.look(asRange($event))"
      />
      @if (page.span(); as span) {
        <button type="button" class="fl-logchip" (click)="page.look(page.range())">
          {{ sayWhen(span) }}<fl-icon name="lucideX" [size]="14" />
          <span class="fl-sr">Look at the last day</span>
        </button>
      }
    </div>
    @switch (page.state()) {
      @case ('coming') {
        <fl-panel><fl-loading-state [rows]="4" /></fl-panel>
      }
      @case ('refused') {
        <fl-panel
          ><fl-empty-state
            title="You cannot see who signs in here"
            body="It is shown to those who manage the infrastructure."
            [compact]="true"
        /></fl-panel>
      }
      @case ('old') {
        <fl-panel
          ><fl-empty-state
            title="Too long ago"
            body="Flui keeps what a server writes for 7 days."
            [compact]="true"
        /></fl-panel>
      }
      @case ('failed') {
        <fl-panel><fl-error-state title="Flui did not answer" (retry)="page.load()" /></fl-panel>
      }
      @default {
        @let said = page.verdict()!;
        @let seen = page.found()!;
        <fl-panel [flush]="true">
          <div class="fl-verdict" data-testid="verdict">
            <span class="fl-verdict__icon" [attr.data-tone]="said.tone">
              <fl-icon
                [name]="said.tone === 'good' ? 'lucideShieldCheck' : 'lucideShieldAlert'"
                [size]="20"
              />
            </span>
            <div>
              <h2>{{ said.title }}</h2>
              <p>{{ said.text }}</p>
            </div>
            @if (page.lines(); as query) {
              <a flButton size="sm" routerLink="/logs" [queryParams]="query">
                <fl-icon name="lucideScrollText" [size]="14" />See the lines
              </a>
            }
          </div>
          <div class="fl-facts">
            <section>
              <h3>Got in</h3>
              @for (one of page.people(); track one.user + one.address) {
                <p>
                  <span class="fl-mono">{{ one.user }} from {{ one.address }}</span>
                  <b>{{ number(one.times) }}, last {{ moment(one.lastAt) }}</b>
                </p>
              }
              @if (page.byFlui()) {
                <p>
                  <span>Flui itself</span><b>{{ page.byFlui() }}</b>
                </p>
              }
              @if (!seen.accepted.length) {
                <p><span>Nobody</span></p>
              }
            </section>
            <section>
              <h3>Refused, from</h3>
              @for (one of seen.addresses; track one.address) {
                <p>
                  <span class="fl-mono">{{ one.address }}</span><b>{{ number(one.times) }}</b>
                </p>
              } @empty {
                <p><span>No address</span></p>
              }
            </section>
            <section>
              <h3>Names tried</h3>
              @for (one of seen.names; track one.name) {
                <p>
                  <span class="fl-mono">{{ one.name }}</span><b>{{ number(one.times) }}</b>
                </p>
              } @empty {
                <p><span>None</span></p>
              }
            </section>
          </div>
          <p class="fl-verdict__week">
            Attempts failed on {{ seen.daysWithRefusals }} of the last 7 days. Servers open to the
            internet are tried every day.
          </p>
        </fl-panel>
      }
    }
  `,
})
export class SignInsComponent {
  protected readonly page = inject(SignIns);
  private readonly route = inject(ActivatedRoute);
  private readonly asked = toSignal(
    combineLatest([this.route.paramMap, this.route.queryParamMap]),
    { requireSync: true },
  );
  protected readonly cluster = computed(() => this.asked()[0].get('cluster') ?? '');
  protected readonly server = computed(() => this.asked()[0].get('server') ?? '');
  protected readonly crumbs = computed(() => [
    { label: 'Logs', link: '/logs' },
    { label: this.server() },
  ]);
  protected readonly ranges = SIGN_IN_RANGES;
  protected readonly asRange = (value: string) => value as LogRange;
  protected readonly sayWhen = saySpan;
  protected readonly number = (n: number) => n.toLocaleString('en-GB');
  protected readonly moment = (at: string) => sayMoment(at, Date.now(), false);

  constructor() {
    effect(() => {
      const [path, query] = this.asked();
      untracked(() => this.page.open(path, query));
    });
  }
}
