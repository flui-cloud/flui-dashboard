import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { ApplicationsService } from '../../../core/api/api/applications.service';
import { SupersededBuildDto } from '../../../core/api/model/supersededBuildDto';
import { ApplicationsListSupersededComponent } from './applications-list-superseded.component';

const build = (sha: string) => ({
  imageRef: `ghcr.io/acme/web:${sha}`,
  commitSha: sha,
  finishedAt: null,
});
const behind = (name: string, over: Partial<SupersededBuildDto> = {}): SupersededBuildDto => ({
  applicationId: name,
  name,
  clusterId: 'c1',
  branch: 'main',
  running: build('aaaaaaa1111'),
  newest: build('bbbbbbb2222'),
  lastRelease: null,
  ...over,
});

describe('applications that run an older build than the newest', () => {
  let fixture: ComponentFixture<ApplicationsListSupersededComponent>;
  const element = () => fixture.nativeElement as HTMLElement;
  const text = () => (element().textContent ?? '').replace(/\s+/g, ' ').trim();

  async function render(answer: unknown): Promise<void> {
    TestBed.configureTestingModule({
      imports: [ApplicationsListSupersededComponent],
      providers: [
        provideRouter([]),
        {
          provide: ApplicationsService,
          useValue: { supersededBuildsControllerList: () => answer },
        },
      ],
    });
    fixture = TestBed.createComponent(ApplicationsListSupersededComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  it('takes no room when there is none, or the API does not know', async () => {
    for (const answer of [
      of([]),
      of({ id: 'not-a-list' }),
      throwError(() => new HttpErrorResponse({ status: 400 })),
    ]) {
      TestBed.resetTestingModule();
      await render(answer);
      expect(text()).toBe('');
    }
  });

  it('names each, what it runs and what is newer, and opens its releases', async () => {
    await render(of([behind('web'), behind('api', { running: null })]));
    expect(text()).toContain('2 applications run an older build');
    expect(text()).toContain('web runs aaaaaaa, the newest of main is bbbbbbb');
    expect(text()).toContain('api runs a build that is not on record');
    expect(element().querySelector('a')?.getAttribute('href')).toBe(
      '/apps/applications/web/releases',
    );
  });

  it('tells apart one that was taken back on purpose', async () => {
    const lastRelease = { at: '2026-12-01T10:00:00Z', rollback: true, by: 'Anna', origin: null };
    await render(of([behind('web', { lastRelease })]));
    expect(text()).toContain('1 application runs an older build');
    expect(text()).toContain('Anna took it back to an earlier version');
  });

  it('stays short', async () => {
    await render(of(['a', 'b', 'c', 'd', 'e'].map((name) => behind(name))));
    expect(element().querySelectorAll('a')).toHaveSize(3);
    expect(text()).toContain('and 2 more');
  });
});
