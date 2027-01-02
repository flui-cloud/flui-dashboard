import { Component, ElementRef, effect, inject, output, viewChild } from '@angular/core';
import { DeployControlServer } from '../../components/application/deploy-control-server';
import { FlAlert } from '../../../ui/patterns/alert';
import { FlDetails } from '../../../ui/patterns/details';
import { FlField } from '../../../ui/patterns/field';
import { FlButton } from '../../../ui/primitives/button';
import { AppModelsStore } from '../data/app-models.store';
import { fullName } from '../data/model-view';
import { ModelChoice } from './model-choice';

@Component({
  selector: 'app-models-form',
  imports: [DeployControlServer, FlAlert, FlButton, FlDetails, FlField, ModelChoice],
  host: { class: 'flex flex-col gap-5' },
  template: `
    <app-model-choice
      [choices]="store.choices()"
      [chosen]="store.chosen()"
      [disabled]="store.busy()"
      (pick)="store.pick($event)"
    />

    @if (store.leaves(); as title) {
      <fl-alert [title]="title" data-testid="leaves">
        Words and documents go there as they are.
      </fl-alert>
    }

    @if (store.chosen().length > 1) {
      <fl-field label="It asks first" for="first-model" hint="The one the application is told">
        <span class="fl-select-wrap max-w-md">
          <select
            id="first-model"
            class="fl-select"
            [disabled]="store.busy()"
            (change)="store.askFirst($any($event.target).value)"
          >
            @for (model of store.chosen(); track model; let first = $first) {
              <option [value]="model" [selected]="first">{{ nameOf(model) }}</option>
            }
          </select>
        </span>
      </fl-field>
    }

    <div class="grid gap-4 sm:grid-cols-2">
      <fl-field
        label="Tokens a month"
        for="tokens"
        [error]="store.tokensLimit() === undefined ? 'A whole number, from 1,000.' : null"
      >
        <div class="fl-input fl-input--lg">
          <input
            id="tokens"
            #tokens
            inputmode="numeric"
            autocomplete="off"
            placeholder="No limit"
            [value]="store.tokens()"
            [disabled]="store.busy()"
            (input)="store.tokens.set(tokens.value)"
          />
        </div>
      </fl-field>
      <fl-field
        label="Requests a minute"
        for="requests"
        [error]="store.requestsLimit() === undefined ? 'A whole number, from 1.' : null"
      >
        <div class="fl-input fl-input--lg">
          <input
            id="requests"
            #requests
            inputmode="numeric"
            autocomplete="off"
            placeholder="No limit"
            [value]="store.requests()"
            [disabled]="store.busy()"
            (input)="store.requests.set(requests.value)"
          />
        </div>
      </fl-field>
    </div>

    @if (!store.access()?.setIn) {
      <fl-details label="Other names for its variables">
        <div class="grid gap-3 pt-2 sm:grid-cols-3">
          @for (name of variables; track name.of) {
            <fl-field [label]="name.label" [for]="'name-' + name.of">
              <div class="fl-input fl-input--lg">
                <input
                  #field
                  class="fl-mono"
                  [id]="'name-' + name.of"
                  autocomplete="off"
                  spellcheck="false"
                  placeholder="As usual"
                  [value]="store.names()[name.of]"
                  [disabled]="store.busy()"
                  (input)="rename(name.of, field.value)"
                />
              </div>
            </fl-field>
          }
        </div>
      </fl-details>
    }

    @if (store.needsControlServer()) {
      <app-deploy-control-server
        #ask
        what="What reaches the models keeps its data on one server."
        [clusterId]="store.app()!.clusterId"
        [allowed]="store.onControlServer()"
        (allowedChange)="store.onControlServer.set($event)"
      />
    }
    @if (store.refused(); as message) {
      <fl-alert tone="error" title="Not saved" data-testid="refused">{{ message }}</fl-alert>
    }

    <div class="flex flex-wrap items-center justify-end gap-3">
      @if (store.access()) {
        <button
          flButton="ghost"
          type="button"
          [disabled]="store.busy()"
          (click)="takeAway.emit()"
          data-testid="take-away"
        >
          Take them all away
        </button>
      }
      <button
        flButton="primary"
        type="button"
        [disabled]="!store.maySave()"
        (click)="save.emit()"
        data-testid="save-models"
      >
        @if (store.busy()) {
          Saving…
        } @else if (!store.chosen().length) {
          Choose a model
        } @else {
          {{ store.restarts() ? 'Save and restart' : 'Save' }}
        }
      </button>
    </div>
  `,
})
export class AppModelsForm {
  protected readonly store = inject(AppModelsStore);
  readonly save = output<void>();
  readonly takeAway = output<void>();
  /** It is asked at the end of a form that is often longer than the page. */
  private readonly ask = viewChild('ask', { read: ElementRef });

  constructor() {
    effect(() => this.ask()?.nativeElement.scrollIntoView({ block: 'center' }));
  }

  protected readonly variables = [
    { of: 'address', label: 'Address' },
    { of: 'key', label: 'Key' },
    { of: 'model', label: 'Model' },
  ] as const;

  protected nameOf(model: string): string {
    return fullName(model, this.store.sources());
  }

  protected rename(of: 'address' | 'key' | 'model', name: string): void {
    this.store.names.update((names) => ({ ...names, [of]: name }));
  }
}
