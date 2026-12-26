import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { SandboxService } from '../../../core/services/sandbox.service';
import { NotInTrialComponent } from './not-in-trial.component';

describe('NotInTrialComponent', () => {
  const build = (visitor: boolean): HTMLElement => {
    TestBed.configureTestingModule({
      imports: [NotInTrialComponent],
      providers: [
        provideRouter([]),
        {
          provide: SandboxService,
          useValue: {
            visitor: () => visitor,
            areaName: () => 'Firewall rules',
            whyFor: () => 'Firewall rules protect the whole installation.',
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(NotInTrialComponent);
    fixture.componentRef.setInput('area', 'firewall');
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };

  it('names the section, says why, and offers Flui of your own and your space', () => {
    const el = build(false);
    expect(el.textContent).toContain('Firewall rules: not available in the free trial');
    expect(el.textContent).toContain('Firewall rules protect the whole installation.');
    expect(
      el.querySelector('[data-testid="not-in-trial-install"]')?.getAttribute('href'),
    ).toContain('flui.cloud');
    expect(el.querySelector('[data-testid="not-in-trial-space"]')?.getAttribute('href')).toBe(
      '/space',
    );
  });

  it('tells a visitor it is not in the demo, and points to no space', () => {
    const el = build(true);
    expect(el.textContent).toContain('Firewall rules: not part of this demo');
    expect(el.querySelector('[data-testid="not-in-trial-space"]')).toBeNull();
  });
});
