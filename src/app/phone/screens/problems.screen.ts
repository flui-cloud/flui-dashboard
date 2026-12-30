import { Component, DestroyRef, computed, effect, inject, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { poll } from '../../core/state/poll';
import { ProblemSubject, ProblemWay } from '../../features/model/problem.models';
import { PROBLEM_VIEW, ProblemView } from '../../features/service/problem-view';
import { FlIcon } from '../../ui/primitives/icon';
import { appLink, serverLink } from '../model/condition';
import { PhoneBar } from '../ui/bar';
import { PhoneChart } from '../ui/chart';
import { PHONE_ICONS } from '../ui/icons';
import { PhoneProblemProof } from '../ui/problem-proof';
import { PhoneWaiting } from '../ui/waiting';

const LOOK_AGAIN_MS = 30_000;

/** What is wrong with one app or one server, what proves it, and what was wrong before. */
@Component({
  selector: 'app-problems-screen',
  imports: [RouterLink, FlIcon, PhoneBar, PhoneChart, PhoneProblemProof, PhoneWaiting],
  providers: [PHONE_ICONS, ProblemView, ...PROBLEM_VIEW],
  host: { class: 'fa-screen fa-screen--ground' },
  template: `
    <app-bar title="Problems" [back]="home()" />
    <div class="fa-body fa-body--cards">
      @switch (page.state()) {
        @case ('coming') {
          <app-waiting like="card" />
        }
        @case ('here') {
          @for (problem of view.open(); track problem.id) {
            <article class="fa-card fa-problem" data-testid="problem">
              <div class="fa-problem__top">
                <span
                  class="fa-disc fa-disc--square"
                  [class]="problem.severity === 'critical' ? 'fa-disc--bad' : 'fa-disc--warn'"
                  ><fl-icon [name]="problem.icon" [size]="24"
                /></span>
                <span class="fa-line__text">
                  <span class="fa-line__name fa-line__name--strong">{{ problem.subjectName }}</span>
                  <span class="fa-line__note">For {{ problem.lasts }}</span>
                </span>
              </div>
              <h2 class="fa-card__title" style="margin-top: 16px" data-testid="short">
                {{ problem.short }}
              </h2>
              @if (problem.means) {
                <p class="fa-card__text">{{ problem.means }}</p>
              }
              @if (problem.measure; as m) {
                <div class="fa-problem__chart">
                  <div class="fa-card__inset">
                    <span class="fa-figure fa-warn">{{ m.number }}</span>
                    <span class="fa-muted">{{ m.says }}</span>
                  </div>
                  <app-phone-chart
                    [points]="m.points"
                    [usual]="m.usual"
                    [top]="m.top"
                    [height]="132"
                  />
                </div>
              }
              @if (problem.evidence === undefined) {
                <span
                  class="fa-wait"
                  style="margin-top: 18px; width: 70%"
                  role="status"
                  aria-label="Loading"
                ></span>
              } @else {
                <app-problem-proof
                  [evidence]="problem.evidence"
                  [detail]="problem.evidence ? null : problem.detail"
                  [more]="problem.more"
                />
              }
              <div class="fa-card__acts">
                @if (problem.evidence?.change; as change) {
                  @if (view.mayChange()) {
                    <p class="fa-card__text" style="margin: 0 0 4px">{{ change }}</p>
                    <button
                      type="button"
                      class="fa-btn fa-btn--grow"
                      [disabled]="!!page.applying()"
                      (click)="view.accept(problem, change)"
                      data-testid="accept"
                    >
                      {{ page.applying() ? 'Changing' : 'Make this change' }}
                    </button>
                  }
                }
                @if (wayOf(problem); as way) {
                  <a
                    class="fa-btn fa-btn--grow"
                    [class.fa-btn--soft]="problem.evidence?.change && view.mayChange()"
                    [routerLink]="way.link"
                    [queryParams]="problem.evidence?.query"
                    data-testid="way"
                    >{{ way.label }}</a
                  >
                }
                @if (view.asks()) {
                  <button
                    type="button"
                    class="fa-btn fa-btn--soft fa-btn--grow"
                    (click)="view.ask(problem.title)"
                    data-testid="ask"
                  >
                    Ask Flui
                  </button>
                }
              </div>
            </article>
          } @empty {
            @if (view.unexplained()) {
              <div class="fa-card" data-testid="unexplained">
                <span class="fa-disc fa-disc--square fa-disc--warn"
                  ><fl-icon name="lucideSearch" [size]="24"
                /></span>
                <h2 class="fa-card__title" style="margin-top: 16px">Flui does not know why yet</h2>
                <p class="fa-card__text">
                  {{ view.name() }} is not well.
                  @if (view.readsLogs()) {
                    The last lines of its logs are the best place to look.
                  }
                </p>
                @if (view.readsLogs()) {
                  <div class="fa-card__acts">
                    <a class="fa-btn fa-btn--grow" [routerLink]="home() + '/logs'">Open the logs</a>
                  </div>
                }
              </div>
            } @else {
              <div class="fa-card" data-testid="none">
                <span class="fa-disc fa-disc--square fa-disc--good"
                  ><fl-icon name="lucideCheck" [size]="24"
                /></span>
                <h2 class="fa-card__title" style="margin-top: 16px">No problems now</h2>
                @if (!view.past().length) {
                  <p class="fa-card__text">When something goes wrong, you read here why.</p>
                }
              </div>
            }
          }
          @if (view.past().length) {
            <h2 class="fa-heading">Earlier</h2>
            <div class="fa-card fa-card--rows">
              <ul class="fa-list">
                @for (problem of view.past(); track problem.id) {
                  <li>
                    <button
                      type="button"
                      class="fa-line fa-line--tall"
                      [attr.aria-expanded]="view.shown() === problem.id"
                      (click)="view.toggle(problem)"
                      data-testid="past"
                    >
                      <span class="fa-line__text">
                        <span class="fa-line__name">{{ problem.short }}</span>
                        <span class="fa-line__note">{{ problem.when }}</span>
                      </span>
                      <fl-icon
                        [name]="
                          view.shown() === problem.id ? 'lucideChevronDown' : 'lucideChevronRight'
                        "
                        [size]="18"
                      />
                    </button>
                    @if (view.shown() === problem.id) {
                      <div class="fa-problem__past">
                        @if (problem.evidence === undefined) {
                          <span
                            class="fa-wait"
                            style="width: 70%"
                            role="status"
                            aria-label="Loading"
                          ></span>
                        } @else {
                          <app-problem-proof
                            [evidence]="problem.evidence"
                            [detail]="problem.evidence ? null : problem.detail || problem.means"
                          />
                        }
                      </div>
                    }
                  </li>
                }
              </ul>
            </div>
          }
        }
        @default {
          <div class="fa-empty">
            <span class="fa-disc fa-disc--large"
              ><fl-icon
                [name]="page.state() === 'failed' ? 'lucideCloudOff' : 'lucideLock'"
                [size]="32"
            /></span>
            <h2 class="fa-empty__title">
              {{
                page.state() === 'failed' ? 'Flui did not answer' : 'You cannot see these problems'
              }}
            </h2>
            @if (page.state() === 'failed') {
              <button type="button" class="fa-btn" (click)="load()">Try again</button>
            }
          </div>
        }
      }
    </div>
  `,
})
export class ProblemsScreen {
  protected readonly view = inject(ProblemView);
  protected readonly page = this.view.page;

  private readonly subject = toSignal(
    inject(ActivatedRoute).paramMap.pipe(
      map((p): ProblemSubject => {
        const cluster = p.get('cluster');
        return cluster
          ? { kind: 'server', cluster, name: p.get('name') ?? '' }
          : { kind: 'application', id: p.get('id') ?? '' };
      }),
    ),
    { requireSync: true },
  );
  protected readonly home = computed(() => {
    const subject = this.subject();
    return subject.kind === 'server'
      ? serverLink({ clusterId: subject.cluster, node: subject.name })
      : appLink(subject.kind === 'application' ? subject.id : '');
  });

  protected wayOf(problem: { subjectKind: string; way: ProblemWay | null }): ProblemWay | null {
    return problem.subjectKind === 'server'
      ? { label: 'See what it runs', link: this.home() }
      : problem.way;
  }

  constructor() {
    effect(() => {
      this.subject();
      untracked(() => this.load());
    });
    poll(() => this.load(), LOOK_AGAIN_MS, { destroyRef: inject(DestroyRef) });
  }

  protected load(): void {
    void this.view.load({ ...this.subject() });
  }
}
