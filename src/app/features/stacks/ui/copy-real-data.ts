import { Component, computed, input } from '@angular/core';
import { FlAlert } from '../../../ui/patterns/alert';
import { FlDetails } from '../../../ui/patterns/details';
import { NOT_SEPARATE, mayReachOriginal } from '../data/copy-plan-view';
import { momentCopied } from '../data/data-origin';
import { Held, RealData, checkedText, isInside, realDataMark, stageText } from '../data/real-data';

/** Where the data is no longer in it, or is on its way out, there is nothing to send. */
const ACTS: Partial<Record<RealData['state'], string>> = {
  ready: 'It can send email and take payments with this data.',
  waiting: 'Once it runs, it can send email and take payments with this data.',
  copying: 'Once it runs, it can send email and take payments with this data.',
  preparing: 'Once it runs, it can send email and take payments with this data.',
};

/** Stays on the page for as long as data of the original is, or may be, in the copy. */
@Component({
  selector: 'app-copy-real-data',
  imports: [FlAlert, FlDetails],
  template: `
    @if (shown(); as real) {
      <fl-alert [tone]="real.tone" [title]="real.title" data-testid="copy-real-data">
        <span class="flex flex-col gap-1">
          @if (real.stage) {
            <span data-testid="real-stage">{{ real.stage }}</span>
          }
          @if (real.asItIs) {
            <span>Whoever may use it can read names and addresses of real people.</span>
          }
          @if (permanent()) {
            @if (reaches()) {
              <span data-testid="not-separate">{{ notSeparate }}</span>
            }
            @if (real.acts; as acts) {
              <span data-testid="acts-outside">{{ acts }}</span>
            }
          }
          <fl-details
            label="What is in it"
            about="of the original"
            [items]="real.inside"
            data-testid="real-inside"
          />
        </span>
      </fl-alert>
    }
  `,
  host: { class: 'block empty:hidden' },
})
export class CopyRealData {
  readonly copy = input.required<Held>();
  readonly permanent = input(false);
  readonly reachesOriginal = input<boolean | null>();

  protected readonly notSeparate = NOT_SEPARATE;
  protected readonly reaches = computed(() => mayReachOriginal(this.reachesOriginal()));

  protected readonly shown = computed(() => {
    const { realData, state } = this.copy();
    if (!realData || state === 'removed') return null;
    const mark = realDataMark(this.copy());
    const toldByFailure = state === 'failed' && realData.state === 'cleared';
    if (!mark && toldByFailure) return null;
    return {
      tone: mark?.tone === 'error' || mark?.tone === 'warning' ? mark.tone : ('info' as const),
      title: titleOf(realData, !!mark),
      stage: stageText(realData),
      inside: insideOf(realData),
      asItIs: realData.state === 'ready' && realData.notAnonymized,
      acts: ACTS[realData.state],
    };
  });
}

function insideOf(realData: RealData): string[] {
  const { databases, choices } = realData;
  const empty = choices.filter((c) => c.use === 'empty').map((c) => c.component);
  return [
    ...databases.map(
      (d) => `${d.name}: ${checkedText(realData, d)}${momentCopied(choices, d.name)}`,
    ),
    ...(isInside(realData) && empty.length
      ? [`Not copied, started empty: ${empty.join(', ')}`]
      : []),
  ];
}

function titleOf(realData: RealData, marked: boolean): string {
  const { state, notAnonymized } = realData;
  if (isInside(realData)) {
    return notAnonymized
      ? 'It holds real data that is not anonymized'
      : 'It holds data of the original';
  }
  if (state === 'waiting') return 'It waits for the data of the original';
  if (!marked) return 'The data of the original is no longer in it';
  return notAnonymized
    ? 'What was saved of it is real data that is not anonymized'
    : 'What was saved of it holds data of the original';
}
