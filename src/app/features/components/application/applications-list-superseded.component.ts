import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApplicationsService } from '../../../core/api/api/applications.service';
import { KnownBuildDto } from '../../../core/api/model/knownBuildDto';
import { SupersededBuildDto } from '../../../core/api/model/supersededBuildDto';
import { withoutDigest } from '../../model/image-ref';
import { FlAlert } from '../../../ui/patterns/alert';

const SHOWN = 3;

const commitOf = (build: KnownBuildDto): string =>
  build.commitSha?.slice(0, 7) ?? withoutDigest(build.imageRef).split(':').at(-1) ?? build.imageRef;

function lineOf(app: SupersededBuildDto): string {
  const running = app.running ? commitOf(app.running) : 'a build that is not on record';
  const line = `runs ${running}, the newest of ${app.branch} is ${commitOf(app.newest)}.`;
  if (!app.lastRelease?.rollback) return line;
  return `${line} ${app.lastRelease.by ?? 'Somebody'} took it back to an earlier version.`;
}

/** Applications that follow their branch and yet run an older build. Absent when there is none. */
@Component({
  selector: 'app-applications-list-superseded',
  imports: [FlAlert, RouterLink],
  host: { class: 'empty:hidden' },
  template: `
    @if (all().length) {
      <fl-alert [title]="title()">
        <ul class="flex flex-col gap-0.5">
          @for (app of shown(); track app.id) {
            <li>
              <a class="fl-link" [routerLink]="['/apps/applications', app.id, 'releases']">{{
                app.name
              }}</a>
              {{ app.line }}
            </li>
          }
          @if (all().length > shown().length) {
            <li>and {{ all().length - shown().length }} more</li>
          }
        </ul>
      </fl-alert>
    }
  `,
})
export class ApplicationsListSupersededComponent {
  private readonly api = inject(ApplicationsService);

  protected readonly all = signal<SupersededBuildDto[]>([]);
  protected readonly shown = computed(() =>
    this.all()
      .slice(0, SHOWN)
      .map((app) => ({ id: app.applicationId, name: app.name, line: lineOf(app) })),
  );
  protected readonly title = computed(() => {
    const count = this.all().length;
    return count === 1
      ? '1 application runs an older build'
      : `${count} applications run an older build`;
  });

  constructor() {
    void this.refresh();
  }

  /** An API that does not know this address answers with an error, and nothing is shown. */
  async refresh(): Promise<void> {
    const answer = await firstValueFrom(this.api.supersededBuildsControllerList()).catch(() => []);
    this.all.set(Array.isArray(answer) ? answer : []);
  }
}
