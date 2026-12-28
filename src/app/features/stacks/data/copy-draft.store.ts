import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { MaskModeService } from '../../../core/services/mask-mode.service';
import {
  Answer,
  Ask,
  CopyChoices,
  CopyPlan,
  VersionChoice,
  VersionChoices,
  answersOf,
  askKey,
  asksOf,
  isHalfSaid,
  mergeAsks,
  versionsOf,
} from './copy-draft';

const UNANSWERED: Answer = { use: '', value: '' };

export interface DependencyChoice {
  readonly applicationId?: string;
  readonly address?: string;
}

/** What a person says of a copy, and what the API answers it would be. One change, one new answer. */
@Injectable()
export class CopyDraftStore {
  private readonly mask = inject(MaskModeService);
  private ask: ((choices: CopyChoices) => Promise<CopyPlan>) | null = null;
  private wordError: (error: unknown) => string = String;
  private turn = 0;

  readonly versions = signal<VersionChoices>({});
  readonly dependencies = signal<Readonly<Record<string, DependencyChoice>>>({});
  readonly clusterId = signal<string | null>(null);
  readonly asks = signal<readonly Ask[]>([]);
  private readonly answers = signal<Readonly<Record<string, Answer>>>({});

  readonly plan = signal<CopyPlan | null>(null);
  readonly planning = signal(false);
  readonly error = signal<string | null>(null);
  /** Names are stand-ins then, and nothing could be asked with them. */
  readonly masked = this.mask.enabled;

  readonly halfSaid = computed(
    () =>
      isHalfSaid(this.versions()) ||
      Object.values(this.dependencies()).some((choice) => choice.address === '') ||
      Object.values(this.answers()).some((answer) => answer.use === 'value' && !answer.value),
  );
  readonly mayMake = computed(
    () =>
      !this.masked() &&
      !this.planning() &&
      !this.halfSaid() &&
      !this.error() &&
      !!this.plan()?.possible,
  );

  constructor() {
    effect(() => {
      if (!this.masked()) untracked(() => void this.replan());
    });
  }

  start(ask: (choices: CopyChoices) => Promise<CopyPlan>, wordError: (e: unknown) => string): void {
    this.ask = ask;
    this.wordError = wordError;
    void this.replan();
  }

  choices(): CopyChoices {
    const versions = versionsOf(this.versions());
    const dependencyChoices = Object.entries(this.dependencies()).flatMap(([name, choice]) =>
      choice.applicationId || choice.address ? [{ name, ...choice }] : [],
    );
    const answers = answersOf(this.asks(), this.answers());
    const clusterId = this.clusterId();
    return {
      ...(clusterId ? { clusterId } : {}),
      ...(versions.length ? { versions } : {}),
      ...(dependencyChoices.length ? { dependencyChoices } : {}),
      ...(answers.length ? { answers } : {}),
    };
  }

  setVersion(component: string, choice: VersionChoice): void {
    this.versions.update((all) => ({ ...all, [component]: choice }));
    if (choice.from === 'current' || choice.ref.trim()) void this.replan();
  }

  setCluster(clusterId: string): void {
    this.clusterId.set(clusterId);
    this.dependencies.set({});
    void this.replan();
  }

  setDependency(name: string, choice: DependencyChoice): void {
    this.dependencies.update((all) => ({ ...all, [name]: choice }));
    if (choice.address !== '') void this.replan();
  }

  answerTo(ask: Ask): Answer {
    return this.answers()[askKey(ask)] ?? UNANSWERED;
  }

  /** A value that is only missing changes nothing else of the plan; what points outside can decide it. */
  answer(ask: Ask, answer: Answer): void {
    this.answers.update((all) => ({ ...all, [askKey(ask)]: answer }));
    if (ask.kind === 'outside' && (answer.use !== 'value' || answer.value)) void this.replan();
  }

  /** Another value for a variable the copy would take from the original as it is. */
  replace(component: string, name: string): void {
    const ask: Ask = {
      kind: 'same',
      component,
      name,
      takesValue: true,
      required: false,
      reason: 'Left blank, the copy uses the value of the original.',
    };
    if (this.asks().some((known) => askKey(known) === askKey(ask))) return;
    this.asks.update((all) => [...all, ask]);
  }

  async replan(): Promise<void> {
    if (!this.ask || this.masked()) return;
    const turn = ++this.turn;
    this.planning.set(true);
    try {
      const plan = await this.ask(this.choices());
      if (turn !== this.turn) return;
      this.plan.set(plan);
      this.asks.update((known) => mergeAsks(known, asksOf(plan), this.answers()));
      this.error.set(null);
    } catch (error) {
      if (turn === this.turn) this.error.set(this.wordError(error));
    } finally {
      if (turn === this.turn) this.planning.set(false);
    }
  }
}
