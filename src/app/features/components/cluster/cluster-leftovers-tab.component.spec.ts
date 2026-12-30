import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideHttpClient } from '@angular/common/http';
import { AppConfigService } from '../../../core/services/app-config.service';
import { PermissionService } from '../../../core/services/permission.service';
import type { ClusterLeftovers, Leftover } from '../../service/cluster-leftovers.service';
import { ClusterService } from '../../service/cluster.service';
import { CLUSTER_SECTIONS, clusterDetailNav, mayOpen } from './cluster-detail-sections';
import { ClusterLeftoversTabComponent } from './cluster-leftovers-tab.component';

const URL = '/api/v1/infrastructure/leftovers?clusterId=c1';

const left = (over: Partial<Leftover> = {}): Leftover => ({
  kind: 'copy-space',
  id: 'x',
  name: 'shop-copy',
  parts: [],
  holdsData: false,
  reason: 'The copy is over.',
  suggestion: 'It can be removed.',
  ...over,
});

describe('what was left behind on a cluster', () => {
  let fixture: ComponentFixture<ClusterLeftoversTabComponent>;
  let http: HttpTestingController;
  const element = () => fixture.nativeElement as HTMLElement;
  const byId = (id: string) => element().querySelector<HTMLElement>(`[data-testid="${id}"]`);
  const rows = () =>
    [...element().querySelectorAll('[data-testid="leftover"]')].map((r) => r.textContent!);

  function mount(sections = ['infrastructure'], permissions = ['cluster:read']): void {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AppConfigService, useValue: { apiBaseUrl: '' } },
        { provide: ClusterService, useValue: { cluster: signal({ id: 'c1' }) } },
        {
          provide: PermissionService,
          useValue: {
            can: (key: string) => permissions.includes(key),
            hasSection: (key: string) => sections.includes(key),
          },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(ClusterLeftoversTabComponent);
    fixture.detectChanges();
  }
  async function answer(leftovers: Leftover[], over: Partial<ClusterLeftovers> = {}) {
    http.expectOne(URL).flush({
      clusters: [{ clusterId: 'c1', clusterName: 'main', verified: true, leftovers, ...over }],
    });
    await fixture.whenStable();
    fixture.detectChanges();
  }

  it('says what each thing is, why it is there and what to do, and removes nothing', async () => {
    mount();
    await answer([left(), left({ kind: 'install', name: 'Wiki', parts: ['wiki-web'] })]);
    expect(rows()[0]).toContain('The space a backup was loaded in, to fill a copy');
    expect(rows()[0]).toContain('The copy is over.');
    expect(rows()[0]).toContain('It can be removed.');
    expect(rows()[1]).toContain('wiki-web');
    expect(byId('leftovers-intro')!.textContent).toContain('Flui removes nothing');
    expect([...element().querySelectorAll('button')].map((b) => b.textContent!.trim())).toEqual([
      'Look again',
    ]);
  });

  it('never tells what is not known as a no', async () => {
    mount();
    await answer([left(), left({ holdsData: null }), left({ holdsData: true })]);
    expect(rows()[0]).toContain('No data in it');
    expect(rows()[1]).toContain('Not known whether it holds data');
    expect(rows()[2]).toContain('It may hold data');
  });

  it('shows a kind it does not know with its reason', async () => {
    mount();
    await answer([left({ kind: 'from-the-future' as Leftover['kind'], reason: 'Newer.' })]);
    expect(rows()[0]).toContain('Something else Flui found');
    expect(rows()[0]).toContain('Newer.');
  });

  it('does not call a cluster clean when it was not checked', async () => {
    mount();
    await answer([], { verified: false, note: 'Not verified: this cluster did not answer.' });
    const said = byId('leftovers-unverified')!.textContent;
    expect(said).toContain('this cluster did not answer');
    expect(said).toContain("Only Flui's own records were read");
    expect(byId('leftovers-none')).toBeNull();
  });

  it('says that nothing was left only when the cluster was checked', async () => {
    mount();
    await answer([]);
    expect(byId('leftovers-none')).not.toBeNull();
    expect(byId('leftovers-unverified')).toBeNull();
  });

  it('shows why it could not look, and looks again', async () => {
    mount();
    http
      .expectOne(URL)
      .flush({ message: 'Cluster c1 not found' }, { status: 404, statusText: 'Not Found' });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(element().textContent).toContain('Cluster c1 not found');
    element().querySelector<HTMLButtonElement>('fl-error-state button')!.click();
    fixture.detectChanges();
    await answer([]);
    expect(byId('leftovers-none')).not.toBeNull();
  });

  for (const [who, sections, permissions] of [
    ['the section', [], ['cluster:read']],
    ['the permission', ['infrastructure'], ['app:read']],
  ] as const) {
    it(`asks for nothing and has no entry without ${who}`, () => {
      mount([...sections], [...permissions]);
      http.expectNone(URL);
      const held = TestBed.inject(PermissionService);
      const links = clusterDetailNav(CLUSTER_SECTIONS.filter((s) => mayOpen(s, held)))
        .flatMap((g) => g.items)
        .map((i) => i.label);
      expect(links).not.toContain('Left behind');
      expect(links).toContain('Storage');
    });
  }

  it('says that an older Flui cannot do it yet, and not the address it does not know', async () => {
    mount();
    http
      .expectOne(URL)
      .flush({ message: `Cannot GET ${URL}` }, { status: 404, statusText: 'Not Found' });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(byId('leftovers-too-old')).not.toBeNull();
    expect(element().textContent).not.toContain('Cannot GET');
  });
});
