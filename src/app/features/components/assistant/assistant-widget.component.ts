import {
  Component,
  ElementRef,
  OnInit,
  afterNextRender,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { provideIcons } from '@ng-icons/core';
import { lucideBot, lucideChevronLeft, lucideX } from '@ng-icons/lucide';
import { AskFlui } from '../../service/ask-flui.service';
import { AssistantChatService } from '../../service/assistant.service';
import { InferenceSettingsService } from '../../service/inference-settings.service';
import { AssistantModelSelectionService } from '../../service/assistant-model-selection.service';
import { FlButton } from '../../../ui/primitives/button';
import { FlIcon } from '../../../ui/primitives/icon';
import { AssistantPanelHeader } from './assistant-panel-header';
import { AssistantThreadComponent } from './assistant-thread.component';

type SizeMode = 'compact' | 'medium' | 'full';

const SIZE_ORDER: Record<SizeMode, number> = { compact: 0, medium: 1, full: 2 };

@Component({
  selector: 'app-assistant-widget',
  imports: [FlButton, FlIcon, AssistantPanelHeader, AssistantThreadComponent],
  providers: [provideIcons({ lucideBot, lucideChevronLeft, lucideX })],
  host: { '(document:keydown.escape)': 'onEscape()' },
  styles: [
    `
      .panel-sm {
        width: 384px;
        max-width: calc(100vw - 48px);
        height: min(580px, calc(100vh - 100px));
      }
      .panel-lg {
        width: 680px;
        max-width: calc(100vw - 48px);
        height: min(85vh, 860px);
        min-width: min(360px, calc(100vw - 48px));
        min-height: 300px;
        resize: both;
      }
      .panel-full {
        width: 100%;
        height: 100%;
        max-width: 1024px;
        max-height: 88vh;
      }
    `,
  ],
  template: `
    <div [class]="containerClasses()" [class.pointer-events-none]="!expanded()">
      @if (isFull() && expanded()) {
        <div class="fl-backdrop absolute inset-0" (click)="setSize('medium')"></div>
      }

      @if (hasOpened()) {
        <section
          #panel
          class="fl-panel relative z-10 flex flex-col overflow-hidden"
          [class]="panelClasses()"
          [attr.inert]="expanded() ? null : ''"
          role="dialog"
          aria-label="Flui Assistant"
        >
          <app-assistant-panel-header
            [history]="showHistory()"
            [endpointLabel]="sel.endpointLabel()"
            [messageCount]="chatService.displayMessages().length"
            [conversationCount]="chatService.conversations().length"
            [canResize]="!isFull() && contentFloor() === 'compact'"
            [mediumActive]="effectiveSize() === 'medium'"
            [isFull]="isFull()"
            (back)="showHistory.set(false)"
            (clear)="chatService.clear()"
            (newConversation)="newConv()"
            (openHistory)="openHistory()"
            (toggleMedium)="toggleMedium()"
            (toggleFullscreen)="toggleFullscreen()"
            (closed)="close()"
            (navigated)="dismissForNav()"
          />

          <app-assistant-thread
            class="flex min-h-0 flex-1 flex-col"
            [full]="isFull()"
            [(history)]="showHistory"
            (navigated)="dismissForNav()"
          />
        </section>
      }

      @if (!isFull()) {
        @if (expanded()) {
          <button
            #closeBtn
            flButton="primary"
            [iconOnly]="true"
            type="button"
            class="pointer-events-auto"
            aria-label="Close Flui Assistant"
            (click)="toggle()"
          >
            <fl-icon name="lucideX" />
          </button>
        } @else {
          <button
            #openBtn
            type="button"
            (click)="toggle()"
            aria-label="Open Flui Assistant"
            class="group pointer-events-auto fixed right-0 top-1/2 z-50 flex -translate-y-1/2 items-center rounded-l-fl-lg border border-r-0 border-fl-border bg-fl-surface py-3 pl-1.5 pr-1 opacity-40 transition-all duration-300 hover:pl-2.5 hover:pr-1.5 hover:opacity-100"
          >
            <fl-icon
              name="lucideChevronLeft"
              class="text-fl-ink-muted transition-transform duration-300 group-hover:-translate-x-0.5"
            />
            <span
              class="inline-flex w-0 items-center overflow-hidden opacity-0 transition-all duration-300 group-hover:ml-1 group-hover:w-5 group-hover:opacity-100"
            >
              <fl-icon name="lucideBot" [size]="20" class="text-fl-accent" />
            </span>
          </button>
        }
      }
    </div>
  `,
})
export class AssistantWidgetComponent implements OnInit {
  protected readonly chatService = inject(AssistantChatService);
  protected readonly sel = inject(AssistantModelSelectionService);
  private readonly inferenceService = inject(InferenceSettingsService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly panel = viewChild<ElementRef<HTMLElement>>('panel');
  private readonly openBtn = viewChild<ElementRef<HTMLElement>>('openBtn');
  private readonly thread = viewChild(AssistantThreadComponent);
  private readonly closeBtn = viewChild<ElementRef<HTMLElement>>('closeBtn');

  readonly expanded = signal(false);
  private readonly ready = signal(false);
  protected readonly hasOpened = signal(false);
  protected readonly sizeMode = signal<SizeMode>('compact');
  protected readonly showHistory = signal(false);

  protected readonly contentFloor = computed<SizeMode>(() => {
    const hasPending = this.chatService.pendingActions().length > 0;
    const hasResults = this.chatService
      .displayMessages()
      .some((m) => m.steps?.some((s) => s.result != null));
    return hasPending || hasResults ? 'medium' : 'compact';
  });

  protected readonly effectiveSize = computed<SizeMode>(() => {
    const chosen = this.sizeMode();
    const floor = this.contentFloor();
    return SIZE_ORDER[chosen] >= SIZE_ORDER[floor] ? chosen : floor;
  });

  protected readonly isFull = computed(() => this.effectiveSize() === 'full');

  protected readonly containerClasses = computed(() =>
    this.isFull()
      ? 'fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6'
      : 'fixed bottom-6 right-6 z-50 flex flex-col items-end gap-3',
  );

  protected readonly panelClasses = computed(() => {
    const size = this.effectiveSize();
    const sizeClass = { compact: 'panel-sm', medium: 'panel-lg', full: 'panel-full' }[size];
    const origin = size === 'full' ? 'origin-center' : 'origin-bottom-right';
    const motion = this.ready() ? 'transition duration-300 ease-out' : '';
    const vis = this.expanded()
      ? 'scale-100 opacity-100 translate-y-0'
      : 'scale-95 opacity-0 translate-y-2 pointer-events-none';
    return `${sizeClass} ${origin} ${motion} ${vis}`;
  });

  constructor() {
    afterNextRender(() => this.ready.set(true));
    const { asked } = inject(AskFlui);
    let seen = asked();
    effect(() => {
      if (asked() === seen) return;
      seen = asked();
      this.showHistory.set(false);
      this.open();
    });
  }

  ngOnInit(): void {
    this.inferenceService.loadProviders();
    this.inferenceService.loadConnections();
    this.inferenceService.loadRecommendations();
  }

  toggle(): void {
    if (this.expanded()) this.expanded.set(false);
    else this.open();
  }

  private open(): void {
    this.expanded.set(true);
    this.hasOpened.set(true);
    setTimeout(() => this.thread()?.toEnd());
    setTimeout(() => this.focusPanel());
  }

  private focusPanel(): void {
    const panel = this.panel()?.nativeElement;
    const target =
      panel?.querySelector<HTMLElement>('textarea') ??
      this.closeBtn()?.nativeElement ??
      panel?.querySelector<HTMLElement>('button');
    target?.focus();
  }

  private focusOpener(): void {
    setTimeout(() => this.openBtn()?.nativeElement.focus());
  }

  protected setSize(mode: SizeMode): void {
    this.sizeMode.set(mode);
  }

  protected toggleMedium(): void {
    this.sizeMode.update((m) => (m === 'compact' ? 'medium' : 'compact'));
  }

  protected toggleFullscreen(): void {
    this.sizeMode.update((m) => (m === 'full' ? 'medium' : 'full'));
  }

  protected close(): void {
    this.expanded.set(false);
    if (this.sizeMode() === 'full') this.sizeMode.set('compact');
    this.focusOpener();
  }

  protected dismissForNav(): void {
    this.expanded.set(false);
    if (this.sizeMode() === 'full') this.sizeMode.set('compact');
  }

  protected onEscape(): void {
    if (this.isFull()) {
      this.sizeMode.set('medium');
      return;
    }
    if (!this.expanded()) return;
    if (!this.host.nativeElement.contains(document.activeElement)) return;
    this.close();
  }

  protected openHistory(): void {
    this.showHistory.set(true);
  }

  protected newConv(): void {
    this.chatService.newConversation();
    this.showHistory.set(false);
  }
}
