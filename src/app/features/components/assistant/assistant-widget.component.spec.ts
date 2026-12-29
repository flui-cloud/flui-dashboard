import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AskFlui } from '../../service/ask-flui.service';
import { AssistantModelSelectionService } from '../../service/assistant-model-selection.service';
import { AssistantChatService } from '../../service/assistant.service';
import { InferenceSettingsService } from '../../service/inference-settings.service';
import { AssistantWidgetComponent } from './assistant-widget.component';

describe('the assistant beside the page', () => {
  it('opens when a question is asked elsewhere, and stays open for the next one', () => {
    const asked = signal(3);
    const nothing = () => undefined;
    TestBed.configureTestingModule({
      providers: [
        { provide: AskFlui, useValue: { asked } },
        { provide: AssistantChatService, useValue: {} },
        { provide: AssistantModelSelectionService, useValue: {} },
        {
          provide: InferenceSettingsService,
          useValue: {
            loadProviders: nothing,
            loadConnections: nothing,
            loadRecommendations: nothing,
          },
        },
      ],
    }).overrideComponent(AssistantWidgetComponent, { set: { template: '', imports: [] } });
    const { componentInstance: widget } = TestBed.createComponent(AssistantWidgetComponent);
    TestBed.tick();
    expect(widget.expanded()).toBeFalse();
    asked.set(4);
    TestBed.tick();
    expect(widget.expanded()).toBeTrue();
    asked.set(5);
    TestBed.tick();
    expect(widget.expanded()).toBeTrue();
    widget.toggle();
    expect(widget.expanded()).toBeFalse();
  });
});
