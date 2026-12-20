import { TestBed } from '@angular/core/testing';
import { PlatformReadinessComponent } from './platform-readiness.component';
import { PlatformBackupService } from '../../../service/platform-backup.service';

describe('PlatformReadinessComponent', () => {
  async function mount(readiness: () => Promise<unknown>): Promise<HTMLElement> {
    await TestBed.configureTestingModule({
      imports: [PlatformReadinessComponent],
      providers: [{ provide: PlatformBackupService, useValue: { readiness } }],
    }).compileComponents();
    const fixture = TestBed.createComponent(PlatformReadinessComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('lists every condition, with the fix under the ones that fail', async () => {
    const el = await mount(() =>
      Promise.resolve({
        ready: false,
        checkedAt: '2026-12-20T10:00:00Z',
        conditions: [
          { id: 'policy', ok: true, says: 'The platform backup is on' },
          {
            id: 'fresh-backup',
            ok: false,
            says: 'No platform backup has succeeded yet',
            fix: 'flui backup job run --policy p1',
          },
        ],
      }),
    );
    expect(el.querySelector('[data-testid="readiness-policy"]')?.textContent).toContain(
      'The platform backup is on',
    );
    const stale = el.querySelector('[data-testid="readiness-fresh-backup"]');
    expect(stale?.textContent).toContain('flui backup job run --policy p1');
    expect(el.querySelector('[data-testid="readiness-policy"] code')).toBeNull();
    expect(el.textContent).toContain('Not yet');
  });

  it('shows nothing when the installation does not answer', async () => {
    const el = await mount(() => Promise.reject(new Error('403')));
    expect(el.textContent?.trim()).toBe('');
  });
});
