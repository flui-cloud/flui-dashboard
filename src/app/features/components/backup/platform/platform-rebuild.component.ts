import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FlPanel } from '../../../../ui/patterns/panel';
import { FlStatus } from '../../../../ui/primitives/status';
import { PlatformBackupService, PlatformRebuild } from '../../../service/platform-backup.service';

/**
 * The rebuild this installation came from, while it is still going on. Hidden
 * when there is none, once it is complete, and when the installation does not
 * answer: the route is for administrators, and older installations do not have it.
 */
@Component({
  selector: 'app-platform-rebuild',
  imports: [FlPanel, FlStatus],
  template: `
    @if (open(); as r) {
      <fl-panel title="Rebuild in progress">
        <fl-status
          panelActions
          [tone]="r.error ? 'error' : 'progress'"
          [label]="stepLabel()"
          data-testid="platform-rebuild-step"
        />
        <p class="text-fl-body-sm text-fl-ink-muted">
          This installation was made from the platform backup of
          <code class="fl-mono">{{ r.lostClusterId }}</code>
          @if (r.takenAt) {
            , taken {{ r.takenAt }}
          }
          .
        </p>
        @if (r.next; as next) {
          <p class="mt-2" data-testid="platform-rebuild-next">
            Next: {{ next.title }}
            <span class="text-fl-ink-muted">({{ next.who === 'you' ? 'you' : 'Flui' }})</span>
          </p>
        }
        @if (r.error; as error) {
          <p class="mt-2 text-fl-danger" data-testid="platform-rebuild-error">
            {{ error.message }}
          </p>
        }
        <ul class="mt-3 flex flex-col gap-1">
          @for (s of r.steps; track s.id) {
            <li [attr.data-testid]="'rebuild-step-' + s.id">
              <fl-status
                [tone]="s.done ? 'success' : 'neutral'"
                [label]="s.number + '. ' + s.title"
              />
            </li>
          }
        </ul>
        <p class="mt-3 text-fl-body-sm text-fl-ink-muted">
          It goes on from any computer that signs in here:
          <code class="fl-mono">flui env rebuild</code>
        </p>
      </fl-panel>
    }
  `,
})
export class PlatformRebuildComponent implements OnInit {
  private readonly platform = inject(PlatformBackupService);
  readonly rebuild = signal<PlatformRebuild | null>(null);
  readonly open = computed(() => {
    const r = this.rebuild();
    return r && !r.completed ? r : null;
  });
  readonly stepLabel = computed(() => {
    const r = this.open();
    if (!r?.next) return '';
    return `Step ${r.next.number} of ${r.steps.length}`;
  });

  ngOnInit(): void {
    this.platform.rebuild().then(
      (r) => this.rebuild.set(r),
      () => this.rebuild.set(null),
    );
  }
}
