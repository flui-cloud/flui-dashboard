import { Component, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FlAlert } from '../../../ui/patterns/alert';

/** Asks before something that keeps its data on one server runs beside Flui itself. */
@Component({
  selector: 'app-deploy-control-server',
  imports: [RouterLink, FlAlert],
  template: `
    <fl-alert tone="warning" title="This cluster has only the server that runs Flui">
      {{ what() }} To go on, use that server or
      <a class="fl-link" [routerLink]="['/cluster', clusterId(), 'nodes']"
        >add a server to the cluster</a
      >.
      <label alertActions class="fl-check">
        <input
          type="checkbox"
          [checked]="allowed()"
          (change)="allowedChange.emit($any($event.target).checked)"
        />
        Run on the server that runs Flui
      </label>
    </fl-alert>
  `,
})
export class DeployControlServer {
  /** One sentence on what needs a server for its data. */
  readonly what = input.required<string>();
  readonly clusterId = input.required<string>();
  readonly allowed = input(false);
  readonly allowedChange = output<boolean>();
}
