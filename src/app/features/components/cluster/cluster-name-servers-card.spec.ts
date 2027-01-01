import { Dialog } from '@angular/cdk/dialog';
import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { of } from 'rxjs';
import { MaskModeService } from '../../../core/services/mask-mode.service';
import { PermissionService } from '../../../core/services/permission.service';
import {
  NameServersChange,
  NameServersService,
  NameServersView,
} from '../../service/name-servers.service';
import { ClusterNameServersCard } from './cluster-name-servers-card';

const answers = (address: string, yes = true) => ({ address, name: null, answers: yes });

const view = (over: Partial<NameServersView> = {}): NameServersView => ({
  choice: { source: 'addresses', servers: ['9.9.9.10', '1.1.1.1'] },
  says: '9.9.9.10 (Quad9), 1.1.1.1 (Cloudflare)',
  nameServers: [
    { address: '9.9.9.10', name: 'Quad9' },
    { address: '1.1.1.1', name: 'Cloudflare' },
  ],
  warning: null,
  canChange: true,
  whyNot: null,
  servers: [
    {
      server: 'production-1',
      reported: true,
      follows: true,
      source: 'addresses',
      nameServers: [answers('9.9.9.10'), answers('1.1.1.1')],
      alsoOverIpv6: [],
    },
  ],
  change: null,
  ...over,
});

const change = (over: Partial<NameServersChange>): NameServersChange => ({
  operationId: 'op',
  status: 'IN_PROGRESS',
  progress: 40,
  says: 'Changing production-1 (1 of 1)',
  from: '',
  to: '',
  by: 'ada@example.com',
  startedAt: null,
  endedAt: null,
  servers: [],
  notes: [],
  ...over,
});

describe('ClusterNameServersCard', () => {
  let get: jasmine.Spy;
  let open: jasmine.Spy;
  let fixture: ComponentFixture<ClusterNameServersCard>;

  function render(...views: NameServersView[]): HTMLElement {
    get = jasmine.createSpy('get').and.returnValues(...views.map((one) => of(one)));
    open = jasmine.createSpy('open').and.returnValue({ closed: of(undefined) });
    TestBed.configureTestingModule({
      imports: [ClusterNameServersCard],
      providers: [
        { provide: NameServersService, useValue: { get } },
        { provide: Dialog, useValue: { open } },
        { provide: MaskModeService, useValue: { enabled: () => false } },
        { provide: PermissionService, useValue: { can: () => true, load: () => undefined } },
      ],
    });
    fixture = TestBed.createComponent(ClusterNameServersCard);
    fixture.componentRef.setInput('clusterId', 'c1');
    settle();
    return fixture.nativeElement as HTMLElement;
  }

  function settle(ms = 0): void {
    fixture.detectChanges();
    tick(ms);
    fixture.detectChanges();
  }

  it('says who the cluster asks and that every server gets an answer', fakeAsync(() => {
    const text = render(view()).textContent ?? '';
    expect(text).toContain('Quad9 9.9.9.10');
    expect(text).toContain('All answer');
    expect(text).toContain('production-1');
  }));

  it('points at the one that does not answer, and at a server that differs', fakeAsync(() => {
    const astray = view();
    astray.servers[0].nameServers[1].answers = false;
    astray.servers[0].follows = false;
    const text = render(astray).textContent ?? '';
    expect(text).toContain('Some do not answer');
    expect(text).toContain('1.1.1.1 does not answer');
    expect(text).toContain('Not what the cluster is set to');
  }));

  it('follows a change until it is over', fakeAsync(() => {
    const done = change({ status: 'COMPLETED', progress: 100, endedAt: '2027-01-01T10:00:00Z' });
    const el = render(
      view({ change: change({}), canChange: false, whyNot: 'Busy' }),
      view({ change: done }),
    );
    expect(el.querySelector('[role="progressbar"]')?.getAttribute('aria-valuenow')).toBe('40');
    expect(
      el.querySelector<HTMLButtonElement>('[data-testid="name-servers-change"]')?.disabled,
    ).toBeTrue();
    settle(3_000);
    expect(el.querySelector('[role="progressbar"]')).toBeNull();
    expect(el.textContent).toContain('Last changed by ada@example.com');
    settle(10_000);
    expect(get).toHaveBeenCalledTimes(2);
  }));

  it('says why a change did not go through', fakeAsync(() => {
    const said = '10.0.0.2 does not answer from production-1. Nothing was changed.';
    const el = render(view({ change: change({ status: 'FAILED', says: said }) }));
    expect(el.textContent).toContain(said);
  }));

  it('opens the change on what the cluster uses now', fakeAsync(() => {
    const el = render(view());
    el.querySelector<HTMLButtonElement>('[data-testid="name-servers-change"]')!.click();
    expect(open.calls.mostRecent().args[1].data.now).toEqual(view().choice);
    settle();
  }));
});
