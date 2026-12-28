import { DIALOG_DATA, Dialog, DialogRef } from '@angular/cdk/dialog';
import { Component, Injectable, computed, inject, resource, signal } from '@angular/core';
import { ToastService } from '../../../shared/services/toast.service';
import { ConfirmService } from '../../../ui/overlays/confirm';
import { FlDialog } from '../../../ui/overlays/dialog-frame';
import { FlAlert } from '../../../ui/patterns/alert';
import { FlLoadingState } from '../../../ui/patterns/states';
import { FlButton } from '../../../ui/primitives/button';
import { Project } from '../../model/project.model';
import { ProjectsService } from '../../service/projects.service';
import {
  InstanceLimits,
  LimitKey,
  LimitTexts,
  OF_A_PROJECT,
  OPEN_ADDRESSES,
  OPEN_ONES_STAY,
  WHAT_OPEN_MEANS,
  knownTo,
  limitProblem,
  limitsErrorText,
  onThoseThere,
  projectLimitsFrom,
  textsOf,
  withoutEffect,
} from '../data/instance-limits';
import { InstanceLimitsService } from '../data/instance-limits.service';
import { LimitFields } from './limit-fields';

/** One project can only have less than the installation: what is left empty follows it. */
@Component({
  selector: 'app-project-limits-dialog',
  imports: [FlAlert, FlButton, FlDialog, FlLoadingState, LimitFields],
  template: `
    <fl-dialog [title]="'Temporary instances in ' + project.name" [wide]="true">
      @if (installation.isLoading()) {
        <fl-loading-state [rows]="4" />
      } @else {
        <p>Lower limits for this project. An empty one follows the installation. {{ there() }}</p>
        <app-limit-fields
          title="Limits"
          [fields]="fields()"
          [texts]="texts()"
          [ranges]="ranges()"
          [placeholders]="placeholders()"
          [hints]="hints()"
          [mayBeEmpty]="true"
          [narrow]="true"
          [disabled]="saving()"
          (typed)="write($event.key, $event.text)"
        />
        <label class="fl-check">
          <input
            type="checkbox"
            [checked]="heldByAll() || diskMustHold()"
            [disabled]="saving() || heldByAll()"
            (change)="diskMustHold.set($any($event.target).checked)"
          />
          Only on clusters that can stop volumes at this size
        </label>
        @if (knowsOpen()) {
          <label class="fl-check">
            <input
              type="checkbox"
              [checked]="opensForAll() ? openAddresses() : onForNothing"
              [disabled]="saving() || !opensForAll()"
              (change)="openAddresses.set($any($event.target).checked)"
              data-testid="open-addresses"
            />
            {{ openLabel }}
          </label>
          @if (!opensForAll()) {
            <p class="text-fl-body-sm text-fl-ink-muted">
              {{
                onForNothing
                  ? 'On here with no effect: it is off for the whole installation.'
                  : 'Off for the whole installation.'
              }}
            </p>
          } @else if (!openAddresses()) {
            <p class="text-fl-body-sm text-fl-ink-muted">{{ openOnesStay }}</p>
          } @else if (!known()) {
            <p class="text-fl-body-sm text-fl-ink-muted">Only if this installation allows it.</p>
          }
        }
        @if (problem(); as message) {
          <fl-alert tone="error" title="Not saved">{{ message }}</fl-alert>
        }
      }
      <ng-container dialogFooter>
        <button flButton="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button
          flButton="primary"
          type="button"
          [disabled]="!ready()"
          (click)="save()"
          data-testid="save-project-limits"
        >
          {{ saving() ? 'Saving…' : 'Save' }}
        </button>
      </ng-container>
    </fl-dialog>
  `,
})
export class ProjectLimitsDialog {
  protected readonly project = inject<Project>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<void>>(DialogRef);
  private readonly limits = inject(InstanceLimitsService);
  private readonly projects = inject(ProjectsService);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmService);

  protected readonly texts = signal<LimitTexts>(textsOf(this.project.instanceLimits ?? {}));
  protected readonly diskMustHold = signal(this.project.instanceLimits?.diskMustHold === true);
  /** A project can only turn it off: on is following the installation. */
  private readonly wasOpen = this.project.instanceLimits?.openAddresses !== false;
  protected readonly openAddresses = signal(this.wasOpen);
  /** Set before the installation turned it off for all. */
  protected readonly onForNothing = this.project.instanceLimits?.openAddresses === true;
  protected readonly openLabel = OPEN_ADDRESSES;
  protected readonly openOnesStay = OPEN_ONES_STAY;
  protected readonly saving = signal(false);
  protected readonly problem = signal<string | null>(null);

  /** Only an administrator reads these. Without them the API still refuses what is too high. */
  protected readonly installation = resource({
    loader: () => this.limits.read().catch(() => null),
  });
  protected readonly known = computed(() =>
    this.installation.hasValue() ? this.installation.value() : null,
  );
  protected readonly fields = computed(() => {
    const known = this.known();
    return known ? knownTo(OF_A_PROJECT, known) : OF_A_PROJECT;
  });
  protected readonly there = computed(() => onThoseThere(this.fields()));
  protected readonly heldByAll = computed(() => this.known()?.diskMustHold === true);
  /** An installation that says nothing of it is older, unless its limits are not for this person to read. */
  protected readonly knowsOpen = computed(
    () => !this.known() || this.known()!.openAddresses !== undefined,
  );
  protected readonly opensForAll = computed(() => this.known()?.openAddresses !== false);
  protected readonly placeholders = computed(() => {
    const known = this.known();
    return known ? textsOf(known) : {};
  });
  protected readonly ranges = computed(() => {
    const known = this.known();
    if (!known) return null;
    const own: Partial<InstanceLimits> = this.project.instanceLimits ?? {};
    return Object.fromEntries(
      this.fields().map(({ key }) => {
        const { min, max } = known.ranges[key];
        const most = known[key] ?? max;
        /** One it had before the installation lowered its own is still taken. */
        return [key, { min, max: Math.max(most, own[key] ?? most) }];
      }),
    ) as Record<LimitKey, { min: number; max: number }>;
  });
  protected readonly hints = computed(() => {
    const known = this.known();
    return known ? withoutEffect(this.fields(), this.texts(), known) : {};
  });
  protected readonly ready = computed(
    () =>
      !this.saving() &&
      !this.installation.isLoading() &&
      this.fields().every(
        (f) => !limitProblem(this.texts()[f.key], f, this.ranges()?.[f.key] ?? null, true),
      ),
  );

  protected write(key: LimitKey, text: string): void {
    this.texts.update((all) => ({ ...all, [key]: text }));
    this.problem.set(null);
  }

  private opens(): boolean {
    return !this.wasOpen && this.openAddresses() && this.opensForAll();
  }

  private mayOpen(): Promise<boolean> {
    return this.confirm.confirm({
      title: 'Allow instances anybody can open?',
      body: this.known()
        ? WHAT_OPEN_MEANS
        : `${WHAT_OPEN_MEANS} Only if this installation allows it.`,
      confirmLabel: 'Allow them',
    });
  }

  protected async save(): Promise<void> {
    if (!this.ready() || (this.opens() && !(await this.mayOpen()))) return;
    this.saving.set(true);
    this.problem.set(null);
    try {
      await this.projects.limitInstances(
        this.project.id,
        projectLimitsFrom(this.texts(), {
          diskMustHold: this.diskMustHold(),
          openAddresses: this.openAddresses(),
        }),
      );
      this.toast.showSuccess('Limits saved');
      this.ref.close();
    } catch (error) {
      this.problem.set(limitsErrorText(error));
    } finally {
      this.saving.set(false);
    }
  }
}

@Injectable({ providedIn: 'root' })
export class ProjectLimitsDialogs {
  private readonly dialog = inject(Dialog);

  open(project: Project): void {
    this.dialog.open<void, Project>(ProjectLimitsDialog, {
      data: project,
      backdropClass: 'fl-backdrop',
      ariaModal: true,
      autoFocus: 'dialog',
    });
  }
}
