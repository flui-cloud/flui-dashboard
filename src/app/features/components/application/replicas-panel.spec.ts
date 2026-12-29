import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AppRuntimeResponseDto } from '../../../core/api/model/appRuntimeResponseDto';
import { ReplicasPanel } from './replicas-panel';

const build = (over: Partial<AppRuntimeResponseDto> = {}, startRefused: string | null = null) => {
  TestBed.configureTestingModule({
    imports: [ReplicasPanel],
    providers: [provideRouter([])],
  });
  const fixture = TestBed.createComponent(ReplicasPanel);
  fixture.componentRef.setInput('runtime', {
    replicas: { desired: 3, ready: 3, available: 3 },
    ...over,
  });
  if (startRefused) fixture.componentRef.setInput('startRefused', startRefused);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  return {
    fixture,
    el,
    edit: Array.from(el.querySelectorAll('button')).find((b) => b.textContent?.includes('Edit')),
    why: el.querySelector('[data-testid="replicas-refusal"]')?.textContent?.trim(),
  };
};

describe('ReplicasPanel', () => {
  it('lets a fixed number be changed', () => {
    const { edit, why } = build();
    expect(edit).toBeTruthy();
    expect(why).toBeUndefined();
  });

  it('offers no fixed number while autoscaling chooses it, and says why', () => {
    const { edit, why } = build({ fixedCountRefusal: 'Autoscaling sets how many copies run.' });
    expect(edit).toBeUndefined();
    expect(why).toBe('Autoscaling sets how many copies run.');
  });

  describe('of a database that may be without its data', () => {
    const WHY = 'It may be without its data.';
    const at = (desired: number) => ({ replicas: { desired, ready: desired, available: desired } });

    it('does not start it, and says why', () => {
      const { edit, why } = build(at(0), WHY);
      expect(edit).toBeUndefined();
      expect(why).toBe(WHY);
    });

    it('still lets it be stopped, and then not started again', () => {
      const { edit, why, fixture, el } = build(at(1), WHY);
      const applied = jasmine.createSpy('applied');
      fixture.componentInstance.applied.subscribe(applied);
      expect(why).toBeUndefined();
      edit!.click();
      fixture.detectChanges();
      el.querySelector<HTMLButtonElement>('[aria-label="One replica less"]')!.click();
      fixture.detectChanges();
      Array.from(el.querySelectorAll('button'))
        .find((b) => b.textContent?.trim() === 'Apply')!
        .click();
      fixture.detectChanges();
      expect(applied).toHaveBeenCalledOnceWith(0);
      expect(el.querySelector('[data-testid="replicas-refusal"]')?.textContent?.trim()).toBe(WHY);
    });

    it('starts any other one', () => {
      expect(build(at(0)).edit).toBeTruthy();
    });
  });
});
