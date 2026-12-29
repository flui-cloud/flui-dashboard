import { Injectable, computed, inject, signal } from '@angular/core';
import { AssistantModelSelectionService } from './assistant-model-selection.service';
import { AssistantChatService } from './assistant.service';
import { InferenceSettingsService } from './inference-settings.service';

/** A question asked from outside the chat, by somebody touching a button. */
@Injectable({ providedIn: 'root' })
export class ChatStarter {
  private readonly chat = inject(AssistantChatService);
  private readonly models = inject(AssistantModelSelectionService);
  private readonly inference = inject(InferenceSettingsService);
  private looking = false;

  private readonly looked = signal(false);
  private readonly tried = signal(false);

  /** Whether there is a model is known only once it was read. */
  readonly known = this.looked.asReadonly();
  readonly ready = computed(
    () =>
      this.inference.configuredProviders().length > 0 || this.inference.connections().length > 0,
  );

  /** Asked once already, and no model is known. */
  readonly unable = computed(() => this.tried() && !this.ready());

  /** One answer at a time: a question asked meanwhile would be lost. */
  readonly busy = computed(() => this.chat.sending());

  constructor() {
    void this.look();
  }

  async look(): Promise<void> {
    if (this.looking || this.looked()) return;
    this.looking = true;
    this.inference.loadRecommendations();
    const answers = await Promise.all([
      this.inference.loadProviders(),
      this.inference.loadConnections(),
    ]);
    this.looking = false;
    this.tried.set(true);
    this.looked.set(answers.every(Boolean));
  }

  /** False when another answer is still being written: nothing was asked. */
  start(question: string): boolean {
    if (this.chat.sending()) return false;
    if (this.chat.displayMessages().length) this.chat.newConversation();
    this.chat.send(question, this.models.selectedOpts() ?? undefined);
    return true;
  }
}
