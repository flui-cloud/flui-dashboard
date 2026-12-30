import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ProjectsService as ProjectsApi } from '../../../core/api/api/projects.service';
import { StacksService as StacksApi } from '../../../core/api/api/stacks.service';
import { CreateStackDto } from '../../../core/api/model/createStackDto';
import { ImportStackDto } from '../../../core/api/model/importStackDto';
import { SetStackComponentsDto } from '../../../core/api/model/setStackComponentsDto';
import { StackDetailResponseDto } from '../../../core/api/model/stackDetailResponseDto';
import { StackImportResponseDto } from '../../../core/api/model/stackImportResponseDto';
import { StackInstanceDefaultsDto } from '../../../core/api/model/stackInstanceDefaultsDto';
import { StackManifestResponseDto } from '../../../core/api/model/stackManifestResponseDto';
import { StackResponseDto } from '../../../core/api/model/stackResponseDto';
import { StackSuggestionsResponseDto } from '../../../core/api/model/stackSuggestionsResponseDto';
import { ProjectsService } from '../../service/projects.service';
import { isGone } from './stack-errors';

export type StackDetail = StackDetailResponseDto;
export type InstanceDefaults = StackInstanceDefaultsDto;
export type StackSummary = StackResponseDto;
export type StackFile = StackManifestResponseDto;
export type StackImport = StackImportResponseDto;
export type StackImportRequest = ImportStackDto;

@Injectable({ providedIn: 'root' })
export class StacksService {
  private readonly api = inject(StacksApi);
  private readonly projectsApi = inject(ProjectsApi);
  private readonly projects = inject(ProjectsService);

  /** Reads a stack; an address can name a project it left or the caller no longer reaches, so the others are tried too. */
  async read(stackId: string, projectId: string | null): Promise<StackDetail> {
    let missing: unknown = null;
    const readIn = async (place: string): Promise<StackDetail | null> => {
      try {
        return await firstValueFrom(this.api.stacksControllerGet(place, stackId));
      } catch (error) {
        if (!isGone(error) && !isForbidden(error)) throw error;
        missing ??= error;
        return null;
      }
    };
    const named = projectId ? await readIn(projectId) : null;
    if (named) return named;
    for (const place of await this.projectIds()) {
      const found = place === projectId ? null : await readIn(place);
      if (found) return found;
    }
    throw missing ?? new HttpErrorResponse({ status: 404 });
  }

  async projectIds(): Promise<string[]> {
    const known = this.projects.projects();
    const all: { id: string }[] = known.length
      ? known
      : await firstValueFrom(this.projectsApi.projectsControllerList());
    return all.map((p) => p.id);
  }

  suggestions(projectId: string, applicationId: string): Promise<StackSuggestionsResponseDto> {
    return firstValueFrom(this.api.stacksControllerSuggestions(projectId, applicationId));
  }

  create(projectId: string, dto: CreateStackDto): Promise<StackDetail> {
    return firstValueFrom(this.api.stacksControllerCreate(projectId, dto));
  }

  rename(stack: StackDetail, name: string): Promise<StackDetail> {
    return firstValueFrom(this.api.stacksControllerUpdate(stack.projectId, stack.id, { name }));
  }

  /** Replaces all of them: what is left out is as Flui has it. */
  setInstanceDefaults(
    { projectId, id }: StackDetail,
    defaults: InstanceDefaults,
  ): Promise<StackDetail> {
    return firstValueFrom(this.api.stackInstanceDefaultsControllerSet(projectId, id, defaults));
  }

  setComponents(stack: StackDetail, dto: SetStackComponentsDto): Promise<StackDetail> {
    return firstValueFrom(this.api.stacksControllerSetComponents(stack.projectId, stack.id, dto));
  }

  /** `removeInstances`: the temporary instances somebody agreed to lose with the stack. */
  async dissolve(stack: StackDetail, removeInstances: string[] = []): Promise<void> {
    await firstValueFrom(
      this.api.stacksControllerDissolve(
        stack.projectId,
        stack.id,
        removeInstances.length ? { removeInstances } : undefined,
      ),
    );
  }

  export(stack: Pick<StackDetail, 'id' | 'projectId'>): Promise<StackFile> {
    return firstValueFrom(this.api.stacksControllerExport(stack.projectId, stack.id));
  }

  /** With `planOnly` it says what would happen and changes nothing; without it, it can take minutes. */
  import(projectId: string, request: StackImportRequest): Promise<StackImport> {
    return firstValueFrom(this.api.stacksControllerImport(projectId, request));
  }

  list(projectId: string): Promise<StackSummary[]> {
    return firstValueFrom(this.api.stacksControllerList(projectId));
  }

  /** Asks only whether this API knows stacks at all. */
  async ask(projectId: string): Promise<void> {
    await this.list(projectId);
  }
}

function isForbidden(error: unknown): boolean {
  return (error as { status?: unknown } | null)?.status === 403;
}
