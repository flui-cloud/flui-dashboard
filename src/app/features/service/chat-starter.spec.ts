import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AssistantModelSelectionService } from './assistant-model-selection.service';
import { AssistantChatService } from './assistant.service';
import { InferenceSettingsService } from './inference-settings.service';
import { ChatStarter } from './chat-starter';

describe('a question asked by a button', () => {
  const sending = signal(false);
  const inference = {
    configuredProviders: signal([]),
    connections: signal([]),
    loadProviders: jasmine.createSpy('providers'),
    loadConnections: jasmine.createSpy('connections'),
    loadRecommendations: () => undefined,
  };
  const chat = {
    sending,
    displayMessages: signal([]),
    newConversation: () => undefined,
    send: jasmine.createSpy('send'),
  };
  const build = () => {
    TestBed.configureTestingModule({
      providers: [
        { provide: InferenceSettingsService, useValue: inference },
        { provide: AssistantChatService, useValue: chat },
        { provide: AssistantModelSelectionService, useValue: { selectedOpts: () => null } },
      ],
    });
    return TestBed.inject(ChatStarter);
  };
  const settle = () => new Promise((resolve) => setTimeout(resolve));

  beforeEach(() => {
    sending.set(false);
    chat.send.calls.reset();
    inference.loadConnections.and.resolveTo(true);
  });

  it('does not say there is no model when it could not look, and looks again', async () => {
    inference.loadProviders.and.resolveTo(false);
    const starter = build();
    expect(starter.unable()).toBeFalse();
    await settle();
    expect(starter.known()).toBeFalse();
    expect(starter.unable()).toBeTrue();
    inference.loadProviders.and.resolveTo(true);
    await starter.look();
    expect(starter.known()).toBeTrue();
  });

  it('says when it asked nothing, because another answer is being written', () => {
    inference.loadProviders.and.resolveTo(true);
    const starter = build();
    sending.set(true);
    expect(starter.start('How is shop doing?')).toBeFalse();
    expect(chat.send).not.toHaveBeenCalled();
    sending.set(false);
    expect(starter.start('How is shop doing?')).toBeTrue();
    expect(chat.send).toHaveBeenCalledTimes(1);
  });
});
