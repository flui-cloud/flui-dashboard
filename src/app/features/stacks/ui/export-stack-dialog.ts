import { DIALOG_DATA, Dialog, DialogRef } from '@angular/cdk/dialog';
import { Component, Injectable, computed, inject, resource } from '@angular/core';
import { MaskModeService } from '../../../core/services/mask-mode.service';
import { FlDialog } from '../../../ui/overlays/dialog-frame';
import { FlAlert } from '../../../ui/patterns/alert';
import { FlLoadingState } from '../../../ui/patterns/states';
import { FlButton } from '../../../ui/primitives/button';
import { saveBlob } from '../../components/database-console/object-store-format';
import { stackErrorText } from '../data/stack-errors';
import { StacksService } from '../data/stacks.service';

export interface ExportStackOptions {
  readonly id: string;
  readonly projectId: string;
  readonly name: string;
}

@Component({
  selector: 'app-export-stack-dialog',
  imports: [FlAlert, FlButton, FlDialog, FlLoadingState],
  template: `
    <fl-dialog [title]="'Export ' + data.name">
      @if (masked()) {
        <fl-alert title="Mask mode is on">
          The file would hold masked names. Turn mask mode off to export the stack.
        </fl-alert>
      } @else if (problem()) {
        <fl-alert tone="error" title="The stack cannot be exported">{{ problem() }}</fl-alert>
      } @else if (!file()) {
        <fl-loading-state [rows]="2" />
      } @else {
        <p>The file says where each application comes from. Values of variables are never in it.</p>
        @if (file()!.notes.length) {
          <p class="mt-3 font-medium">Not in the file</p>
          <ul class="mt-1 flex list-disc flex-col gap-1 pl-5" data-testid="export-notes">
            @for (note of file()!.notes; track note) {
              <li>{{ note }}</li>
            }
          </ul>
        }
      }
      <ng-container dialogFooter>
        <button flButton="ghost" type="button" (click)="ref.close()">Close</button>
        <button
          flButton="primary"
          type="button"
          [disabled]="!file()"
          (click)="save()"
          data-testid="download-stack"
        >
          Download
        </button>
      </ng-container>
    </fl-dialog>
  `,
})
export class ExportStackDialog {
  protected readonly data = inject<ExportStackOptions>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<void>>(DialogRef);
  private readonly stacks = inject(StacksService);
  protected readonly masked = inject(MaskModeService).enabled;

  private readonly answer = resource({
    params: () => (this.masked() ? undefined : this.data),
    loader: ({ params }) => this.stacks.export(params),
  });
  protected readonly file = computed(() => (this.answer.hasValue() ? this.answer.value() : null));
  protected readonly problem = computed(() => {
    const error = this.answer.error();
    return error ? stackErrorText(error.cause ?? error, { doing: 'export' }) : null;
  });

  protected save(): void {
    const file = this.file();
    if (!file) return;
    saveBlob(new Blob([file.manifest], { type: 'application/yaml' }), file.fileName);
    this.ref.close();
  }
}

@Injectable({ providedIn: 'root' })
export class ExportStackService {
  private readonly dialog = inject(Dialog);

  open(options: ExportStackOptions): void {
    this.dialog.open<void, ExportStackOptions>(ExportStackDialog, {
      data: options,
      backdropClass: 'fl-backdrop',
      ariaModal: true,
      autoFocus: 'dialog',
    });
  }
}
