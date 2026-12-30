import { DIALOG_DATA, Dialog, DialogRef } from '@angular/cdk/dialog';
import { Component, Injectable, computed, inject, linkedSignal, signal } from '@angular/core';
import { FlDialog } from '../../../ui/overlays/dialog-frame';
import { FlAlert } from '../../../ui/patterns/alert';
import { FlDetails } from '../../../ui/patterns/details';
import { FlField } from '../../../ui/patterns/field';
import { FlButton } from '../../../ui/primitives/button';
import { RUN_LAST_COMMIT, previewErrorText } from '../data/previews-view';
import type { PreviewsStore } from '../data/previews.store';
import type { PullRequest } from '../data/previews.service';
import { StopForksDialog } from './stop-forks-dialog';

type Chosen = Pick<PullRequest, 'repository' | 'number'>;

interface Asked {
  readonly store: PreviewsStore;
  readonly about?: Chosen;
}

@Component({
  selector: 'app-preview-request-dialog',
  imports: [FlAlert, FlButton, FlDialog, FlDetails, FlField],
  template: `
    <fl-dialog title="Preview a pull request">
      @if (repositories.length > 1) {
        <fl-field label="Repository" for="preview-repository">
          <span class="fl-select-wrap">
            <select
              id="preview-repository"
              class="fl-select"
              [disabled]="asking()"
              (change)="repository.set($any($event.target).value)"
            >
              @for (name of repositories; track name) {
                <option [value]="name" [selected]="name === repository()">{{ name }}</option>
              }
            </select>
          </span>
        </fl-field>
      }
      <fl-field
        label="Number of the pull request"
        for="preview-number"
        [hint]="repositories.length === 1 ? 'In ' + repositories[0] + '.' : undefined"
        [error]="error()"
      >
        <div class="fl-input">
          <input
            id="preview-number"
            type="number"
            min="1"
            step="1"
            inputmode="numeric"
            [value]="written()"
            [disabled]="asking()"
            (input)="written.set($any($event.target).value)"
            (keydown.enter)="ask()"
          />
        </div>
      </fl-field>
      @if (inDoubt()) {
        <p class="text-fl-body-sm text-fl-ink-muted">
          Its last commit runs on the data its instance has now.
        </p>
        <label class="fl-check">
          <input
            type="checkbox"
            [checked]="checked()"
            [disabled]="asking()"
            (change)="checked.set($any($event.target).checked)"
            data-testid="data-checked"
          />
          I looked at its data and it is good
        </label>
      } @else {
        <p class="text-fl-body-sm text-fl-ink-muted">
          A temporary copy of its last commit, without the data of the stack.
        </p>
      }
      @if (opens()) {
        <fl-alert
          tone="warning"
          title="Anybody with its address can open it without signing in"
          data-testid="preview-opens"
        >
          <fl-details label="Not all of them" about="can be opened like that"
            >One that shares applications with the stack, or of a pull request from another
            repository, still asks for a sign-in.</fl-details
          >
        </fl-alert>
      }
      <ng-container dialogFooter>
        <button flButton="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button
          flButton="primary"
          type="button"
          [disabled]="!ready()"
          (click)="ask()"
          data-testid="send-preview"
        >
          {{ asking() ? 'Asking…' : inDoubt() ? runLastCommit : 'Preview' }}
        </button>
      </ng-container>
    </fl-dialog>
  `,
})
export class PreviewRequestDialog {
  protected readonly ref = inject<DialogRef<void>>(DialogRef);
  private readonly data = inject<Asked>(DIALOG_DATA);

  protected readonly repositories = this.data.store.repositories();
  protected readonly repository = signal(this.data.about?.repository ?? this.repositories[0]);
  protected readonly written = signal(`${this.data.about?.number ?? ''}`);
  protected readonly number = computed(() =>
    /^[1-9]\d{0,8}$/.test(this.written()) ? Number(this.written()) : null,
  );
  protected readonly opens = computed(
    () => this.data.store.stack()?.instanceDefaults?.signIn === false,
  );
  protected readonly asking = signal(false);
  protected readonly runLastCommit = RUN_LAST_COMMIT;
  protected readonly inDoubt = computed(() => {
    const number = this.number();
    return !!number && this.data.store.inDoubt({ number, repository: this.repository() });
  });
  /** Said of one pull request: for another it is asked again. */
  protected readonly checked = linkedSignal({
    source: () => `${this.repository()} ${this.number()} ${this.inDoubt()}`,
    computation: () => false,
  });
  protected readonly ready = computed(
    () => !this.asking() && !!this.number() && (!this.inDoubt() || this.checked()),
  );
  protected readonly error = signal<string | null>(null);

  protected async ask(): Promise<void> {
    const number = this.number();
    if (!number || !this.ready()) return;
    this.asking.set(true);
    this.error.set(null);
    try {
      await this.data.store.ask(
        number,
        this.repositories.length > 1 ? this.repository() : undefined,
        this.inDoubt(),
      );
      this.ref.close();
    } catch (error) {
      this.error.set(previewErrorText(error, 'ask'));
    } finally {
      this.asking.set(false);
    }
  }
}

@Injectable()
export class PreviewRequestDialogs {
  private readonly dialog = inject(Dialog);

  stopForks(store: PreviewsStore): void {
    this.dialog.open<void, PreviewsStore>(StopForksDialog, {
      data: store,
      backdropClass: 'fl-backdrop',
      ariaModal: true,
      autoFocus: 'dialog',
    });
  }

  ask(store: PreviewsStore, about?: Chosen): void {
    this.dialog.open<void, Asked>(PreviewRequestDialog, {
      data: { store, about },
      backdropClass: 'fl-backdrop',
      ariaModal: true,
      autoFocus: 'first-tabbable',
    });
  }
}
