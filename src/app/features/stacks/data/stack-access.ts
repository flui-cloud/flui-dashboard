import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { PermissionService } from '../../../core/services/permission.service';
import { SandboxService } from '../../../core/services/sandbox.service';
import { accessOf } from '../../model/app-access';
import { ApplicationService } from '../../service/application.service';
import { ProjectsService } from '../../service/projects.service';
import { isWithoutStacks } from './stack-errors';
import { StackDetail, StacksService } from './stacks.service';

/** Whether this installation has stacks and whether the caller may change them. The API decides again on every write. */
@Injectable({ providedIn: 'root' })
export class StackAccess {
  private readonly permissions = inject(PermissionService);
  private readonly sandbox = inject(SandboxService);
  private readonly projects = inject(ProjectsService);
  private readonly apps = inject(ApplicationService);
  private readonly stacks = inject(StacksService);

  private readonly answered = signal(false);
  private asked = false;

  readonly mayWrite = computed(
    () => !this.sandbox.inSandbox() && this.permissions.can('app:write'),
  );
  /** Offered only once the API has answered about stacks: an older one has no such address. */
  readonly mayCreate = computed(() => this.mayWrite() && this.answered());
  /** An import also creates the applications. */
  readonly mayImport = computed(() => this.mayWrite() && this.permissions.can('app:create'));

  /** A copy creates applications of its own: temporary ones in an instance, permanent ones in a clone. */
  readonly mayCopy = computed(
    () => !this.sandbox.inSandbox() && this.permissions.can('app:create'),
  );

  constructor() {
    effect(() => {
      const project = this.projects.projects()[0];
      if (!project || !this.mayWrite() || this.asked) return;
      this.asked = true;
      untracked(() => void this.ask(project.id));
    });
  }

  mayChange(stack: StackDetail): boolean {
    if (!this.mayWrite() || !stack.saved || stack.partial || stack.cloning) return false;
    const members = new Set(stack.components.flatMap((c) => c.applications.map((a) => a.id)));
    return !this.apps
      .applications()
      .some((app) => members.has(app.id) && accessOf(app)?.readOnly === true);
  }

  /** One that is only partly visible, or still being made, cannot be copied. */
  mayCopyThis(stack: StackDetail): boolean {
    return this.mayCopy() && stack.saved && !stack.partial && !stack.cloning;
  }

  private async ask(projectId: string): Promise<void> {
    try {
      await this.stacks.ask(projectId);
      this.answered.set(true);
    } catch (error) {
      const status = error instanceof HttpErrorResponse ? error.status : 0;
      if (status === 403 || (status === 404 && !isWithoutStacks(error))) this.answered.set(true);
    }
  }
}
