import {
  Component,
  ElementRef,
  afterRenderEffect,
  computed,
  inject,
  viewChild,
} from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ToastService } from '../../../shared/services/toast.service';
import { FlAlert } from '../../../ui/patterns/alert';
import { FlPageHeader } from '../../../ui/patterns/page-header';
import { FlPanel } from '../../../ui/patterns/panel';
import { FlEmptyState, FlErrorState, FlLoadingState } from '../../../ui/patterns/states';
import { FlButton } from '../../../ui/primitives/button';
import { CopiedStackStore } from '../data/copied-stack.store';
import { needsAHand, removalText } from '../data/previews-view';
import { PreviewsDraftStore } from '../data/previews-draft.store';
import { StackAccess } from '../data/stack-access';
import { previewsLink, stackLink, stackQuery } from '../data/stack-links';
import { PreviewsForm } from '../ui/previews-form';
import { PreviewsPlanView } from '../ui/previews-plan';
import { PreviewsSaved } from '../ui/previews-saved';

@Component({
  selector: 'app-edit-previews-page',
  imports: [
    FlAlert,
    FlButton,
    FlEmptyState,
    FlErrorState,
    FlLoadingState,
    FlPageHeader,
    FlPanel,
    PreviewsForm,
    PreviewsPlanView,
    PreviewsSaved,
    RouterLink,
  ],
  providers: [CopiedStackStore, PreviewsDraftStore],
  template: `
    <div class="fl-page" #top>
      <fl-page-header title="Previews of pull requests" [breadcrumb]="breadcrumb()">
        @if (!store.plan() && !store.saved()) {
          <span headerMeta>A temporary copy of the stack for each pull request.</span>
        }
      </fl-page-header>

      @if (source.state() === 'loading' || (mayChange() && !store.read() && !store.error())) {
        <fl-panel><fl-loading-state [rows]="6" /></fl-panel>
      } @else if (source.state() === 'error' || (mayChange() && !store.read())) {
        <fl-panel>
          <fl-error-state
            title="Could not load the previews"
            [reason]="source.errorText() ?? store.error()"
            (retry)="load()"
          />
        </fl-panel>
      } @else if (source.state() === 'missing') {
        <fl-panel>
          <fl-empty-state
            title="Stack not found"
            body="It may have been dissolved, or you may not see it."
          >
            <a flButton routerLink="/apps/applications">Back to applications</a>
          </fl-empty-state>
        </fl-panel>
      } @else if (!mayChange()) {
        <fl-panel>
          <fl-empty-state
            title="You cannot change these previews"
            body="Ask someone who can change every application of this stack."
          >
            <a flButton [routerLink]="back()" [queryParams]="query()">Back to the previews</a>
          </fl-empty-state>
        </fl-panel>
      } @else if (store.masked()) {
        <fl-panel>
          <fl-empty-state
            title="Mask mode is on"
            body="Names are hidden, so nothing can be said about the repositories. Turn it off to go on."
          />
        </fl-panel>
      } @else if (store.saved(); as saved) {
        <app-previews-saved [saved]="saved" />
        <div class="flex justify-end">
          <a
            flButton="primary"
            [routerLink]="back()"
            [queryParams]="query()"
            data-testid="previews-done"
            >Go to the previews</a
          >
        </div>
      } @else {
        @if (store.plan()) {
          <app-previews-plan />
          @if (store.asksForAYes() && !store.plan()!.blocked.length) {
            <label class="fl-check items-start">
              <input
                type="checkbox"
                [checked]="store.agreed()"
                [disabled]="store.working()"
                (change)="store.agreed.set($any($event.target).checked)"
                data-testid="agree-previews"
              />
              <span>{{ yes() }}</span>
            </label>
          }
          @if (store.removesNow() && !store.plan()!.blocked.length) {
            <label class="fl-check items-start">
              <input
                type="checkbox"
                [checked]="store.agreedToLose()"
                [disabled]="store.working()"
                (change)="store.agreedToLose.set($any($event.target).checked)"
                data-testid="agree-to-lose"
              />
              <span>{{ yesToLose() }}</span>
            </label>
          }
        } @else {
          <app-previews-form />
        }
        @if (store.overtaken()) {
          <fl-alert
            tone="warning"
            title="Somebody changed these settings while this page was open"
            data-testid="previews-overtaken"
          >
            Nothing was saved. Load what is there now, then make your changes again.
            <button alertActions flButton size="sm" type="button" (click)="store.load()">
              Load the current settings
            </button>
          </fl-alert>
        }
        @if (store.error(); as message) {
          <fl-alert tone="error" title="It did not work" data-testid="previews-error">{{
            message
          }}</fl-alert>
        }
        <div class="flex flex-wrap items-center justify-end gap-3">
          @if (store.plan()) {
            <button
              flButton="ghost"
              type="button"
              [disabled]="store.working()"
              (click)="store.back()"
            >
              Back
            </button>
            <button
              [flButton]="store.removesNow() ? 'danger' : 'primary'"
              type="button"
              [disabled]="!store.maySave()"
              (click)="save()"
              data-testid="save-previews"
            >
              {{ store.working() ? 'Saving…' : 'Save' }}
            </button>
          } @else {
            <a flButton="ghost" [routerLink]="back()" [queryParams]="query()">Cancel</a>
            <button
              flButton="primary"
              type="button"
              [disabled]="!store.mayReview()"
              (click)="store.review()"
              data-testid="review-previews"
            >
              {{ store.working() ? 'Checking…' : 'Review' }}
            </button>
          }
        </div>
      }
    </div>
  `,
})
export class EditPreviewsPage {
  protected readonly source = inject(CopiedStackStore);
  protected readonly store = inject(PreviewsDraftStore);
  private readonly access = inject(StackAccess);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  protected readonly mayChange = computed(() => {
    const stack = this.source.stack();
    return !!stack && this.access.mayChange(stack);
  });
  protected readonly back = computed(() => previewsLink(this.source.stack()?.id ?? ''));
  protected readonly query = computed(() => stackQuery(this.source.stack()?.projectId));
  protected readonly breadcrumb = computed(() => {
    const stack = this.source.stack();
    return [
      { label: 'Applications', link: '/apps/applications' },
      ...(stack
        ? [{ label: stack.name, link: stackLink(stack.id).join('/'), query: this.query() }]
        : []),
      { label: 'Previews of pull requests' },
    ];
  });
  protected readonly yesToLose = computed(() => removalText(this.store.plan()!).yes);
  protected readonly yes = computed(() =>
    [
      this.store.touches() ? 'Change the repositories' : '',
      this.store.on() ? 'Let Flui do this in my name' : '',
    ]
      .filter(Boolean)
      .join('. '),
  );

  private readonly top = viewChild.required<ElementRef<HTMLElement>>('top');

  constructor() {
    void this.load();
    /** The plan and what is left to do replace a long form: they are read from their start. */
    afterRenderEffect(() => {
      if (this.store.plan() || this.store.saved()) {
        this.top().nativeElement.scrollIntoView({ block: 'start' });
      }
    });
  }

  protected async load(): Promise<void> {
    const { paramMap, queryParamMap } = this.route.snapshot;
    const stack = await this.source.open(paramMap.get('id') ?? '', queryParamMap.get('project'));
    if (stack && this.mayChange()) await this.store.open(stack);
  }

  protected async save(): Promise<void> {
    if (!(await this.store.save()) || needsAHand(this.store.saved()!)) return;
    this.toast.showSuccess('The previews are saved');
    await this.router.navigate(this.back(), { queryParams: this.query(), replaceUrl: true });
  }
}
