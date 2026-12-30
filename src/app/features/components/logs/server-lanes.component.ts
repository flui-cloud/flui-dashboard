import { Component, input } from '@angular/core';
import { Lane } from '../../service/server-measures';

@Component({
  selector: 'app-server-lanes',
  host: { class: 'fl-lanes' },
  template: `
    @for (lane of lanes(); track lane.id) {
      <div class="fl-lane" [class.is-high]="lane.note" data-testid="lane">
        <span
          ><b>{{ lane.label }}</b
          ><span>{{ lane.now }}%{{ lane.note ? ', ' + lane.note : '' }}</span></span
        >
        <svg
          viewBox="0 0 600 40"
          preserveAspectRatio="none"
          role="img"
          [attr.aria-label]="lane.label + ', now ' + lane.now + '%'"
        >
          <polygon [attr.points]="lane.area" />
          <polyline [attr.points]="lane.line" vector-effect="non-scaling-stroke" />
        </svg>
      </div>
    }
  `,
})
export class ServerLanesComponent {
  readonly lanes = input.required<readonly Lane[]>();
}
