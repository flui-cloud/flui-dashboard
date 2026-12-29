import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, signal } from '@angular/core';
import type { RecreateWithDataDto } from '../../../core/api/model/recreateWithDataDto';
import { originOf } from './data-origin';
import { DataKey, DataKeyUse, RealDataPlan, stoppedFor } from './real-data';

export type RealDataConfirmation = RecreateWithDataDto;
export type RealDataChoices = Pick<RealDataConfirmation, 'dataKeys' | 'databases'>;
type DataChoice = NonNullable<RealDataChoices['databases']>[number];

/** What a person says before the data of the original is copied: which, about its keys, and that they know. */
@Injectable()
export class RealDataDraft {
  /** Only what a person named: what the rest does then is for Flui to say, and may change with it. */
  private readonly chosen = signal<RealDataChoices>({});
  private answered: RealDataChoices = {};
  private turn = 0;
  private answeredTurn = 0;
  private readonly said = signal<readonly string[]>([]);
  /** The stop of the original as it was shown to who said yes to it. Of any other it is asked again. */
  private readonly agreed = signal<string | null>(null);
  /** The stop that some files need, as it was last shown. */
  private needed: string | null = null;
  /** It was agreed to, and what is copied or what stops is no longer the same. */
  readonly stopTakenBack = signal(false);
  readonly typed = signal('');

  /**
   * Flui answers for what is chosen; a key of what is no longer copied is not
   * asked for any more. What it refuses to answer for is taken back, so trying
   * again shows what could be answered last.
   */
  async plan<T>(
    ask: (choices: RealDataChoices) => Promise<T>,
    dataOf: (found: T) => RealDataPlan,
  ): Promise<T> {
    const asked = this.chosen();
    const turn = ++this.turn;
    try {
      const { found, choices } = await this.asked(asked, ask, dataOf);
      if (turn > this.answeredTurn) {
        this.answeredTurn = turn;
        this.answered = choices;
      }
      if (this.agreed() !== stopKey(dataOf(found))) this.takeStopBack();
      this.showNeeded(dataOf(found));
      return found;
    } catch (error) {
      const isRefused =
        error instanceof HttpErrorResponse && [400, 403, 409].includes(error.status);
      if (isRefused && this.chosen() === asked) this.chosen.set(this.answered);
      throw error;
    }
  }

  setUse(plan: RealDataPlan, key: DataKey, use: DataKeyUse): void {
    const dataKeys = keysIn(plan).map((k) => (isSame(key)(k) ? { ...k, use } : k));
    this.chosen.update((all) => ({ ...all, dataKeys }));
  }

  choose(choice: DataChoice): void {
    this.chosen.update((all) => ({
      ...all,
      databases: [...(all.databases ?? []).filter((c) => c.component !== choice.component), choice],
    }));
    this.said.set([]);
    this.takeStopBack();
  }

  /** What can be copied, and from where, is another matter on another cluster. */
  moved(): void {
    this.chosen.set({});
    this.answered = {};
    this.answeredTurn = this.turn;
    this.forget();
  }

  says(what: string): boolean {
    return this.said().includes(what);
  }

  say(what: string, yes: boolean): void {
    this.said.update((all) => [...all.filter((w) => w !== what), ...(yes ? [what] : [])]);
  }

  stops(plan: RealDataPlan | null | undefined): boolean {
    if (!plan?.stop?.possible) return false;
    return stoppedFor(plan).length > 0 || this.agreed() === stopKey(plan);
  }

  /** Left running, what is copied only with it stopped starts empty. */
  setStop(plan: RealDataPlan, yes: boolean): void {
    if (!yes) stoppedFor(plan).forEach((component) => this.choose({ component, use: 'empty' }));
    this.agreed.set(yes ? stopKey(plan) : null);
    this.stopTakenBack.set(false);
  }

  /** Whoever typed the name before had not seen this stop. */
  private showNeeded(plan: RealDataPlan): void {
    const needed = stoppedFor(plan).length ? stopKey(plan) : null;
    if (needed !== null && needed !== this.needed) this.typed.set('');
    this.needed = needed;
  }

  private takeStopBack(): void {
    if (this.agreed() === null) return;
    this.agreed.set(null);
    this.stopTakenBack.set(true);
  }

  /** Said for one attempt only: the next one is confirmed anew. */
  forget(): void {
    this.said.set([]);
    this.typed.set('');
    this.agreed.set(null);
    this.stopTakenBack.set(false);
  }

  /** Null until everything that has to be said is said. It holds all that was shown, changed or not. */
  confirmation(plan: RealDataPlan | null | undefined): RealDataConfirmation | null {
    const confirm = this.typed().trim();
    if (!plan || plan.refused.length || confirm !== plan.confirm.trim()) return null;
    const stops = this.stops(plan);
    if (!stops && stoppedFor(plan).length) return null;
    if (toSay(plan, stops).some(({ id }) => !this.says(id))) return null;
    return {
      confirm,
      databases: plan.choices.map((choice) => ({
        component: choice.component,
        use: choice.use,
        ...originOf(choice),
        ...(hasToBeSaid(choice, stops) ? { confirm: choice.confirm! } : {}),
      })),
      ...(plan.dataKeys.length ? { dataKeys: keysIn(plan) } : {}),
      ...(plan.notAnonymized.length ? { withoutAnonymization: true } : {}),
      ...(plan.uncheckedBackups.length ? { uncheckedBackups: true } : {}),
      ...(stops ? { stopOriginal: plan.stop!.minutes } : {}),
    };
  }

  private async asked<T>(
    choices: RealDataChoices,
    ask: (choices: RealDataChoices) => Promise<T>,
    dataOf: (found: T) => RealDataPlan,
  ): Promise<{ found: T; choices: RealDataChoices }> {
    const { dataKeys } = choices;
    const found = await ask(choices);
    const { databases, dataKeys: known } = dataOf(found);
    const needed = dataKeys?.filter((k) => known.some(isSame(k)));
    if (!dataKeys || !databases.length || needed?.length === dataKeys.length) {
      return { found, choices };
    }
    const fewer = { ...choices, dataKeys: needed };
    if (this.chosen() === choices) this.chosen.set(fewer);
    return { found: await ask(fewer), choices: fewer };
  }
}

/** One thing a person confirms apart from the rest. Of another list or another backup it is asked again. */
export interface ToSay {
  readonly id: string;
  /** `as-it-is`, `unchecked`, or what the plan asks to have confirmed of one component. */
  readonly kind: string;
  readonly of: string;
}

/** With the original stopped, files are of one moment: there is nothing approximate to know of. */
const hasToBeSaid = (
  { use, confirm }: Pick<RealDataPlan['choices'][number], 'use' | 'confirm'>,
  stops: boolean,
): boolean => use === 'copy' && !!confirm && !(stops && confirm === 'approximate');

const stopKey = ({ stop }: RealDataPlan): string | null =>
  stop?.possible ? JSON.stringify([stop.minutes, stop.mostMinutes, stop.applications]) : null;

export function toSay(
  { choices, notAnonymized, uncheckedBackups }: RealDataPlan,
  stops = false,
): ToSay[] {
  const say = (kind: ToSay['kind'], of: readonly string[], about: unknown = of): ToSay => ({
    id: JSON.stringify([kind, about]),
    kind,
    of: of.join(', '),
  });
  const backupOf = (name: string) => originOf(choices.find((c) => c.component === name) ?? {});
  return [
    ...choices.flatMap((choice) =>
      hasToBeSaid(choice, stops) ? [say(choice.confirm!, [choice.component])] : [],
    ),
    ...(notAnonymized.length ? [say('as-it-is', notAnonymized)] : []),
    ...(uncheckedBackups.length
      ? [
          say(
            'unchecked',
            uncheckedBackups,
            uncheckedBackups.map((name) => [name, backupOf(name)]),
          ),
        ]
      : []),
  ];
}

const isSame =
  (one: Pick<DataKey, 'component' | 'name'>) =>
  (other: Pick<DataKey, 'component' | 'name'>): boolean =>
    one.component === other.component && one.name === other.name;

const keysIn = ({ dataKeys }: RealDataPlan) =>
  dataKeys.map(({ component, name, use }) => ({ component, name, use }));
