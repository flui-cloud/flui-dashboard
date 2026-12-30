import { Component, computed, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { WorkspaceDto } from '../../../core/api/model/workspaceDto';
import { FlButton } from '../../../ui/primitives/button';
import { FlIcon } from '../../../ui/primitives/icon';
import { formatRelativeTime } from '../../model/backup-activity';
import { isMoving, newsOf, stateOfWorkspace } from '../../model/workspaces.models';
import { WORKSPACE_ICONS } from './workspace-icons';

@Component({
  selector: 'app-workspace-card',
  imports: [RouterLink, FlButton, FlIcon],
  providers: [WORKSPACE_ICONS],
  host: { class: 'fl-card', '[class.fl-card--own]': 'own()', 'data-testid': 'workspace' },
  template: `
    <div class="fl-card__top">
      <span class="fl-disc fl-disc--{{ state().tone }}">
        <fl-icon
          [name]="state().icon"
          [size]="20"
          [class.is-turning]="state().tone === 'progress'"
        />
      </span>
      <span class="min-w-0 flex-1">
        @if (!own()) {
          <span class="fl-card__name">{{ workspace().name }}</span>
        }
        <span
          [class]="own() ? 'fl-card__name' : 'text-fl-caption text-fl-ink-muted'"
          data-testid="state"
          >{{ state().label }}</span
        >
      </span>
      <a
        flButton="ghost"
        [iconOnly]="true"
        [routerLink]="link()"
        [attr.aria-label]="to().label + ' ' + workspace().name"
        data-testid="more"
      >
        <fl-icon [name]="to().icon" [size]="20" />
      </a>
    </div>

    @if (news(); as said) {
      <span class="fl-can fl-can--warning self-start" data-testid="news"
        ><fl-icon name="lucideTriangleAlert" [size]="14" />{{ said }}</span
      >
    }
    @if (chips().length) {
      <div class="flex flex-wrap gap-2">
        @for (chip of chips(); track chip.text) {
          <span class="fl-can"><fl-icon [name]="chip.icon" [size]="14" />{{ chip.text }}</span>
        }
      </div>
    }

    @if (!workspace().blocked && workspace().status !== 'deleting') {
      <div class="fl-card__acts">
        @if (workspace().status === 'running') {
          <button
            flButton
            class="fl-btn--touch"
            type="button"
            [iconOnly]="true"
            [disabled]="busy()"
            [attr.aria-label]="'Turn off ' + workspace().name"
            title="Turn off"
            (click)="off.emit()"
            data-testid="off"
          >
            <fl-icon name="lucidePower" [size]="18" />
          </button>
        }
        <a
          flButton="primary"
          class="fl-btn--touch"
          [routerLink]="['/workspaces', workspace().id, 'terminal']"
          data-testid="open"
        >
          <fl-icon name="lucideSquareTerminal" />Open
        </a>
      </div>
    }
  `,
})
export class WorkspaceCardComponent {
  readonly workspace = input.required<WorkspaceDto>();
  readonly busy = input(false);
  /** On its own page the card leads to its settings instead of to itself. */
  readonly own = input(false);
  readonly off = output<void>();

  protected readonly state = computed(() => stateOfWorkspace(this.workspace()));
  protected readonly news = computed(() => newsOf(this.workspace()));
  protected readonly to = computed(() =>
    this.own()
      ? { icon: 'lucideSettings', label: 'Settings of' }
      : { icon: 'lucideChevronRight', label: 'More about' },
  );
  protected readonly link = computed(() => [
    '/workspaces',
    this.workspace().id,
    ...(this.own() ? ['settings'] : []),
  ]);
  protected readonly chips = computed(() => {
    const { running, offAt, nextOnAt, keepOn, projects } = this.workspace();
    const chips = running.map((text) => ({ icon: 'lucidePlay', text }));
    if (!isMoving(this.workspace())) {
      if (offAt) chips.push({ icon: 'lucideMoon', text: `Off ${formatRelativeTime(offAt)}` });
      if (nextOnAt) {
        chips.push({ icon: 'lucideCalendarClock', text: `On ${formatRelativeTime(nextOnAt)}` });
      }
      if (keepOn) chips.push({ icon: 'lucidePower', text: 'Stays on' });
    }
    return [...chips, ...projects.map(({ name }) => ({ icon: 'lucideFolder', text: name }))];
  });
}
