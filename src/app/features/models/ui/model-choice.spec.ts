import { TestBed } from '@angular/core/testing';
import { choicesOf } from '../data/model-view';
import { mistral } from '../testing/models-fixture';
import { ModelChoice } from './model-choice';

describe('choosing among many models', () => {
  const many = choicesOf([
    { ...mistral, models: Array.from({ length: 30 }, (_, i) => `mistral/model-${i}`) },
  ]);
  const open = (chosen: string[]) => {
    const fixture = TestBed.createComponent(ModelChoice);
    fixture.componentRef.setInput('choices', many);
    fixture.componentRef.setInput('chosen', chosen);
    fixture.detectChanges();
    const names = () =>
      [...fixture.nativeElement.querySelectorAll('.fl-radiocard__title')].map(
        (e: HTMLElement) => e.textContent,
      );
    return { fixture, names };
  };

  it('keeps a chosen one in view, where it stays once it is taken out', () => {
    const { names, fixture } = open(['mistral/model-29']);
    expect(names().length).toBe(9);
    expect(names()[8]).toBe('model-29');
    fixture.componentRef.setInput('chosen', ['mistral/model-2']);
    fixture.detectChanges();
    expect(names().slice(0, 3)).toEqual(['model-0', 'model-1', 'model-2']);
    expect(names()[8]).toBe('model-29');
  });

  it('moves the focus to the first of the ones it shows more', async () => {
    const { fixture } = open([]);
    document.body.append(fixture.nativeElement);
    [...fixture.nativeElement.querySelectorAll('button')]
      .find((b: HTMLElement) => b.textContent?.includes('Show 22 more'))
      .click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(document.activeElement?.closest('label')?.textContent).toContain('model-8');
    fixture.nativeElement.remove();
  });

  it('finds one by its name', () => {
    const { names, fixture } = open([]);
    const search = fixture.nativeElement.querySelector('[data-testid=search-models]');
    search.value = 'MODEL-17';
    search.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(names()).toEqual(['model-17']);
  });
});
