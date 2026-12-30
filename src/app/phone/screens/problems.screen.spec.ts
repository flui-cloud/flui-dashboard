import { signal } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { Configuration } from '../../core/api/configuration';
import { ApplicationService } from '../../features/service/application.service';
import { ChatStarter } from '../../features/service/chat-starter';
import { ProblemPage } from '../../features/service/problem-page';
import { ProblemsScreen } from './problems.screen';

const problem = (over: object) => ({
  id: 'diagnosis-d1',
  subjectKind: 'application',
  subjectId: 'a1',
  subjectName: 'web',
  clusterId: null,
  cause: 'keeps_stopping',
  title: 'web keeps stopping',
  short: 'Keeps stopping',
  means: 'It starts, stops and starts again.',
  detail: null,
  severity: 'critical',
  place: 'logs',
  since: new Date(Date.now() - 12 * 60_000).toISOString(),
  endedAt: null,
  endIsRough: false,
  times: 1,
  diagnosisId: 'd1',
  ...over,
});

describe('ProblemsScreen', () => {
  let fixture: ComponentFixture<ProblemsScreen>;
  let http: HttpTestingController;
  const app = signal<unknown>(null);
  const asks = signal(true);

  const el = () => fixture.nativeElement as HTMLElement;
  const one = (id: string) => el().querySelector<HTMLElement>(`[data-testid=${id}]`);
  const settle = async () => {
    await new Promise((resolve) => setTimeout(resolve));
    fixture.detectChanges();
  };
  const answer = async (problems: object[]) => {
    http
      .expectOne((r) => r.url.endsWith('/applications/a1/problems'))
      .flush({ problems, open: problems.length, infrastructure: false });
    await settle();
  };
  const diagnoses = () => http.match((r) => r.url.includes('/crash-diagnoses/'));

  beforeEach(() => {
    app.set({ id: 'a1', name: 'web', status: 'degraded', clusterId: 'c1' });
    TestBed.configureTestingModule({
      imports: [ProblemsScreen],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: Configuration, useValue: new Configuration({ basePath: 'http://api' }) },
        {
          provide: ActivatedRoute,
          useValue: { paramMap: of(convertToParamMap({ id: 'a1' })) },
        },
        {
          provide: ApplicationService,
          useValue: { selectedApplication: app, refreshApplication: async () => app() },
        },
        { provide: ChatStarter, useValue: { ready: asks, start: () => true } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(ProblemsScreen);
    fixture.detectChanges();
  });

  it('tells the open problem with what proves it and where to go', async () => {
    await answer([problem({})]);
    diagnoses()[0].flush({
      category: 'crash_loop',
      evidence: { logsSnippet: 'boom', exitCode: 1 },
      resolvedAt: null,
    });
    await settle();
    expect(one('short')?.textContent).toContain('Keeps stopping');
    expect(el().textContent).toContain('For 12 minutes');
    expect(one('lines')?.textContent).toBe('boom');
    expect(one('way')?.getAttribute('href')).toBe('/apps/applications/a1/logs');
    expect(one('ask')).not.toBeNull();
  });

  it('works for whoever may not read the data of the app', async () => {
    await answer([problem({})]);
    diagnoses()[0].flush({}, { status: 403, statusText: 'no' });
    await settle();
    expect(one('short')).not.toBeNull();
    expect(one('lines')).toBeNull();
    expect(one('way')).not.toBeNull();
  });

  it('offers no section that this person may not open', async () => {
    app.set({ id: 'a1', name: 'web', status: 'degraded', access: { tabs: ['overview'] } });
    await answer([problem({})]);
    expect(one('short')).not.toBeNull();
    expect(one('way')).toBeNull();
    app.set(null);
    fixture.detectChanges();
    expect(one('way')).toBeNull();
  });

  it('offers no section that a temporary instance keeps to itself', async () => {
    app.set({ id: 'a1', name: 'web', status: 'degraded', clusterId: 'c1', stackInstanceId: 'i1' });
    await answer([problem({ place: 'address' })]);
    expect(one('short')).not.toBeNull();
    expect(one('way')).toBeNull();
  });

  it('asks again for the proof when Flui did not answer', async () => {
    await answer([problem({})]);
    diagnoses()[0].flush({}, { status: 500, statusText: 'no' });
    await settle();
    fixture.componentInstance['load']();
    await answer([problem({})]);
    diagnoses()[0].flush({ evidence: { logsSnippet: 'boom' }, resolvedAt: null });
    await settle();
    expect(one('lines')?.textContent).toBe('boom');
  });

  it('reads what proves a past problem only when it is opened', async () => {
    app.set({ id: 'a1', name: 'web', status: 'running', clusterId: 'c1' });
    await answer([problem({ endedAt: new Date().toISOString() })]);
    expect(one('none')).not.toBeNull();
    expect(diagnoses().length).toBe(0);
    one('past')!.click();
    fixture.detectChanges();
    diagnoses()[0].flush({ evidence: { logsSnippet: 'old' }, resolvedAt: 'x' });
    await settle();
    expect(one('lines')?.textContent).toBe('old');
  });

  it('admits that it does not know, and leads to the logs', async () => {
    await answer([]);
    expect(one('unexplained')?.querySelector('a')?.getAttribute('href')).toBe(
      '/apps/applications/a1/logs',
    );
    expect(one('none')).toBeNull();
  });
});

describe('ProblemPage', () => {
  it('does not say that a server is well to whoever may not see it', async () => {
    TestBed.configureTestingModule({
      providers: [
        ProblemPage,
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: Configuration, useValue: new Configuration({ basePath: 'http://api' }) },
      ],
    });
    const page = TestBed.inject(ProblemPage);
    const http = TestBed.inject(HttpTestingController);
    const load = async (infrastructure: boolean) => {
      const done = page.load({ kind: 'server', cluster: 'c1', name: 'n1' });
      http
        .expectOne((r) => r.url.endsWith('/problems'))
        .flush({ problems: [], open: 0, infrastructure });
      await done;
      return page.state();
    };
    expect(await load(false)).toBe('refused');
    expect(await load(true)).toBe('here');
  });
});
