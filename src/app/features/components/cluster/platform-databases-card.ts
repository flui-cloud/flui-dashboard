import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { Observable, firstValueFrom } from 'rxjs';
import { MaskModeService } from '../../../core/services/mask-mode.service';
import { ConfirmService } from '../../../ui/overlays/confirm';
import { FlAlert } from '../../../ui/patterns/alert';
import { FlPanel } from '../../../ui/patterns/panel';
import { FlButton } from '../../../ui/primitives/button';
import { FlStatus, StatusTone } from '../../../ui/primitives/status';
import {
  PlatformDatabasesService,
  PlatformDatabasesView,
} from '../../service/platform-databases.service';

const LOOK_EVERY_MS = 3_000;
const LIMIT_MS = 30 * 60_000;

/** Where the databases Flui itself runs on are, and the way off the shared volume. */
@Component({
  selector: 'app-platform-databases-card',
  imports: [DatePipe, FlAlert, FlButton, FlPanel, FlStatus],
  host: { class: 'block' },
  template: `
    @if (view(); as v) {
      <fl-panel title="Flui's databases" data-testid="platform-databases-card">
        <div panelActions class="fl-row">
          <fl-status [tone]="state().tone" [label]="state().label" />
          @if (v.place === 'shared') {
            <button
              flButton
              size="sm"
              type="button"
              data-testid="platform-databases-move"
              [disabled]="!v.canMove || moving() || masked()"
              (click)="move(v)"
            >
              Move to the server
            </button>
          }
        </div>
        <div class="flex flex-col gap-3">
          @if (moving()) {
            <p class="m-0 text-sm" aria-live="polite" data-testid="platform-databases-moving">
              Flui is off for a minute or two while its databases move. This page comes back by
              itself.
            </p>
          } @else {
            <p class="m-0 text-sm text-fl-ink-muted">
              @switch (v.place) {
                @case ('server') {
                  What Flui itself knows is on the disk of its server.
                }
                @case ('shared') {
                  What Flui itself knows is on the shared volume, reached over the network. The disk
                  of the server is faster.
                }
                @default {
                  {{ v.says }}
                }
              }
              @if (v.lastBackupAt) {
                Last backed up on {{ v.lastBackupAt | date: 'medium' }}.
              }
            </p>
            @if (v.whyNot && v.move?.state !== 'stuck') {
              <p class="m-0 text-sm">{{ v.whyNot }}</p>
            }
            @if (problem(); as said) {
              <fl-alert tone="error" title="It did not go through">{{ said }}</fl-alert>
            }
            @if (!v.lastBackupAt && v.place !== 'unknown') {
              <fl-alert tone="warning" title="Flui has no backup of its own">
                If its server is lost, what Flui knows is lost with it. Set one up in Backups.
              </fl-alert>
            }
            @if (v.earlierCopies) {
              <div class="fl-row">
                <span class="text-sm text-fl-ink-muted"
                  >The files from before the move are still on the shared volume.</span
                >
                <button
                  flButton="ghost"
                  size="sm"
                  type="button"
                  data-testid="platform-databases-drop"
                  [disabled]="busy() || masked()"
                  (click)="drop()"
                >
                  Delete them
                </button>
              </div>
            }
          }
        </div>
      </fl-panel>
    }
  `,
})
export class PlatformDatabasesCard {
  private readonly databases = inject(PlatformDatabasesService);
  private readonly confirm = inject(ConfirmService);
  protected readonly masked = inject(MaskModeService).enabled;

  protected readonly view = signal<PlatformDatabasesView | null>(null);
  protected readonly busy = signal(false);
  /** When the move this page follows started, by the clock of the server. */
  private readonly following = signal<string | null>(null);
  private readonly failed = signal<string | null>(null);
  protected readonly moving = computed(() => this.following() !== null);
  private timer: ReturnType<typeof setTimeout> | undefined;
  private until = 0;

  protected readonly state = computed<{ tone: StatusTone; label: string }>(() => {
    if (this.moving()) return { tone: 'progress', label: 'Moving' };
    const place = this.view()?.place;
    if (place === 'server') return { tone: 'success', label: 'On the server' };
    return place === 'shared'
      ? { tone: 'warning', label: 'On the shared volume' }
      : { tone: 'neutral', label: 'Not known' };
  });

  protected readonly problem = computed(() => {
    const move = this.view()?.move;
    const ended = move && ['refused', 'back', 'stuck'].includes(move.state) ? move.says : null;
    return this.failed() ?? (this.view()?.place === 'server' ? null : ended);
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.timer));
    void this.load();
  }

  protected async move(view: PlatformDatabasesView): Promise<void> {
    const agreed = await this.confirm.confirm({
      title: "Move Flui's databases to the server",
      body:
        'Flui is off for a minute or two. Your applications keep running.\n\nThe data is copied and compared first. If anything goes wrong, everything goes back by itself.' +
        (view.lastBackupAt ? '' : '\n\nFlui has no backup of its own yet.'),
      confirmLabel: 'Move them',
    });
    if (agreed) await this.change(this.databases.move());
  }

  protected async drop(): Promise<void> {
    const agreed = await this.confirm.confirm({
      title: 'Delete the files from before the move',
      body: 'They are as old as the move and Flui does not use them. They cannot be brought back.',
      confirmLabel: 'Delete them',
      destructive: true,
    });
    if (agreed) await this.change(this.databases.dropEarlierCopies());
  }

  private async change(asked: Observable<PlatformDatabasesView>): Promise<void> {
    this.busy.set(true);
    this.failed.set(null);
    try {
      this.show(await firstValueFrom(asked));
    } catch (error) {
      this.failed.set(
        (error as HttpErrorResponse).error?.message ?? 'Flui could not do it. Try again.',
      );
    } finally {
      this.busy.set(false);
    }
  }

  private async load(): Promise<void> {
    try {
      this.show(await firstValueFrom(this.databases.get()));
    } catch {
      if (this.moving()) this.lookAgain();
    }
  }

  private show(view: PlatformDatabasesView): void {
    this.view.set(view);
    const going = view.move?.state === 'checking' || view.move?.state === 'moving';
    if (!going || (!this.moving() && !view.whyNot)) {
      this.following.set(null);
      return;
    }
    if (!this.moving()) this.until = Date.now() + LIMIT_MS;
    this.following.set(view.move?.startedAt ?? '');
    this.lookAgain();
  }

  private lookAgain(): void {
    clearTimeout(this.timer);
    if (Date.now() > this.until) {
      this.following.set(null);
      this.failed.set('Flui has not said how the move went. Look at its server.');
      return;
    }
    this.timer = setTimeout(() => void this.load(), LOOK_EVERY_MS);
  }
}
