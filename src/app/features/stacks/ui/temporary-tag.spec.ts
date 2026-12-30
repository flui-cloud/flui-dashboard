import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { CopiesService } from '../data/copies.service';
import { answered, testInstance } from '../testing/copy-fixture';
import { TemporaryTag } from './temporary-tag';

describe('the mark of a temporary application', () => {
  async function shown(instance: () => Promise<unknown>): Promise<string> {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: CopiesService, useValue: { instance } }],
    });
    const fixture = TestBed.createComponent(TemporaryTag);
    fixture.componentRef.setInput('instanceId', 'i1');
    fixture.componentRef.setInput('projectId', 'p1');
    fixture.detectChanges();
    await answered(fixture);
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }

  it('says when it goes away', async () => {
    expect(await shown(async () => testInstance())).toContain('Goes away in 2 days');
  });

  it('says the earlier end of one whose pull request is closed, and its own with an older API', async () => {
    const goesAwayAt = new Date(Date.now() + 5.5 * 3_600_000).toISOString();
    expect(await shown(async () => testInstance({ goesAwayAt }))).toContain('Goes away in 5 hours');
    TestBed.resetTestingModule();
    const older = testInstance({ goesAwayAt: undefined });
    expect(await shown(async () => older)).toContain('Goes away in 2 days');
  });

  it('is there even when the end cannot be read', async () => {
    expect(await shown(() => Promise.reject(new Error('down')))).toContain('Temporary');
  });

  it('says that it is being removed only while it is', async () => {
    for (const [state, label] of [
      ['removing', 'Being removed'],
      ['removal_blocked', 'Removal blocked'],
      ['abandoned', 'Removal given up'],
      ['removed', 'Removed'],
    ] as const) {
      TestBed.resetTestingModule();
      expect(await shown(async () => testInstance({ state }))).toContain(label);
    }
  });
});
