import { Component, computed, inject, input, resource } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FlStatus } from '../../../ui/primitives/status';
import { FlTag } from '../../../ui/primitives/tag';
import { CopiesService } from '../data/copies.service';
import { goesAt, goesSooner, isWanted, moment, stateNamed, timeLeft } from '../data/instance-view';
import { realDataMark } from '../data/real-data';
import { instanceLink, stackQuery } from '../data/stack-links';

/** Says next to the name of an application that it goes away by itself, and when. */
@Component({
  selector: 'app-temporary-tag',
  imports: [FlStatus, FlTag, RouterLink],
  template: `
    <fl-tag>Temporary</fl-tag>
    @if (mark(); as real) {
      <fl-status [tone]="real.tone" [label]="real.label" />
    }
    @if (end(); as text) {
      <a
        class="fl-link text-fl-body-sm"
        [routerLink]="link(instanceId())"
        [queryParams]="query(projectId())"
        [title]="text.on"
        >{{ text.left }}</a
      >
    }
  `,
  host: { class: 'inline-flex flex-wrap items-center gap-2' },
})
export class TemporaryTag {
  private readonly copies = inject(CopiesService);
  readonly instanceId = input.required<string>();
  readonly projectId = input.required<string>();

  private readonly instance = resource({
    params: () => ({ id: this.instanceId(), projectId: this.projectId() }),
    loader: ({ params }) => this.copies.instance(params),
  });
  protected readonly mark = computed(() =>
    this.instance.hasValue() ? realDataMark(this.instance.value()) : null,
  );
  protected readonly end = computed(() => {
    if (!this.instance.hasValue()) return null;
    const instance = this.instance.value();
    const { state } = instance;
    const goes = goesAt(instance);
    const why = goesSooner(instance) ? 'Its pull request is closed. ' : '';
    return isWanted(state)
      ? {
          left: `${state === 'asleep' ? 'Asleep, goes' : 'Goes'} away ${timeLeft(goes)}`,
          on: `${why}${moment(goes)}`,
        }
      : { left: stateNamed(state).label, on: '' };
  });
  protected readonly link = instanceLink;
  protected readonly query = stackQuery;
}
