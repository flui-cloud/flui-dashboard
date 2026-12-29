import { Dialog, DialogRef } from '@angular/cdk/dialog';
import { createGlobalPositionStrategy } from '@angular/cdk/overlay';
import { Injector, TemplateRef, Type } from '@angular/core';
import { LayoutService } from '../../core/services/layout.service';
import { IntroSection } from './introduction.model';

export interface IntroPaneData {
  readonly section: IntroSection;
  readonly action: TemplateRef<unknown> | null;
  readonly whole: boolean;
}

type Open = (
  injector: Injector,
  section: IntroSection,
  action: TemplateRef<unknown> | null,
) => DialogRef<void>;

/** Fetches the pane, and gives back what opens it. */
export async function loadIntroduction(): Promise<Open> {
  const { IntroPane } = await import('./intro-pane');
  return (injector, section, action) => show(IntroPane, injector, section, action);
}

/** Beside the page on a computer, over the whole screen on a phone. */
function show(
  pane: Type<unknown>,
  injector: Injector,
  section: IntroSection,
  action: TemplateRef<unknown> | null,
): DialogRef<void> {
  const whole = injector.get(LayoutService).phone();
  const place = createGlobalPositionStrategy(injector);
  return injector.get(Dialog).open<void, IntroPaneData>(pane, {
    data: { section, action, whole },
    ariaLabelledBy: 'introduction-title',
    ariaModal: true,
    autoFocus: 'dialog',
    backdropClass: whole ? 'fl-backdrop' : 'cdk-overlay-transparent-backdrop',
    positionStrategy: whole
      ? place.top('0').left('0')
      : place.top('var(--fl-topbar-height)').right('0'),
    width: whole ? '100vw' : '420px',
    height: whole ? '100dvh' : 'calc(100dvh - var(--fl-topbar-height))',
    maxWidth: '100vw',
  });
}
