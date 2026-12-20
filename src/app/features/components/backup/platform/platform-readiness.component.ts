import { Component, OnInit, inject, signal } from '@angular/core';
import { FlPanel } from '../../../../ui/patterns/panel';
import { FlStatus } from '../../../../ui/primitives/status';
import { PlatformBackupService, PlatformReadiness } from '../../../service/platform-backup.service';

/**
 * The conditions a rebuild of Flui depends on, each with the command that
 * fixes it. Hidden when the installation does not answer: the route is for
 * administrators, and older installations do not have it.
 */
@Component({
  selector: 'app-platform-readiness',
  imports: [FlPanel, FlStatus],
  template: `
    @if (readiness(); as r) {
      <fl-panel title="Could Flui be rebuilt from its backup?">
        <fl-status
          panelActions
          [tone]="r.ready ? 'success' : 'error'"
          [label]="r.ready ? 'Yes' : 'Not yet'"
          data-testid="platform-readiness-verdict"
        />
        <ul class="flex flex-col gap-2">
          @for (c of r.conditions; track c.id) {
            <li class="flex flex-col gap-1" [attr.data-testid]="'readiness-' + c.id">
              <fl-status [tone]="c.ok ? 'success' : 'error'" [label]="c.says" />
              @if (!c.ok && c.fix) {
                <code
                  class="fl-mono ml-6 w-fit rounded-fl-md border border-fl-border bg-fl-surface-subtle px-2 py-1"
                  >{{ c.fix }}</code
                >
              }
            </li>
          }
        </ul>
        <p class="mt-3 text-fl-body-sm text-fl-ink-muted">
          The platform key and its recovery copy live on your computer, so only it can check them:
          <code class="fl-mono">flui backup platform status</code>
        </p>
      </fl-panel>
    }
  `,
})
export class PlatformReadinessComponent implements OnInit {
  private readonly platform = inject(PlatformBackupService);
  readonly readiness = signal<PlatformReadiness | null>(null);

  ngOnInit(): void {
    this.platform.readiness().then(
      (r) => this.readiness.set(r),
      () => this.readiness.set(null),
    );
  }
}
