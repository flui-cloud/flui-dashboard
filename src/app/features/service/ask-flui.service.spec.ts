import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { LayoutService } from '../../core/services/layout.service';
import { AskFlui } from './ask-flui.service';
import { ChatStarter } from './chat-starter';

describe('a question asked from a page', () => {
  const phone = signal(false);
  const start = jasmine.createSpy('start');
  const router = { navigateByUrl: jasmine.createSpy('navigateByUrl') };
  let flui: AskFlui;

  beforeEach(() => {
    start.calls.reset();
    start.and.returnValue(true);
    router.navigateByUrl.calls.reset();
    TestBed.configureTestingModule({
      providers: [
        {
          provide: ChatStarter,
          useValue: { start, ready: signal(true), unable: signal(false), busy: signal(false) },
        },
        { provide: LayoutService, useValue: { phone } },
        { provide: Router, useValue: router },
      ],
    });
    flui = TestBed.inject(AskFlui);
  });

  it('opens the assistant beside the page on a computer', () => {
    phone.set(false);
    flui.ask('What is a cluster?');
    expect(start).toHaveBeenCalledOnceWith('What is a cluster?');
    expect(flui.asked()).toBe(1);
    expect(router.navigateByUrl).not.toHaveBeenCalled();
  });

  it('goes to the chat on a phone', () => {
    phone.set(true);
    flui.ask('What is a cluster?');
    expect(router.navigateByUrl).toHaveBeenCalledOnceWith('/assistant');
  });

  it('opens nothing when the question was not taken', () => {
    start.and.returnValue(false);
    flui.ask('What is a cluster?');
    expect(flui.asked()).toBe(0);
  });
});
