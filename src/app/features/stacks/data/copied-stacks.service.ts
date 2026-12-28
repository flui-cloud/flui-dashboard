import { Injectable, inject } from '@angular/core';
import { Mark, markOf } from './real-data';
import { StacksService } from './stacks.service';

/** Which saved stacks were made with data of another. The list of applications does not say it. */
@Injectable({ providedIn: 'root' })
export class CopiedStacks {
  private readonly stacks = inject(StacksService);

  /** By stack. A project that does not answer marks nothing. */
  async marksIn(projectIds: readonly string[]): Promise<ReadonlyMap<string, Mark>> {
    const found = await Promise.all(projectIds.map((id) => this.stacks.list(id).catch(() => [])));
    return new Map(
      found
        .flat()
        .flatMap(({ id, copiedData }) => (copiedData ? [[id, markOf(copiedData)] as const] : [])),
    );
  }
}
