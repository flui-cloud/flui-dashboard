import { Component, computed, input } from '@angular/core';
import { FlAlert } from '../../../ui/patterns/alert';
import { NOT_SEPARATE, mayReachOriginal } from '../data/copy-plan-view';
import { momentCopied } from '../data/data-origin';
import { Held, RealData, checkedText, isInside, realDataMark, stageText } from '../data/real-data';

/** Stays on the page for as long as data of the original is, or may be, in the copy. */
@Component({
  selector: 'app-copy-real-data',
  imports: [FlAlert],
  template: `
    @if (shown(); as real) {
      <fl-alert [tone]="real.tone" [title]="real.title" data-testid="copy-real-data">
        <span class="flex flex-col gap-1">
          @if (real.stage) {
            <span data-testid="real-stage">{{ real.stage }}</span>
          }
          @for (database of real.databases; track database.name) {
            <span
              ><span class="font-medium">{{ database.name }}</span
              >: {{ database.checked }}</span
            >
          }
          @if (real.empty) {
            <span data-testid="real-empty">Not copied, and started empty: {{ real.empty }}</span>
          }
          @if (real.asItIs) {
            <span>Whoever may use it can read names and addresses of real people.</span>
          }
          @if (permanent()) {
            @if (reaches()) {
              <span data-testid="not-separate">{{ notSeparate }}</span>
            }
            <span
              >Once it runs, nothing keeps it apart: it can send email, take payments and call other
              services with this data.</span
            >
          } @else {
            <span>It reaches neither the internet nor what the stack shares.</span>
          }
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
      databases: realData.databases.map((d) => ({
        name: d.name,
        checked: checkedText(realData, d) + momentCopied(realData.choices, d.name),
      })),
      empty: isInside(realData)
        ? realData.choices
            .filter((c) => c.use === 'empty')
            .map((c) => c.component)
            .join(', ')
        : '',
      asItIs: realData.state === 'ready' && realData.notAnonymized,
    };
  });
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
