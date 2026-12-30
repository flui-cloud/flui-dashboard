import { Injectable, inject } from '@angular/core';
import { ToastService } from '../../../shared/services/toast.service';
import { ConfirmService } from '../../../ui/overlays/confirm';
import { Project } from '../../model/project.model';
import { ProjectsService } from '../../service/projects.service';
import { HeldInstancesConfirm } from '../../stacks/ui/held-instances-dialog';

/** Asks before a project goes, and again about the temporary instances that would go with it. */
@Injectable({ providedIn: 'root' })
export class ProjectDeletion {
  private readonly projects = inject(ProjectsService);
  private readonly confirm = inject(ConfirmService);
  private readonly heldInstances = inject(HeldInstancesConfirm);
  private readonly toast = inject(ToastService);

  /** True once the project is gone. */
  async ask(project: Project): Promise<boolean> {
    const agreed = await this.confirm.confirm({
      title: `Delete ${project.name}`,
      body: 'The project has no workloads and is removed. This cannot be undone.',
      confirmLabel: 'Delete project',
      destructive: true,
    });
    if (!agreed) return false;
    let answer = await this.projects.remove(project.id);
    while (answer.held.length) {
      const { held } = answer;
      const agreedToo = await this.heldInstances.ask({
        name: project.name,
        held,
        confirmLabel: 'Remove and delete project',
      });
      if (!agreedToo) return false;
      answer = await this.projects.remove(
        project.id,
        held.map((instance) => instance.id),
      );
    }
    if (answer.leaving) {
      this.toast.showInfo({
        title: `${project.name} is not deleted yet`,
        message: 'Its temporary instances are being removed. Delete it again once they are gone.',
      });
    }
    return answer.deleted;
  }
}
