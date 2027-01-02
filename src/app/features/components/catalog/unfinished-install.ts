import {
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { CatalogInstallResponseDto } from '../../../core/api/model/models';
import { FlAlert } from '../../../ui/patterns/alert';
import { FlDetails } from '../../../ui/patterns/details';
import { FlButton } from '../../../ui/primitives/button';
import { CatalogService } from '../../service/catalog.service';

const GOING: ReadonlySet<string> = new Set(['PENDING', 'INSTALLING']);

/** An app from the catalog whose setup stopped short, and the way to finish it. */
@Component({
  selector: 'app-unfinished-install',
  imports: [FlAlert, FlDetails, FlButton],
  template: `
    @if (shown(); as install) {
      <fl-alert tone="warning" title="Setup is not finished">
        {{ means() }}
        @if (failure(); as text) {
          <span role="alert" class="block text-fl-error">{{ text }}</span>
        }
        @if (why(); as reason) {
          <fl-details label="What went wrong" [items]="[reason]" />
        }
        @if (canFinish()) {
          <button
            alertActions
            flButton
            size="sm"
            type="button"
            [disabled]="finishing()"
            (click)="finish(install.id)"
          >
            {{ finishing() ? 'Finishing…' : 'Try again' }}
          </button>
        }
      </fl-alert>
    } @else if (underWay()) {
      <fl-alert tone="info" title="Setup is under way" />
    }
  `,
})
export class UnfinishedInstall {
  private readonly catalog = inject(CatalogService);

  readonly installId = input.required<string>();
  readonly canFinish = input(true);
  /** Set by a page that follows the install itself: it is read again when this changes. */
  readonly status = input<CatalogInstallResponseDto.StatusEnum>();
  readonly finished = output<void>();

  private left = false;

  private readonly install = signal<CatalogInstallResponseDto | null>(null);
  protected readonly finishing = signal(false);
  protected readonly failure = signal<string | null>(null);

  readonly shown = computed(() => {
    const install = this.install();
    return install?.canResume || (install && this.finishing()) ? install : null;
  });

  readonly underWay = computed(
    () => !this.status() && !this.shown() && GOING.has(this.install()?.status ?? ''),
  );

  protected readonly why = computed(() => {
    const install = this.install();
    return install?.unfinished?.reason ?? install?.errorMessage ?? null;
  });

  protected readonly means = computed(() => {
    const unfinished = this.install()?.unfinished;
    if (!unfinished) return 'It broke off before the end.';
    const alone = unfinished.finishesAlone;
    if (unfinished.stoppedAt === 'start') {
      return `The app took too long to start.${alone ? ' Flui finishes the setup once it runs.' : ''}`;
    }
    return `The app runs, but the step “${unfinished.step}” failed. ${
      alone ? 'Flui will try again by itself.' : 'It may have no address or administrator yet.'
    }`;
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => (this.left = true));
    effect(() => {
      const id = this.installId();
      this.status();
      untracked(() => {
        if (this.finishing()) return;
        this.failure.set(null);
        void this.load(id);
      });
    });
  }

  protected async finish(id: string): Promise<void> {
    this.finishing.set(true);
    this.failure.set(null);
    try {
      this.ended(await this.catalog.resume(id, this.waitingFor(id)));
    } catch (error) {
      if (id === this.installId()) this.failure.set((error as Error).message);
    } finally {
      this.finishing.set(false);
    }
  }

  private async load(id: string): Promise<void> {
    const install = await this.catalog.getInstall(id);
    if (id !== this.installId()) return;
    this.install.set(install);
    if (this.underWay()) this.ended(await this.catalog.follow(id, this.waitingFor(id)));
  }

  private ended(install: CatalogInstallResponseDto | null): void {
    if (!install) return;
    this.install.set(install);
    if (!install.canResume) this.finished.emit();
  }

  private waitingFor(id: string): () => boolean {
    return () => !this.left && id === this.installId();
  }
}
