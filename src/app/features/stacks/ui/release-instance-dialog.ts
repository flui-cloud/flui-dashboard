import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { Component, computed, inject, resource, signal } from '@angular/core';
import { MaskModeService } from '../../../core/services/mask-mode.service';
import { ToastService } from '../../../shared/services/toast.service';
import { FlDialog } from '../../../ui/overlays/dialog-frame';
import { FlAlert } from '../../../ui/patterns/alert';
import { FlErrorState, FlLoadingState } from '../../../ui/patterns/states';
import { FlButton } from '../../../ui/primitives/button';
import { FlStatus } from '../../../ui/primitives/status';
import { promotionErrorText } from '../../components/application/app-promotion';
import { AppPromotionPreview } from '../../components/application/app-promotion-preview';
import type { InstancePageStore } from '../data/instance-page.store';
import { ReleaseOutcome, releaseEach, warningsAmong } from '../data/instance-release';
import { InstanceReleasesService } from '../data/instance-releases.service';

/** All that was tried together goes together, unless somebody takes a component out. */
@Component({
  selector: 'app-release-instance-dialog',
  imports: [
    AppPromotionPreview,
    FlAlert,
    FlButton,
    FlDialog,
    FlErrorState,
    FlLoadingState,
    FlStatus,
  ],
  template: `
    <fl-dialog title="Release this version" [wide]="true">
      @if (masked()) {
        <fl-alert title="Mask mode is on">
          Names are hidden, so nothing can be released. Turn it off to do it.
        </fl-alert>
      } @else if (outcome(); as done) {
        <ul class="flex flex-col gap-2" data-testid="release-outcome">
          @for (one of done; track one.component) {
            <li>
              <span class="flex flex-wrap items-center justify-between gap-x-4">
                <span class="font-medium">{{ one.component }}</span>
                <fl-status
                  [tone]="one.error ? 'error' : 'success'"
                  [label]="one.error ? 'Not released' : 'Release started'"
                />
              </span>
              @if (one.error) {
                <span class="text-fl-body-sm text-fl-ink-muted">{{ one.error }}</span>
              }
            </li>
          }
        </ul>
        <fl-alert
          tone="warning"
          [title]="started() ? 'Only part of it was released' : 'Nothing was released'"
        >
          @if (started()) {
            The stack now runs only part of what was tried together. Release the rest, or roll back
            what started from the history of each application.
          } @else {
            The stack still runs what it ran before.
          }
        </fl-alert>
      } @else if (found.error()) {
        <fl-error-state
          title="Could not check it"
          [compact]="true"
          [reason]="wording(found.error())"
          (retry)="found.reload()"
        />
      } @else if (found.isLoading()) {
        <fl-loading-state [rows]="5" />
      } @else if (found.value(); as what) {
        @if (!what.releases.length) {
          <p data-testid="nothing-to-release">
            {{ what.stack }} already runs what this instance runs. There is nothing to release.
          </p>
        } @else {
          <p>
            {{ what.stack }} would run the exact images tried here, without building them again.
            Each is an ordinary release that can be rolled back.
          </p>
          @for (one of what.releases; track one.component) {
            <section
              class="flex flex-col gap-3 border-t border-fl-border-subtle pt-3"
              data-testid="component-release"
            >
              <label class="fl-check font-medium">
                <input
                  type="checkbox"
                  [checked]="!left().has(one.component)"
                  [disabled]="sending()"
                  (change)="toggle(one.component)"
                />
                {{ one.component }}
              </label>
              @if (!left().has(one.component)) {
                <app-promotion-preview
                  [plan]="one.preview"
                  [warnings]="warnings(one)"
                  [disabled]="sending()"
                  [accepted]="accepted().has(one.component)"
                  (acceptedChange)="accept(one.component, $event)"
                />
              }
            </section>
          }
          @if (refused()) {
            <fl-alert tone="warning" title="Nothing starts like this" data-testid="release-held">
              All those selected have to be possible. Take out the ones that are not to release the
              others.
            </fl-alert>
          }
        }
        @if (what.unknown.length) {
          <p class="text-fl-body-sm text-fl-ink-muted" data-testid="release-unknown">
            Left as they are, because Flui has no record of their exact image:
            {{ what.unknown.join(', ') }}.
          </p>
        }
        @if (what.nowhere.length) {
          <p class="text-fl-body-sm text-fl-ink-muted">
            Not in {{ what.stack }}, or not for you to see: {{ what.nowhere.join(', ') }}.
          </p>
        }
      }
      <ng-container dialogFooter>
        @if (outcome()) {
          <button flButton type="button" (click)="ref.close()">Close</button>
          <button flButton="primary" type="button" (click)="again()">Check again</button>
        } @else {
          <button flButton="ghost" type="button" (click)="ref.close()">Cancel</button>
          <button
            flButton="primary"
            type="button"
            [disabled]="!ready()"
            (click)="release()"
            data-testid="release-instance"
          >
            {{ sending() ? 'Starting…' : 'Release' }}
          </button>
        }
      </ng-container>
    </fl-dialog>
  `,
})
export class ReleaseInstanceDialog {
  protected readonly ref = inject<DialogRef<void>>(DialogRef);
  private readonly store = inject<InstancePageStore>(DIALOG_DATA);
  private readonly releases = inject(InstanceReleasesService);
  private readonly toast = inject(ToastService);
  protected readonly masked = inject(MaskModeService).enabled;

  /** Of the instance as it was opened: another reading of the page changes nothing here. */
  private readonly instance = this.store.instance()!;
  protected readonly found = resource({
    params: () => (this.masked() ? undefined : this.instance),
    loader: ({ params }) => this.releases.find(params),
  });
  protected readonly left = signal<ReadonlySet<string>>(new Set());
  protected readonly accepted = signal<ReadonlySet<string>>(new Set());
  protected readonly sending = signal(false);
  protected readonly outcome = signal<readonly ReleaseOutcome[] | null>(null);
  protected readonly started = computed(() => !!this.outcome()?.some(({ error }) => !error));

  private readonly chosen = computed(() =>
    this.found.hasValue()
      ? this.found.value().releases.filter(({ component }) => !this.left().has(component))
      : [],
  );
  protected readonly refused = computed(() => this.chosen().some((one) => !one.preview.possible));
  protected readonly ready = computed(
    () =>
      this.chosen().length > 0 &&
      !this.refused() &&
      !this.masked() &&
      !this.sending() &&
      !this.found.isLoading() &&
      this.chosen().every((one) => !one.preview.confirmation || this.accepted().has(one.component)),
  );

  protected readonly warnings = (one: Parameters<typeof warningsAmong>[0]) =>
    warningsAmong(one, this.chosen());
  protected readonly wording = (error: Error | undefined) =>
    promotionErrorText(error?.cause ?? error);

  protected toggle(component: string): void {
    this.left.update((left) => withOrWithout(left, component, !left.has(component)));
  }

  protected accept(component: string, yes: boolean): void {
    this.accepted.update((accepted) => withOrWithout(accepted, component, yes));
  }

  protected again(): void {
    this.outcome.set(null);
    this.accepted.set(new Set());
    this.found.reload();
  }

  protected async release(): Promise<void> {
    if (!this.ready()) return;
    this.sending.set(true);
    const done = await releaseEach(
      this.chosen(),
      (one) => this.releases.release(one),
      promotionErrorText,
    );
    this.sending.set(false);
    if (done.some(({ error }) => error)) {
      this.outcome.set(done);
      return;
    }
    this.toast.showSuccess({
      title: done.length === 1 ? 'Release started' : `${done.length} releases started`,
      message: `${done.map(({ component }) => component).join(', ')}: the history of each application says how it goes.`,
    });
    this.ref.close();
  }
}

function withOrWithout(all: ReadonlySet<string>, one: string, wanted: boolean): Set<string> {
  const next = new Set(all);
  if (wanted) next.add(one);
  else next.delete(one);
  return next;
}
