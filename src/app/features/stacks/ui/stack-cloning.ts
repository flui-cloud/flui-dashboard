import { Dialog } from '@angular/cdk/dialog';
import {
  Component,
  computed,
  effect,
  inject,
  linkedSignal,
  output,
  resource,
  signal,
} from '@angular/core';
import { PermissionService } from '../../../core/services/permission.service';
import { ToastService } from '../../../shared/services/toast.service';
import { ConfirmService } from '../../../ui/overlays/confirm';
import { FlAlert } from '../../../ui/patterns/alert';
import { FlButton } from '../../../ui/primitives/button';
import { Clone, CopiesService } from '../data/copies.service';
import { CopyAct, copyErrorText } from '../data/copy-errors';
import { stepsAlone } from '../data/instance-data-view';
import { needsDataRole } from '../data/real-data';
import { failedTitle, isGone } from '../data/stack-errors';
import { StackPageStore } from '../data/stack-page.store';
import { whileMoving } from '../data/while-moving';
import { CopyProgress } from './copy-progress';
import { CopyRealData } from './copy-real-data';
import { OriginalStopped } from './original-stopped';
import { DataChecked } from './data-checked';
import { InstanceData } from './instance-data';
import { NotReadAgain } from './not-read-again';
import { RealDataDialog, RealDataTarget } from './real-data-dialog';
import { Said } from './said';

/** A permanent copy on its way: how far it is, why it stopped, going on and giving it up. */
@Component({
  selector: 'app-stack-cloning',
  imports: [
    CopyProgress,
    CopyRealData,
    OriginalStopped,
    DataChecked,
    FlAlert,
    FlButton,
    InstanceData,
    NotReadAgain,
    Said,
  ],
  template: `
    @if (unread(); as reason) {
      <app-not-read-again [title]="unreadTitle()" [reason]="reason" (retry)="answer.reload()" />
    }
    @if (clone(); as copy) {
      @switch (copy.state) {
        @case ('making') {
          <app-copy-progress
            [title]="title()"
            [progress]="copy.progress"
            [waitingFor]="copy.waitingFor"
            [trouble]="copy.trouble"
          />
        }
        @case ('leaving') {
          <fl-alert title="This copy is being removed">
            <app-said [text]="copy.error || 'The original does not change.'" />
          </fl-alert>
        }
        @case ('needs_check') {
          <fl-alert tone="warning" title="The data of this copy needs a check">
            <app-said [text]="copy.error || 'A release may have left its data half changed.'" />
            @if (mayGoOn()) {
              <app-data-checked
                alertActions
                [working]="working()"
                [(checked)]="checked"
                (go)="goOn(true)"
              />
            }
          </fl-alert>
        }
        @case ('failed') {
          <fl-alert tone="error" title="This copy stopped" data-testid="clone-failed">
            @if (copy.error; as why) {
              <app-said [text]="why" />
            }
            @if (copy.copiesDataAgain) {
              <span class="mt-1 block" data-testid="clone-data-again">
                {{
                  mayCopyData()
                    ? 'It goes on once the data of the original is copied again.'
                    : needsRole
                }}
              </span>
            }
            @if (mayGoOn() && copy.copiesDataAgain && mayCopyData()) {
              <button
                alertActions
                flButton
                size="sm"
                type="button"
                [disabled]="working()"
                (click)="copyDataAgain(copy)"
                data-testid="copy-data-again"
              >
                Copy the data again
              </button>
            }
            @if (mayGoOn() && !copy.copiesDataAgain) {
              <button
                alertActions
                flButton
                size="sm"
                type="button"
                [disabled]="working()"
                (click)="goOn(false)"
              >
                Go on
              </button>
            }
          </fl-alert>
        }
      }
      <app-original-stopped [stopped]="copy.realData?.originalStopped" />
      <app-copy-real-data
        [copy]="copy"
        [permanent]="true"
        [reachesOriginal]="copy.reachesOriginal"
      />
      @if (copy.steps.length) {
        <app-instance-data [data]="dataOf(copy)" />
      }
      @if (copy.state && copy.state !== 'leaving' && mayGiveUp()) {
        <div>
          <button
            flButton="ghost"
            size="sm"
            type="button"
            [disabled]="working()"
            (click)="giveUp()"
            data-testid="give-up-clone"
          >
            Give up this copy
          </button>
        </div>
      }
    }
  `,
  host: { class: 'fl-stack' },
})
export class StackCloning {
  private readonly store = inject(StackPageStore);
  private readonly copies = inject(CopiesService);
  private readonly permissions = inject(PermissionService);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);
  private readonly dialog = inject(Dialog);

  readonly done = output<void>();
  readonly gone = output<void>();

  protected readonly answer = resource({
    params: () => {
      const stack = this.store.stack();
      return stack ? { id: stack.id, projectId: stack.projectId } : undefined;
    },
    loader: ({ params }) => this.copies.cloning(params),
  });
  protected readonly clone = linkedSignal<Clone | undefined, Clone | null>({
    source: () => (this.answer.hasValue() ? this.answer.value() : undefined),
    computation: (now, before) => now ?? before?.value ?? null,
  });
  protected readonly unread = computed(() => {
    const error = this.answer.error();
    const cause = error?.cause ?? error;
    return cause && !isGone(cause) ? copyErrorText(cause, 'read') : null;
  });
  protected readonly unreadTitle = computed(() =>
    this.clone() ? 'This may no longer be how far it is' : 'Could not read how far this copy is',
  );
  protected readonly title = computed(() => {
    const of = this.clone()?.copyOf;
    return of ? `Being made as a copy of ${of}` : 'Being made as a copy';
  });
  protected readonly working = signal(false);
  protected readonly checked = linkedSignal({
    source: () => this.clone()?.state,
    computation: () => false,
  });
  protected readonly mayGoOn = computed(() => this.permissions.can('app:deploy'));
  protected readonly mayCopyData = computed(() => this.permissions.can('data:copy'));
  protected readonly needsRole = needsDataRole(
    'Going on with it means copying its data again, which',
  );
  protected readonly dataOf = ({ steps }: Clone) => stepsAlone(steps);
  protected readonly mayGiveUp = computed(() => this.permissions.can('app:delete'));

  constructor() {
    whileMoving(
      () =>
        ['making', 'leaving'].includes(this.clone()?.state ?? '') ||
        !!this.clone()?.realData?.originalStopped,
      () => this.answer.reload(),
    );
    effect(() => {
      const error = this.answer.error();
      if (error && isGone(error.cause ?? error)) this.gone.emit();
      else if (this.clone() && !this.clone()!.state) this.done.emit();
    });
  }

  protected goOn(dataChecked: boolean): Promise<void> {
    return this.act('change', 'Not started again', () =>
      this.copies.retryClone(this.place(), dataChecked),
    );
  }

  protected copyDataAgain({ name, copyOf, reachesOriginal }: Clone): void {
    const data: RealDataTarget = {
      title: `Copy the data of ${copyOf ?? 'the original'} again?`,
      lost: `What ${name} has now is thrown away.`,
      confirmLabel: 'Copy the data',
      permanent: true,
      reachesOriginal,
      plan: (choices) => this.copies.planCloneDataAgain(this.place(), choices),
      take: async (confirmed) => {
        this.clone.set(await this.copies.copyCloneDataAgain(this.place(), confirmed));
      },
    };
    this.dialog.open(RealDataDialog, {
      data,
      backdropClass: 'fl-backdrop',
      ariaModal: true,
      autoFocus: 'dialog',
    });
  }

  protected async giveUp(): Promise<void> {
    const stack = this.store.stack()!;
    const agreed = await this.confirm.confirm({
      title: `Give up ${stack.name}?`,
      body: 'All that was made for this copy is deleted, with its data. The original does not change.',
      confirmLabel: 'Delete the copy',
      destructive: true,
    });
    if (agreed) {
      await this.act('remove', 'Not deleted', () => this.copies.abandonClone(this.place()));
    }
  }

  private place(): { id: string; projectId: string } {
    const { id, projectId } = this.store.stack()!;
    return { id, projectId };
  }

  private async act(doing: CopyAct, title: string, run: () => Promise<Clone>): Promise<void> {
    this.working.set(true);
    try {
      this.clone.set(await run());
    } catch (error) {
      this.toast.showError({
        title: failedTitle(error, title),
        message: copyErrorText(error, doing),
      });
    } finally {
      this.working.set(false);
    }
  }
}
