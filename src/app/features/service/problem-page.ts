import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ApplicationsService } from '../../core/api/api/applications.service';
import { InfrastructureClustersService } from '../../core/api/api/infrastructureClusters.service';
import { ProblemsService } from '../../core/api/api/problems.service';
import { ProblemsDto } from '../../core/api/model/problemsDto';
import { Evidence, Problem, ProblemSubject, evidenceOf, saySpace } from '../model/problem.models';
import { CrashDiagnosis } from '../model/crash-diagnosis.models';
import { parseCpuToMillicores, parseMemoryToMi } from '../model/k8s-quantities';
import { CrashDiagnosesService } from './crash-diagnoses.service';

type State = 'coming' | 'here' | 'refused' | 'failed';

const PAST = 50;

const keyOf = (subject: ProblemSubject): string => JSON.stringify(subject);

const isRefusal = (error: unknown): boolean =>
  error instanceof HttpErrorResponse && [403, 404].includes(error.status);

/** What is wrong with one thing, and what was, for the page that tells it. One for each page. */
@Injectable()
export class ProblemPage {
  private readonly api = inject(ProblemsService);
  private readonly applications = inject(ApplicationsService);
  private readonly clusters = inject(InfrastructureClustersService);
  private readonly diagnoses = inject(CrashDiagnosesService);

  private subject: ProblemSubject | null = null;
  private readonly found = signal<readonly Problem[]>([]);
  private readonly read = signal<State>('coming');
  private readonly evidence = signal<ReadonlyMap<string, Evidence | null>>(new Map());
  private readonly room = signal<string | null>(null);
  private readonly servers = signal(true);

  readonly state = this.read.asReadonly();
  readonly open = computed(() => this.found().filter((p) => !p.endedAt));
  readonly past = computed(() => this.found().filter((p) => p.endedAt));
  /** False when problems of servers exist only for others: an empty list then proves nothing. */
  readonly seesServers = this.servers.asReadonly();
  /** What is free across the cluster, for an app that found no room. */
  readonly free = this.room.asReadonly();
  readonly applying = this.diagnoses.applyingId;
  readonly applyError = this.diagnoses.applyError;

  /** Undefined until it was asked for, null when there is none or it may not be read. */
  evidenceFor(problem: Problem): Evidence | null | undefined {
    return problem.diagnosisId ? this.evidence().get(problem.diagnosisId) : null;
  }

  /** With `proof`, what proves the open ones is read too: that read is written down. */
  async load(subject: ProblemSubject, proof = true): Promise<void> {
    if (!this.subject || keyOf(subject) !== keyOf(this.subject)) {
      this.found.set([]);
      this.evidence.set(new Map());
      this.room.set(null);
      this.read.set('coming');
    }
    this.subject = subject;
    try {
      const { problems, infrastructure } = await firstValueFrom(this.ask(subject));
      if (subject !== this.subject) return;
      this.servers.set(infrastructure);
      if (subject.kind === 'server' && !infrastructure) {
        this.found.set([]);
        this.read.set('refused');
        return;
      }
      this.found.set(problems);
      this.read.set('here');
    } catch (error) {
      if (subject !== this.subject) return;
      this.read.set(isRefusal(error) ? 'refused' : 'failed');
      return;
    }
    if (proof && subject.kind === 'application')
      await Promise.all(this.open().map((problem) => this.look(problem)));
  }

  /** Reads what proves a problem, once. When Flui did not answer it stays unread, for the next look. */
  async look(problem: Problem): Promise<void> {
    const { diagnosisId, subjectId } = problem;
    if (!diagnosisId || !subjectId || this.evidence().has(diagnosisId)) return;
    let found: Evidence | null = null;
    try {
      const diagnosis: CrashDiagnosis = await firstValueFrom(
        this.applications.crashDiagnosesControllerGetOne(subjectId, diagnosisId),
      );
      found = evidenceOf(diagnosis);
    } catch (error) {
      if (!isRefusal(error)) return;
    }
    this.evidence.update((all) => new Map(all).set(diagnosisId, found));
  }

  async lookForRoom(clusterId: string): Promise<void> {
    const answer = await firstValueFrom(
      this.clusters.clustersControllerCheckResourceAvailability(clusterId),
    ).catch(() => null);
    this.room.set(
      answer &&
        saySpace(
          parseCpuToMillicores(answer.available.cpu),
          parseMemoryToMi(answer.available.memory),
        ),
    );
  }

  async accept(problem: Problem): Promise<boolean> {
    const { diagnosisId, subjectId } = problem;
    if (!diagnosisId || !subjectId) return false;
    const done = await this.diagnoses.apply(subjectId, diagnosisId);
    if (done && this.subject) await this.load({ ...this.subject });
    return done;
  }

  private ask(subject: ProblemSubject) {
    if (subject.kind === 'application') {
      return this.api.problemsControllerOfApplication(subject.id, 'all', PAST);
    }
    return subject.kind === 'server'
      ? this.api.problemsControllerList('all', PAST, subject.cluster, subject.name)
      : this.api.problemsControllerList('all', PAST, subject.id);
  }
}

/** The open problems of everything the caller may see, for the screens that sum it up. */
@Injectable({ providedIn: 'root' })
export class OpenProblems {
  private readonly api = inject(ProblemsService);
  private readonly found = signal<readonly Problem[]>([]);

  readonly all = this.found.asReadonly();

  async load(): Promise<void> {
    try {
      const answer: ProblemsDto = await firstValueFrom(
        this.api.problemsControllerList('open', 200),
      );
      this.found.set(answer.problems);
    } catch (error) {
      const status = error instanceof HttpErrorResponse ? error.status : 0;
      if (status) this.found.set([]);
    }
  }
}
