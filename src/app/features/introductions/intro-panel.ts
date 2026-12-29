import { Component, computed, input } from '@angular/core';
import { FlIcon } from '../../ui/primitives/icon';
import { INTRO_ICONS } from './intro-icons';
import { IntroPanel } from './introduction.model';

@Component({
  selector: 'app-intro-panel',
  imports: [FlIcon],
  providers: [INTRO_ICONS],
  host: { class: 'in-panel', '[class.in-panel--paper]': 'panel().paper' },
  template: `
    @let p = panel();
    @if (p.label) {
      <span class="in-panel__label">{{ p.label }}</span>
    }
    @switch (p.kind) {
      @case ('sizes') {
        <div class="in-sizes">
          @for (size of p.sizes; track size.name) {
            <span
              ><b>{{ size.name }}</b
              >{{ size.memory }}<br />{{ size.cpu }}
              @if ($index === p.picked) {
                <i class="in-picked"></i>
              }
            </span>
          }
        </div>
      }
      @case ('talk') {
        <div class="in-line">
          <fl-icon name="lucideBot" [size]="18" /><b>{{ p.who }}</b>
        </div>
        <div class="in-said">
          <span>{{ p.said }}</span>
        </div>
        <div class="in-card">
          <b>{{ p.question }}</b>
          <p class="in-panel__note fl-mono">{{ p.code }}</p>
          <div class="in-answer in-answer--slow">
            <span class="in-answer__ask">
              <span class="in-press">Allow</span><span class="in-key">Deny</span>
            </span>
            <span class="in-answer__got"
              ><fl-icon name="lucideCircleCheck" [size]="16" />{{ p.answered }}</span
            >
          </div>
        </div>
      }
      @case ('news') {
        <div class="in-line in-line--top">
          <fl-icon class="in-accent" name="lucideInbox" [size]="20" />
          <span
            ><b>{{ p.title }}</b
            ><br /><span class="in-panel__note">{{ p.note }}</span></span
          >
        </div>
      }
      @case ('scope') {
        <div class="in-checks">
          @for (name of p.names; track name.name) {
            <span class="in-check">
              <span class="in-check__box">
                @if (name.on) {
                  <span [style.animation-delay.s]="0.7 + 0.6 * $index"
                    ><fl-icon name="lucideCheck" [size]="13"
                  /></span>
                }
              </span>
              {{ name.name }}
            </span>
          }
        </div>
        <span class="in-panel__label">{{ p.then }}</span>
        <div class="in-chips">
          @for (chip of p.chips; track chip.text) {
            <span><fl-icon [name]="chip.icon" [size]="14" />{{ chip.text }}</span>
          }
        </div>
      }
      @case ('progress') {
        <div class="in-progress">
          @for (item of p.items; track item.text) {
            <span [style.animation-delay.s]="0.5 + 0.8 * $index">
              <fl-icon [class]="'in-' + item.tone" [name]="item.icon" [size]="16" />
              <span [class.in-strong]="item.look === 'strong'">{{ item.text }}</span>
            </span>
          }
        </div>
      }
      @case ('decision') {
        <b class="in-panel__title">{{ p.title }}</b>
        <p class="in-panel__note">{{ p.note }}</p>
        <div class="in-answer">
          <span class="in-answer__ask">
            @for (button of p.buttons; track button) {
              <span [class]="$first ? 'in-press' : 'in-key'">{{ button }}</span>
            }
          </span>
          <span class="in-answer__got"
            ><fl-icon name="lucideCircleCheck" [size]="16" />{{ p.result }}</span
          >
        </div>
      }
      @case ('levels') {
        <div class="in-levels">
          @for (row of p.rows; track row.name) {
            <span>
              {{ row.name }}
              <span class="in-levels__set">
                @for (level of p.levels.slice(0, row.of); track level) {
                  <span [class.is-set]="$index === row.at">{{ level }}</span>
                }
              </span>
            </span>
          }
        </div>
      }
      @case ('options') {
        <div class="in-options" [class.in-options--three]="p.options.length === 3">
          @for (option of p.options; track option.text) {
            <span>
              @if (option.icon) {
                <fl-icon [name]="option.icon" [size]="16" />
              }
              {{ option.text }}
              @if ($index === p.picked) {
                <i class="in-picked"></i>
              }
            </span>
          }
        </div>
        @if (p.after; as after) {
          <div class="in-row in-row--after">
            <fl-icon class="in-quiet" [name]="after.icon" [size]="16" />
            <span class="in-row__text">{{ after.text }}</span>
          </div>
        }
      }
      @case ('rows') {
        @for (row of p.rows; track row.text) {
          <div class="in-row" [style.animation-delay.s]="0.7 * $index">
            <fl-icon [class]="'in-' + (row.tone ?? 'quiet')" [name]="row.icon" [size]="16" />
            <span
              class="in-row__text"
              [class.in-strong]="row.look === 'strong'"
              [class.in-accent]="row.look === 'link'"
              [class.in-code]="row.look === 'code'"
              >{{ row.text }}</span
            >
            @if (row.note) {
              <span [class]="row.noteTone === 'good' ? 'in-good in-strong' : 'in-quiet'">{{
                row.note
              }}</span>
            }
            @if (row.button) {
              <span class="in-key in-key--small">{{ row.button }}</span>
            }
          </div>
        }
      }
      @case ('swap') {
        <div class="in-swap">
          <b>{{ p.heads[0] }}</b><b>{{ p.heads[1] }}</b>
          @for (pair of pairs(); track pair.from) {
            <span>{{ pair.from }}</span><span>{{ pair.to }}</span>
          }
        </div>
      }
    }
  `,
})
export class IntroPanelView {
  readonly panel = input.required<IntroPanel>();
  readonly wide = input(false);
  protected readonly pairs = computed(() => {
    const panel = this.panel();
    if (panel.kind !== 'swap') return [];
    return panel.pairs.filter((p) => this.wide() || !p.wideOnly);
  });
}
