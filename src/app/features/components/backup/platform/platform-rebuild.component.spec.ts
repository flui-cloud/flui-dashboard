import { TestBed } from '@angular/core/testing';
import { PlatformRebuildComponent } from './platform-rebuild.component';
import { PlatformBackupService } from '../../../service/platform-backup.service';

const steps = [
  'find',
  'open',
  'create',
  'apply',
  'login',
  'zones',
  'plan',
  'rebuild',
  'verify',
  'close',
].map((id, i) => ({
  id,
  number: i + 1,
  title: `Step ${id}`,
  who: id === 'login' ? 'you' : 'flui',
  irreversible: false,
  done: i < 4,
}));

describe('PlatformRebuildComponent', () => {
  async function mount(rebuild: () => Promise<unknown>): Promise<HTMLElement> {
    await TestBed.configureTestingModule({
      imports: [PlatformRebuildComponent],
      providers: [{ provide: PlatformBackupService, useValue: { rebuild } }],
    }).compileComponents();
    const fixture = TestBed.createComponent(PlatformRebuildComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  const view = (extra: Record<string, unknown> = {}) => ({
    operationId: 'op-1',
    rebuildId: 'rb-1',
    lostClusterId: 'lost-id',
    newClusterId: 'new-id',
    takenAt: '2026-12-21T08:00:00Z',
    completed: false,
    startedAt: '2026-12-21T09:00:00Z',
    completedAt: null,
    steps,
    next: { ...steps[4] },
    error: null,
    ...extra,
  });

  it('says which step the rebuild is at and who takes the next one', async () => {
    const el = await mount(() => Promise.resolve(view()));
    expect(el.querySelector('[data-testid="platform-rebuild-step"]')?.textContent).toContain(
      'Step 5 of 10',
    );
    expect(el.querySelector('[data-testid="platform-rebuild-next"]')?.textContent).toContain(
      'Step login',
    );
    expect(el.querySelector('[data-testid="platform-rebuild-next"]')?.textContent).toContain('you');
    expect(el.textContent).toContain('lost-id');
  });

  it('shows the last error', async () => {
    const el = await mount(() =>
      Promise.resolve(view({ error: { step: 'login', message: 'browser closed', at: 't' } })),
    );
    expect(el.querySelector('[data-testid="platform-rebuild-error"]')?.textContent).toContain(
      'browser closed',
    );
  });

  it('shows nothing once the rebuild is complete, when there is none, or when the installation does not answer', async () => {
    expect(
      (await mount(() => Promise.resolve(view({ completed: true })))).textContent?.trim(),
    ).toBe('');
    TestBed.resetTestingModule();
    expect((await mount(() => Promise.resolve(null))).textContent?.trim()).toBe('');
    TestBed.resetTestingModule();
    expect((await mount(() => Promise.reject(new Error('403')))).textContent?.trim()).toBe('');
  });
});
