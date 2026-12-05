import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { SandboxService } from '../../../core/services/sandbox.service';
import { NotInTrialComponent } from './not-in-trial.component';

describe('NotInTrialComponent', () => {
  it('names the section, says why, and offers Flui of your own and your space', () => {
    TestBed.configureTestingModule({
      imports: [NotInTrialComponent],
      providers: [
        provideRouter([]),
        {
          provide: SandboxService,
          useValue: {
            areaName: () => 'Firewall rules',
            whyFor: () => 'Firewall rules protect the whole installation.',
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(NotInTrialComponent);
    fixture.componentRef.setInput('area', 'firewall');
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Firewall rules: not available in the free trial');
    expect(el.textContent).toContain('Firewall rules protect the whole installation.');
    expect(
      el.querySelector('[data-testid="not-in-trial-install"]')?.getAttribute('href'),
    ).toContain('flui.cloud');
    expect(el.querySelector('[data-testid="not-in-trial-space"]')?.getAttribute('href')).toBe(
      '/space',
    );
  });
});
