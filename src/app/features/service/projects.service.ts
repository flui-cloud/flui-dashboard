import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { AppConfigService } from '../../core/services/app-config.service';
import { NotificationService } from '../../core/services/notification.service';
import { Project } from '../model/project.model';
import { AppAttributes } from '../model/iam.model';
import { HeldInstance, heldBy } from '../stacks/data/held-instances';
import { ProjectLimits } from '../stacks/data/instance-limits';

/** What became of a request to delete a project. A refusal is told where it happens. */
export interface ProjectRemoval {
  readonly deleted: boolean;
  /** Its temporary instances are going: the project can go once they are gone. */
  readonly leaving: boolean;
  /** Temporary instances somebody has to agree to lose first. */
  readonly held: readonly HeldInstance[];
}

const NOT_REMOVED: ProjectRemoval = { deleted: false, leaving: false, held: [] };

@Injectable({ providedIn: 'root' })
export class ProjectsService {
  private readonly http = inject(HttpClient);
  private readonly appConfig = inject(AppConfigService);
  private readonly notify = inject(NotificationService);

  private base(path = ''): string {
    return `${this.appConfig.apiBaseUrl}/api/v1/projects${path}`;
  }

  private readonly _projects = signal<Project[]>([]);
  readonly projects = this._projects.asReadonly();

  private readonly _residents = signal<ReadonlyMap<string, number> | null>(null);
  readonly residents = this._residents.asReadonly();

  loadProjects(): void {
    this.http.get<Project[]>(this.base()).subscribe({
      next: (p) => this._projects.set(p),
      error: () => this._projects.set([]),
    });
  }

  loadResidents(): void {
    this.http.get<AppAttributes[]>(`${this.appConfig.apiBaseUrl}/api/v1/iam/resources`).subscribe({
      next: (apps) => this._residents.set(residentsByProject(apps)),
      error: () => this._residents.set(null),
    });
  }

  create(
    input: { name: string; description?: string; color?: string },
    onCreated?: (project: Project) => void,
  ): void {
    this.http.post<Project>(this.base(), input).subscribe({
      next: (p) => {
        this._projects.update((list) => [...list, p].sort((a, b) => a.name.localeCompare(b.name)));
        onCreated?.(p);
      },
      error: (e) => this.fail('create project', e),
    });
  }

  update(
    id: string,
    input: { name?: string; description?: string | null; color?: string | null },
    onSettled?: () => void,
  ): void {
    this.http.patch<Project>(this.base(`/${id}`), input).subscribe({
      next: (p) => {
        this._projects.update((list) =>
          list.map((it) => (it.id === id ? p : it)).sort((a, b) => a.name.localeCompare(b.name)),
        );
        onSettled?.();
      },
      error: (e) => {
        this.fail('update project', e);
        onSettled?.();
      },
    });
  }

  /** Throws what the API answered, for the dialog to show. */
  async limitInstances(id: string, instanceLimits: ProjectLimits | null): Promise<void> {
    const saved = await firstValueFrom(
      this.http.patch<Project>(this.base(`/${id}`), { instanceLimits }),
    );
    this._projects.update((list) => list.map((p) => (p.id === id ? saved : p)));
  }

  /** `removeInstances`: the temporary instances somebody agreed to lose with the project. */
  async remove(id: string, removeInstances: string[] = []): Promise<ProjectRemoval> {
    const body = removeInstances.length ? { removeInstances } : undefined;
    try {
      const answer = await firstValueFrom(
        this.http.delete<{ deleted: boolean } | null>(this.base(`/${id}`), { body }),
      );
      if (answer?.deleted === false) return { ...NOT_REMOVED, leaving: true };
      this._projects.update((list) => list.filter((p) => p.id !== id));
      return { ...NOT_REMOVED, deleted: true };
    } catch (e) {
      const held = heldBy(e);
      if (held.length) return { ...NOT_REMOVED, held };
      if (holdsApplications(e)) {
        this.notify.add({
          title: "Couldn't delete project",
          body: 'The project still holds applications, platform ones included.',
          type: 'error',
          source: 'manual',
        });
        this.loadResidents();
      } else {
        this.fail('delete project', e);
      }
      return NOT_REMOVED;
    }
  }

  private fail(action: string, err: unknown): void {
    const e = err as { error?: { message?: string }; message?: string };
    this.notify.add({
      title: `Couldn't ${action}`,
      body: e?.error?.message ?? e?.message,
      type: 'error',
      source: 'manual',
    });
  }
}

/** The platform ones only: an application of a temporary instance does not keep a project from being deleted. */
function residentsByProject(apps: readonly AppAttributes[]): ReadonlyMap<string, number> {
  const counts = new Map<string, number>();
  for (const { project, type } of apps) {
    if (project && type === 'system') counts.set(project, (counts.get(project) ?? 0) + 1);
  }
  return counts;
}

function holdsApplications(err: unknown): boolean {
  const e = err as { status?: number; error?: { code?: string; instances?: unknown } } | null;
  return e?.status === 409 && e.error?.code === 'PROJECT_NOT_EMPTY' && !e.error.instances;
}
