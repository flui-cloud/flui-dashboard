import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IntroHelp } from '../../features/introductions/intro-help';
import { IntroStage } from '../../features/introductions/intro-stage';
import { FlIcon } from '../../ui/primitives/icon';
import { appLink, warns } from '../model/condition';
import { NowStore } from '../model/now.store';
import { PhoneBar } from '../ui/bar';
import { PHONE_ICONS } from '../ui/icons';
import { PhoneWaiting } from '../ui/waiting';

const FIRST = ['down', 'slow', 'unwell', 'moving', 'well', 'stopped'];

@Component({
  selector: 'app-apps-screen',
  imports: [PhoneWaiting, NgTemplateOutlet, RouterLink, FlIcon, IntroHelp, IntroStage, PhoneBar],
  providers: [PHONE_ICONS],
  host: { class: 'fa-screen' },
  template: `
    <ng-template #first>
      <a class="fa-btn fa-btn--grow" routerLink="/apps/deploy/new" data-testid="deploy"
        ><fl-icon name="lucidePlus" [size]="20" />Deploy an app</a
      >
    </ng-template>
    <app-bar title="Apps" back="/monitor">
      @if (!nothingYet()) {
        <app-intro-help section="applications" [action]="first" />
      }
      <button
        type="button"
        class="fa-round"
        aria-label="Search apps"
        [attr.aria-expanded]="searching()"
        (click)="search()"
        data-testid="search"
      >
        <fl-icon [name]="searching() ? 'lucideX' : 'lucideSearch'" [size]="20" />
      </button>
    </app-bar>
    @if (searching()) {
      <div class="fa-composer">
        <input
          #field
          type="search"
          aria-label="Search apps"
          placeholder="Search"
          autofocus
          (input)="words.set(field.value)"
        />
      </div>
    }
    <div class="fa-body fa-body--list">
      @if (now.unread()) {
        <div class="fa-empty">
          <h2 class="fa-empty__title">Flui did not answer</h2>
          <button type="button" class="fa-btn" (click)="now.load()">Try again</button>
        </div>
      } @else if (!now.ready()) {
        <app-waiting [rows]="6" [tall]="true" />
      } @else if (shown().length) {
        <ul class="fa-list">
          @for (app of shown(); track app.id) {
            <li>
              <a
                class="fa-line fa-line--tall"
                [routerLink]="app.link"
                [attr.aria-label]="app.name + ', ' + app.word"
                data-testid="app"
              >
                <span class="fa-line__text">
                  <span class="fa-line__name fa-line__name--strong">{{ app.name }}</span>
                  @if (app.problem) {
                    <span class="fa-line__note" [class]="app.warns ? 'fa-warn' : 'fa-bad'">{{
                      app.word
                    }}</span>
                  } @else if (app.project) {
                    <span class="fa-line__note">{{ app.project }}</span>
                  }
                </span>
                @switch (app.condition) {
                  @case ('well') {
                    <fl-icon class="fa-good" name="lucideCheck" [size]="20" />
                  }
                  @case ('stopped') {
                    <span class="fa-line__value">{{ app.word }}</span>
                  }
                  @case ('moving') {
                    <fl-icon class="fa-turning" name="lucideLoaderCircle" [size]="20" />
                  }
                  @default {
                    @if (app.problem) {
                      <fl-icon
                        [class]="app.warns ? 'fa-warn' : 'fa-bad'"
                        name="lucideTriangleAlert"
                        [size]="20"
                      />
                    } @else {
                      <span
                        class="fa-line__value fa-line__value--strong"
                        [class]="app.warns ? 'fa-warn' : 'fa-bad'"
                        >{{ app.word }}</span
                      >
                    }
                  }
                }
              </a>
            </li>
          }
        </ul>
      } @else if (nothingYet()) {
        <app-intro-stage section="applications" [titled]="false" [action]="first" />
      } @else {
        <div class="fa-empty">
          <span class="fa-disc fa-disc--large fa-disc--soft"
            ><fl-icon name="lucideSearch" [size]="32"
          /></span>
          <h2 class="fa-empty__title">{{ noneTitle() }}</h2>
          @if (!words() && now.picked()) {
            <button
              type="button"
              class="fa-btn"
              (click)="now.project.set(null)"
              data-testid="every-project"
            >
              Show all projects
            </button>
          }
        </div>
      }
    </div>
    @if (now.ready() && !words() && !nothingYet()) {
      <div class="fa-foot"><ng-container [ngTemplateOutlet]="first" /></div>
    }
  `,
})
export class AppsScreen {
  protected readonly now = inject(NowStore);
  protected readonly searching = signal(false);
  protected readonly words = signal('');

  protected readonly shown = computed(() => {
    const words = this.words().trim().toLowerCase();
    const projects = new Map(this.now.projects().map((p) => [p.id, p.name]));
    return this.now
      .apps()
      .map((app) => ({
        ...app,
        link: appLink(app.id),
        project: app.projectId ? projects.get(app.projectId) : undefined,
        warns: warns(app),
      }))
      .filter((a) => !words || `${a.name} ${a.project ?? ''}`.toLowerCase().includes(words))
      .sort(
        (a, b) =>
          FIRST.indexOf(a.condition) - FIRST.indexOf(b.condition) || a.name.localeCompare(b.name),
      );
  });

  protected readonly nothingYet = computed(() => !this.words() && this.now.nothingYet());
  protected readonly noneTitle = computed(() => {
    if (this.words()) return 'Nothing found';
    const project = this.now.picked();
    return project ? `No apps in ${project.name}` : 'No apps you can see';
  });

  constructor() {
    this.now.follow();
  }

  protected search(): void {
    this.searching.update((on) => !on);
    this.words.set('');
  }
}
