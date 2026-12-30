import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { AppMeasures } from '../../phone/model/app-measures';
import { lastValue, lately, sayDuration, sayPercent, usualOf } from '../../phone/model/usual';
import { sayDay } from '../../phone/model/words';
import { ToastService } from '../../shared/services/toast.service';
import { ConfirmService } from '../../ui/overlays/confirm';
import { accessOf, allowsTab } from '../model/app-access';
import {
  MEASURE_OF,
  Problem,
  ProblemSubject,
  ProblemWay,
  problemIcon,
  sayFor,
  wayOut,
} from '../model/problem.models';
import { ApplicationService } from './application.service';
import { ChatStarter } from './chat-starter';
import { ProblemPage } from './problem-page';

const UNWELL = new Set(['degraded', 'failed', 'waiting_for_room']);
const MEASURED = {
  memory: { label: 'Memory', says: 'of its memory limit', say: sayPercent, top: 100 },
  cpu: { label: 'CPU', says: 'of its CPU limit', say: sayPercent, top: 100 },
  speed: { label: 'Speed', says: 'to answer', say: sayDuration, top: null },
  errors: { label: 'Errors', says: 'of its answers are errors', say: sayPercent, top: null },
} as const;

export const PROBLEM_VIEW = [ProblemPage, AppMeasures];

/** What a page of problems shows and does, the same on a phone and on a computer. */
@Injectable()
export class ProblemView {
  readonly page = inject(ProblemPage);
  private readonly applications = inject(ApplicationService);
  private readonly chat = inject(ChatStarter);
  private readonly measures = inject(AppMeasures);
  private readonly confirmer = inject(ConfirmService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);

  private readonly subject = signal<ProblemSubject | null>(null);
  readonly shown = signal<string | null>(null);
  readonly asks = this.chat.ready;

  readonly app = computed(() => {
    const subject = this.subject();
    const app = this.applications.selectedApplication();
    return subject?.kind === 'application' && app?.id === subject.id ? app : null;
  });
  readonly name = computed(() => this.app()?.name ?? 'This app');
  /** It is not well, and nothing says why. */
  readonly unexplained = computed(() => UNWELL.has(this.app()?.status ?? ''));
  readonly mayChange = computed(() => !!this.app() && !accessOf(this.app())?.readOnly);
  readonly readsLogs = computed(() => this.opens('logs'));

  readonly open = computed(() =>
    this.page.open().map((problem) => {
      const free = problem.cause === 'no_room' ? this.page.free() : null;
      return {
        ...problem,
        icon: problemIcon(problem.cause),
        lasts: sayFor(problem.since),
        evidence: this.page.evidenceFor(problem),
        measure: this.measureOf(problem),
        more: free ? [{ label: 'Free in the cluster', value: free }] : [],
        way: this.wayOf(problem),
      };
    }),
  );
  readonly past = computed(() =>
    this.page.past().map((problem) => {
      const lasted = sayFor(problem.since, problem.endedAt!);
      return {
        ...problem,
        when: `${sayDay(problem.since)}, for ${problem.endIsRough ? 'about ' : ''}${lasted}`,
        evidence: this.page.evidenceFor(problem),
      };
    }),
  );

  async load(subject: ProblemSubject): Promise<void> {
    if (JSON.stringify(subject) !== JSON.stringify(this.subject())) this.shown.set(null);
    this.subject.set(subject);
    const app =
      subject.kind === 'application'
        ? this.applications.refreshApplication(subject.id).catch(() => null)
        : null;
    await this.page.load(subject);
    if (subject.kind !== 'application' || subject !== this.subject()) return;
    const open = this.page.open();
    if (open.some((p) => MEASURE_OF[p.cause])) void this.measures.load(subject.id);
    const clusterId = (await app)?.clusterId;
    if (clusterId && open.some((p) => p.cause === 'no_room')) {
      void this.page.lookForRoom(clusterId);
    }
  }

  toggle(problem: Problem): void {
    this.shown.set(this.shown() === problem.id ? null : problem.id);
    if (this.shown()) void this.page.look(problem);
  }

  ask(title: string): void {
    if (!this.chat.start(`${title}. What should I do?`)) {
      this.toast.showInfo('Flui is still answering. Ask again in a moment.');
      return;
    }
    void this.router.navigateByUrl('/assistant');
  }

  async accept(problem: Problem, change: string): Promise<void> {
    const sure = await this.confirmer.confirm({
      title: 'Make this change?',
      body: `${change} The copies of ${problem.subjectName} are replaced to take it.`,
      confirmLabel: 'Make this change',
    });
    if (!sure) return;
    if (await this.page.accept(problem)) {
      this.toast.showInfo('Changed. Its copies are being replaced.');
      return;
    }
    const message = this.page.applyError() ?? 'Try again in a moment.';
    this.toast.showError({ title: 'Not changed', message });
  }

  private opens(section: string): boolean {
    return !!this.app() && allowsTab(accessOf(this.app()), section);
  }

  private wayOf(problem: Problem): ProblemWay | null {
    const way = wayOut(problem, this.app()?.clusterId ?? problem.clusterId);
    return !way?.section || this.opens(way.section) ? way : null;
  }

  private measureOf(problem: Problem) {
    const kind = MEASURE_OF[problem.cause];
    const points = kind && this.measures.points()[kind];
    const value = points ? lastValue(points) : null;
    if (!kind || !points || value === null) return null;
    const { label, says, say, top } = MEASURED[kind];
    return {
      label,
      says,
      top,
      say,
      number: say(value),
      points: lately(points),
      usual: usualOf(points),
    };
  }
}
