import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AppRuntimeResponseDto } from '../../../core/api/model/appRuntimeResponseDto';
import { ReplicasPanel } from './replicas-panel';

const build = (over: Partial<AppRuntimeResponseDto> = {}) => {
  TestBed.configureTestingModule({
    imports: [ReplicasPanel],
    providers: [provideRouter([])],
  });
  const fixture = TestBed.createComponent(ReplicasPanel);
  fixture.componentRef.setInput('runtime', {
    replicas: { desired: 3, ready: 3, available: 3 },
    ...over,
  });
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  return {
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
});
