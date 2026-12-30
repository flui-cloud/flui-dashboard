import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { MaskModeService } from '../../../core/services/mask-mode.service';
import { PermissionService } from '../../../core/services/permission.service';
import { ToastService } from '../../../shared/services/toast.service';
import { ClusterStatus } from '../../model/cluster.models';
import { ApplicationService } from '../../service/application.service';
import { ClusterService } from '../../service/cluster.service';
import { ProjectsService } from '../../service/projects.service';
import { CopiesService, InstancePlan } from '../data/copies.service';
import { moment } from '../data/instance-view';
import { StackAccess } from '../data/stack-access';
import { StacksService } from '../data/stacks.service';
import {
  answered,
  testChoice,
  testClone,
  testClonePlan,
  testInstance,
  testInstancePlan,
  testNoted,
  testRealPlan,
  testStop,
} from '../testing/copy-fixture';
import { inView } from '../testing/in-view';
import { testStack } from '../testing/stack-fixture';
import { CloneStackPage } from './clone-stack-page';
import { CopyVersionsEditor } from '../ui/copy-versions-editor';
import { NewInstancePage } from './new-instance-page';

describe('making a copy of a stack', () => {
  let fixture: ComponentFixture<unknown>;
  let copies: jasmine.SpyObj<CopiesService>;
  const masked = signal(false);
  let may: string[];
  const element = () => fixture.nativeElement as HTMLElement;
  const text = () => element().textContent ?? '';
  const button = (id: string) =>
    element().querySelector<HTMLButtonElement>(`[data-testid="${id}"]`)!;
  const pick = async (selector: string, value: string) => {
    const select = element().querySelector<HTMLSelectElement>(selector)!;
    select.value = value;
    select.dispatchEvent(new Event('change'));
    await answered(fixture);
  };

  beforeEach(() => {
    masked.set(false);
    may = ['data:copy'];
    copies = jasmine.createSpyObj<CopiesService>('CopiesService', [
      'planInstance',
      'createInstance',
      'planInstanceWithData',
      'createInstanceWithData',
      'planClone',
      'clone',
      'planCloneWithData',
      'cloneWithData',
    ]);
    copies.planInstance.and.resolveTo(testInstancePlan());
    copies.createInstance.and.resolveTo({
      ...testInstance({ state: 'requested' }),
      created: true,
      notes: [],
    });
    copies.planClone.and.resolveTo(testClonePlan());
    copies.clone.and.resolveTo(testClone());
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: CopiesService, useValue: copies },
        { provide: MaskModeService, useValue: { enabled: masked } },
        { provide: StacksService, useValue: { read: async () => testStack() } },
        { provide: PermissionService, useValue: { can: (key: string) => may.includes(key) } },
        { provide: StackAccess, useValue: { mayCopyThis: () => true } },
        {
          provide: ApplicationService,
          useValue: { applications: signal([]), loadApplications: async () => undefined },
        },
        {
          provide: ClusterService,
          useValue: {
            clusters: signal([
              { id: 'c1', name: 'main', status: ClusterStatus.ACTIVE },
              { id: 'c2', name: 'second', status: ClusterStatus.ACTIVE },
            ]),
            loadClusters: async () => undefined,
          },
        },
        {
          provide: ProjectsService,
          useValue: {
            projects: signal([
              { id: 'p1', name: 'Web' },
              { id: 'p2', name: 'Other' },
            ]),
          },
        },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: convertToParamMap({ id: 's1' }),
              queryParamMap: convertToParamMap({ project: 'p1' }),
            },
          },
        },
      ],
    });
  });

  async function render(page: typeof NewInstancePage | typeof CloneStackPage): Promise<void> {
    fixture = TestBed.createComponent<unknown>(page);
    fixture.detectChanges();
    await answered(fixture);
  }

  describe('a temporary one', () => {
    const lasting = (over: Partial<InstancePlan> = {}) =>
      copies.planInstance.and.callFake(async (_, { expiresAt }) =>
        testInstancePlan({ ...over, ...(expiresAt ? { expiresAt } : {}) }),
      );
    const hoursTo = (expiresAt?: string) => (Date.parse(expiresAt!) - Date.now()) / 3_600_000;

    it('lasts what is shown, and opens what was made', async () => {
      lasting();
      await render(NewInstancePage);
      const [, first] = copies.planInstance.calls.mostRecent().args;
      expect(element().querySelector<HTMLSelectElement>('#instance-hours')!.value).toBe('72');
      expect(hoursTo(first.expiresAt)).toBeCloseTo(72, 0);
      await pick('#instance-hours', '24');
      const navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
      button('create-instance').click();
      await answered(fixture);
      const [, request] = copies.createInstance.calls.mostRecent().args;
      const hours = hoursTo(request.expiresAt);
      expect(hours).toBeGreaterThan(23.9);
      expect(hours).toBeLessThan(24);
      expect(navigate.calls.mostRecent().args[0]).toEqual(['/apps/stack-instances', 'i1']);
      expect(navigate.calls.mostRecent().args[1]).toEqual(
        jasmine.objectContaining({ replaceUrl: true }),
      );
    });

    it('ends when the page says it does, however long it was open', async () => {
      const expiresAt = '2027-01-04T10:00:00Z';
      copies.planInstance.and.resolveTo(testInstancePlan({ expiresAt }));
      await render(NewInstancePage);
      expect(text()).toContain(`Goes away with its data on ${moment(expiresAt)}`);
      button('create-instance').click();
      await answered(fixture);
      expect(copies.createInstance.calls.mostRecent().args[1].expiresAt).toBe(expiresAt);
    });

    describe('what it can reach and who opens it', () => {
      const write = async (id: string, value: string) => {
        const input = element().querySelector<HTMLInputElement>(`#${id}`)!;
        input.value = value;
        input.dispatchEvent(new Event('change'));
        await answered(fixture);
      };
      const planned = () => copies.planInstance.calls.mostRecent().args[1];
      const created = async () => {
        button('create-instance').click();
        await answered(fixture);
        return copies.createInstance.calls.mostRecent().args[1];
      };
      const from = async (choice: object) => {
        fixture.debugElement
          .query((d) => d.componentInstance?.constructor === CopyVersionsEditor)
          .componentInstance.chosen.emit({ component: 'api', choice });
        await answered(fixture);
      };
      const closed = (closedBecause: 'data' | 'fork' | 'key') => ({
        mode: 'closed' as const,
        means: 'Nothing.',
        closedBecause,
      });

      it('is left to the API until somebody chooses, and is said as the API says it', async () => {
        const network = {
          mode: 'listed' as const,
          addresses: [],
          means: 'It can reach these.',
          closedBecause: null,
        };
        copies.planInstance.and.resolveTo(testInstancePlan({ network }));
        await render(NewInstancePage);
        expect(text()).toContain('It can reach these.');
        expect(text()).toContain('As usual: only some addresses');
        expect(button('without-sign-in')).toBeNull();
        expect(planned()).toEqual({ expiresAt: jasmine.any(String) });
        const request = await created();
        expect('network' in request).toBeFalse();
        expect(request.signIn).toBeTrue();
      });

      it('waits for a whole list of addresses', async () => {
        await render(NewInstancePage);
        const before = copies.planInstance.calls.count();
        await pick('#network-mode', 'listed');
        expect(button('create-instance').disabled).toBeTrue();
        await write('address-0', 'db.example.com');
        expect(text()).toContain('An address as 198.51.100.7');
        await write('address-0', '198.51.100.7');
        expect(copies.planInstance.calls.count()).toBe(before);
        await write('ports-0', '443, 53/udp');
        expect(planned().network).toEqual({
          mode: 'listed',
          addresses: [
            {
              address: '198.51.100.7',
              ports: [
                { port: 443, protocol: 'TCP' },
                { port: 53, protocol: 'UDP' },
              ],
            },
          ],
        });
        expect(button('create-instance').disabled).toBeFalse();
      });

      it('can go without a sign-in only where the limits allow it', async () => {
        const limits = { ...testInstancePlan().limits, openAddresses: true };
        copies.planInstance.and.callFake(async (_, { signIn = true }) =>
          testInstancePlan({ limits, signIn }),
        );
        await render(NewInstancePage);
        button('without-sign-in').click();
        await answered(fixture);
        expect(planned().signIn).toBeFalse();
        expect(button('note-used_by_anybody').textContent).toContain('without signing in');
        button('without-sign-in').click();
        await answered(fixture);
        expect(planned().signIn).toBeTrue();
      });

      it('says that the internet takes in production, as usual or chosen, and names what is usual', async () => {
        copies.planInstance.and.callFake(async (_, { network }) =>
          testInstancePlan({
            network: { mode: 'open', means: 'At length.', closedBecause: null, ...network },
          }),
        );
        await render(NewInstancePage);
        const said = 'Production services with a public address included';
        const usual = () => element().querySelector('#network-mode option')!.textContent!.trim();
        expect(usual()).toBe('As usual: the internet');
        expect(inView(element())).toContain(said);
        await pick('#network-mode', 'closed');
        expect(inView(element())).not.toContain(said);
        expect(usual()).toBe('As usual: the internet');
        await pick('#network-mode', 'open');
        expect(inView(element())).toContain(said);
      });

      it('keeps what was clicked whatever is planned without a choice by then', async () => {
        const limits = { ...testInstancePlan().limits, openAddresses: true };
        let usual = false;
        copies.planInstance.and.callFake(async (_, { signIn = usual }) =>
          testInstancePlan({ limits, signIn }),
        );
        await render(NewInstancePage);
        const click = async () => {
          button('without-sign-in').click();
          await answered(fixture);
        };
        await click();
        await click();
        expect(planned().signIn).toBeFalse();
        usual = true;
        await click();
        expect(planned().signIn).toBeTrue();
        expect((await created()).signIn).toBeTrue();
      });

      it('says once, beside the addresses, what anybody would use through it', async () => {
        const usedByAnybody = ['"mail" of the original', '"db" of the original'];
        copies.planInstance.and.resolveTo(
          testInstancePlan({ signIn: false, usedByAnybody, notes: ['Something else.'] }),
        );
        await render(NewInstancePage);
        expect(inView(button('note-used_by_anybody'))).toBe(
          'Anybody with its address can open it without signing in, and use "mail" of the original and "db" of the original through it',
        );
        expect(button('copy-notes').textContent).toContain('Something else.');
        expect(inView(element())).not.toContain('Something else.');
      });

      it('is closed and cannot be chosen with data of the original', async () => {
        copies.planInstanceWithData.and.resolveTo({
          ...testInstancePlan(),
          realData: testRealPlan(),
        } as never);
        await render(NewInstancePage);
        await pick('#network-mode', 'open');
        button('data-real').click();
        await answered(fixture);
        const [, request] = copies.planInstanceWithData.calls.mostRecent().args;
        expect('network' in request).toBeFalse();
        expect(button('network-locked').disabled).toBeTrue();
        expect(text()).toContain('Always closed with data of the original');
      });

      for (const [why, said] of [
        ['fork', 'it runs code of another repository'],
        ['key', 'it gets a key of the original'],
      ] as const) {
        it(`is closed at once, with the reason, for a ${why}`, async () => {
          copies.planInstance.and.resolveTo(testInstancePlan({ network: closed(why) }));
          await render(NewInstancePage);
          expect(copies.planInstance).toHaveBeenCalledTimes(1);
          expect(button('network-locked').disabled).toBeTrue();
          expect(button('without-sign-in')).toBeNull();
          expect(text()).toContain(said);
        });
      }

      it('is closed with a key of the original with an older API too', async () => {
        const network = { mode: 'closed', means: 'Nothing.' } as InstancePlan['network'];
        copies.planInstance.and.resolveTo(testInstancePlan({ network, closedNetwork: true }));
        await render(NewInstancePage);
        expect(text()).toContain('a key of the original');
      });

      /** Pull requests are of a fork here, and the stack has its instances open to anybody. */
      const forks = (wait: () => Promise<void> = async () => undefined) =>
        copies.planInstance.and.callFake(async (_, { versions, network, signIn = false }) => {
          if (!versions?.length) {
            return testInstancePlan({
              signIn,
              network: { mode: 'open', means: '', ...network, closedBecause: null },
            });
          }
          await wait();
          const blocked = network || !signIn ? [{ code: 'X', message: 'Refused.' }] : [];
          return testInstancePlan({ network: closed('fork'), signIn: true, blocked });
        });

      it('is made closed while it can only be so, and gives the choice back after', async () => {
        forks();
        await render(NewInstancePage);
        await pick('#network-mode', 'closed');
        button('without-sign-in').click();
        await answered(fixture);
        await from({ from: 'pull_request', ref: '42' });
        expect('network' in planned() || 'signIn' in planned()).toBeFalse();
        expect(button('network-locked').disabled).toBeTrue();
        const locked = await created();
        expect(locked.network).toEqual({ mode: 'closed' });
        expect(locked.signIn).toBeTrue();
        await from({ from: 'current', ref: '' });
        expect(element().querySelector<HTMLSelectElement>('#network-mode')!.value).toBe('closed');
        const request = await created();
        expect(request.network).toEqual({ mode: 'closed' });
        expect(request.signIn).toBeTrue();
      });

      it('keeps the choice when an answer about other versions comes late', async () => {
        let late = () => undefined as void;
        forks(() => new Promise<void>((done) => (late = done)));
        await render(NewInstancePage);
        await pick('#network-mode', 'closed');
        button('without-sign-in').click();
        await answered(fixture);
        const editor = fixture.debugElement.query(
          (d) => d.componentInstance?.constructor === CopyVersionsEditor,
        ).componentInstance;
        editor.chosen.emit({ component: 'api', choice: { from: 'pull_request', ref: '42' } });
        editor.chosen.emit({ component: 'api', choice: { from: 'current', ref: '' } });
        late();
        await answered(fixture);
        const request = await created();
        expect(request.network).toEqual({ mode: 'closed' });
        expect(request.signIn).toBeTrue();
      });

      it('gives the choice back once no data of the original is copied', async () => {
        copies.planInstanceWithData.and.resolveTo({
          ...testInstancePlan({ network: closed('data') }),
          realData: testRealPlan(),
        } as never);
        await render(NewInstancePage);
        await pick('#network-mode', 'closed');
        button('data-real').click();
        await answered(fixture);
        button('data-empty').click();
        await answered(fixture);
        expect(planned().network).toEqual({ mode: 'closed' });
      });

      it('is not held by an unfinished list while it can only be closed', async () => {
        forks();
        await render(NewInstancePage);
        await pick('#network-mode', 'listed');
        expect(button('create-instance').disabled).toBeTrue();
        await from({ from: 'pull_request', ref: '42' });
        expect(button('create-instance').disabled).toBeFalse();
      });

      it('is made as the plan shows it, whatever the stack says by then', async () => {
        const addresses = [
          { address: '198.51.100.7/32', ports: [{ port: 443, protocol: 'TCP' as const }] },
        ];
        const network = { mode: 'listed' as const, addresses, means: '', closedBecause: null };
        TestBed.overrideProvider(StacksService, {
          useValue: {
            read: async () => testStack({ instanceDefaults: { signIn: false, network } }),
          },
        });
        copies.planInstance.and.resolveTo(testInstancePlan({ network, signIn: true }));
        await render(NewInstancePage);
        const request = await created();
        expect(request.network).toEqual({ mode: 'listed', addresses });
        expect(request.signIn).toBeTrue();
      });

      it('sends a network that is as usual when somebody chose it', async () => {
        await render(NewInstancePage);
        await pick('#network-mode', 'open');
        expect((await created()).network).toEqual({ mode: 'open' });
      });

      it('leaves the keyboard on the network when the box goes away', async () => {
        copies.planInstance.and.callFake(async (_, { signIn = false }) =>
          testInstancePlan({ signIn }),
        );
        await render(NewInstancePage);
        document.body.append(element());
        button('without-sign-in').focus();
        button('without-sign-in').click();
        await answered(fixture);
        expect(button('without-sign-in')).toBeNull();
        expect(document.activeElement?.id).toBe('network-mode');
      });

      it('leaves a refusal of something else to the plan', async () => {
        const blocked = [
          { code: 'STACK_INSTANCE_NETWORK', message: '10.0.0.1 is a private address.' },
        ];
        copies.planInstance.and.callFake(async (_, { network }) =>
          testInstancePlan({
            blocked: network ? blocked : [],
            ...(network ? { network: { ...network, means: '', closedBecause: null } } : {}),
          }),
        );
        await render(NewInstancePage);
        await pick('#network-mode', 'closed');
        expect(button('network-locked')).toBeNull();
        expect(button('copy-blocked').textContent).toContain('private address');
      });

      it('starts from what the stack says, and says so', async () => {
        const instanceDefaults = { hours: 48, network: { mode: 'closed' as const } };
        TestBed.overrideProvider(StacksService, {
          useValue: { read: async () => testStack({ instanceDefaults }) },
        });
        await render(NewInstancePage);
        expect(element().querySelector<HTMLSelectElement>('#instance-hours')!.value).toBe('48');
        expect(text()).toContain('As this stack says');
        expect(planned()).toEqual({ expiresAt: jasmine.any(String) });
      });

      it('is not asked with an API that has none', async () => {
        copies.planInstance.and.resolveTo(testInstancePlan({ network: undefined }));
        await render(NewInstancePage);
        expect(element().querySelector('#network-mode')).toBeNull();
      });
    });

    for (const most of [168, 3]) {
      it(`lasts the ${most} hours it may when the stack says more, with nothing to press`, async () => {
        const limits = { ...testInstancePlan().limits, maxHours: most };
        const long = [{ code: 'STACK_INSTANCE_TOO_LONG', message: 'Too long.' }];
        TestBed.overrideProvider(StacksService, {
          useValue: { read: async () => testStack({ instanceDefaults: { hours: 336 } }) },
        });
        copies.planInstance.and.callFake(async (_, { expiresAt }) =>
          hoursTo(expiresAt) > most
            ? testInstancePlan({ limits, possible: false, blocked: long })
            : testInstancePlan({ limits, expiresAt }),
        );
        await render(NewInstancePage);
        const select = element().querySelector<HTMLSelectElement>('#instance-hours')!;
        expect(select.value).toBe(`${most}`);
        expect(text()).not.toContain('As this stack says');
        expect(button('create-instance').disabled).toBeFalse();
        button('create-instance').click();
        await answered(fixture);
        const { expiresAt } = copies.createInstance.calls.mostRecent().args[1];
        const hours = (Date.parse(expiresAt!) - Date.now()) / 3_600_000;
        expect(hours).toBeGreaterThan(most - 0.1);
        expect(hours).toBeLessThan(most);
      });
    }

    describe('when Flui does not answer', () => {
      const keys = () =>
        copies.createInstance.calls.allArgs().map(([, request]) => request.originKey);
      const create = async () => {
        button('create-instance').click();
        await answered(fixture);
      };

      for (const status of [0, 502, 503, 504]) {
        it(`does not say after a ${status} that nothing was made, and says where to look`, async () => {
          copies.createInstance.and.rejectWith(new HttpErrorResponse({ status }));
          await render(NewInstancePage);
          await create();
          const said = element().querySelector('[data-testid="not-created"]')!;
          expect(said.textContent).toContain('Flui did not answer');
          expect(said.textContent).not.toContain('was not created');
          expect(said.textContent).toContain('may have been created');
          expect(said.querySelector('a')!.getAttribute('href')).toContain(
            '/apps/stacks/s1/instances',
          );
        });
      }

      it('asks again with the same key, and with another once anything changed', async () => {
        copies.createInstance.and.rejectWith(new HttpErrorResponse({ status: 504 }));
        await render(NewInstancePage);
        await create();
        await create();
        await pick('#instance-hours', '24');
        await create();
        await pick('#instance-cluster', 'c2');
        await create();
        const [first, second, third, fourth] = keys();
        expect(first).toMatch(/^dashboard:[0-9a-f]{32}$/);
        expect(second).toBe(first);
        expect(third).not.toBe(first);
        expect(fourth).not.toBe(third);
        await render(NewInstancePage);
        await create();
        expect(keys().at(-1)).not.toBe(first);
      });

      it('leaves the key of a pull request to Flui, which refuses another', async () => {
        await render(NewInstancePage);
        TestBed.inject(Router).navigate = async () => true;
        fixture.debugElement
          .query((d) => d.componentInstance?.constructor === CopyVersionsEditor)
          .componentInstance.chosen.emit({
            component: 'api',
            choice: { from: 'pull_request', ref: '42' },
          });
        await answered(fixture);
        await create();
        expect(keys()).toEqual([undefined]);
      });

      it('tells that the one it opens was there already', async () => {
        const info = spyOn(TestBed.inject(ToastService), 'showInfo');
        const success = spyOn(TestBed.inject(ToastService), 'showSuccess');
        copies.createInstance.and.resolveTo({ ...testInstance(), created: false, notes: [] });
        await render(NewInstancePage);
        const navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
        await create();
        expect(info).toHaveBeenCalled();
        expect(success).not.toHaveBeenCalled();
        expect(navigate).toHaveBeenCalled();
      });
    });

    it('offers no version for what comes from the catalog', async () => {
      await render(NewInstancePage);
      expect(element().querySelectorAll('[data-testid="copy-version"]')).toHaveSize(1);
    });

    it('is not made while something is refused, and says what', async () => {
      const refused = [{ component: 'photos', field: null, reason: 'It cannot be copied.' }];
      copies.planInstance.and.resolveTo(testInstancePlan({ possible: false, refused }));
      await render(NewInstancePage);
      expect(inView(button('copy-blocked'))).toContain('photos: It cannot be copied.');
      expect(button('create-instance').disabled).toBeTrue();
    });

    it('says what the API answered when it cannot be checked', async () => {
      const error = { message: 'The image of "api" cannot be downloaded with your access.' };
      copies.planInstance.and.rejectWith(new HttpErrorResponse({ status: 409, error }));
      await render(NewInstancePage);
      expect(text()).toContain(error.message);
      expect(button('create-instance').disabled).toBeTrue();
    });

    it('asks for nothing while names are hidden', async () => {
      masked.set(true);
      await render(NewInstancePage);
      expect(text()).toContain('Mask mode is on');
      expect(copies.planInstance).not.toHaveBeenCalled();
    });
  });

  describe('with the data of the original', () => {
    const real = (over = {}, plan = {}) => ({
      ...testInstancePlan(plan),
      realData: testRealPlan(over),
    });
    const ask = async (over = {}, plan = {}) => {
      copies.planInstanceWithData.and.resolveTo(real(over, plan));
      copies.createInstanceWithData.and.resolveTo({
        ...testInstance({ state: 'requested' }),
        created: true,
        notes: [],
      });
      await render(NewInstancePage);
      button('data-real').click();
      await answered(fixture);
    };
    const type = async (name: string) => {
      const input = element().querySelector<HTMLInputElement>('#real-data-confirm')!;
      input.value = name;
      input.dispatchEvent(new Event('input'));
      await answered(fixture);
    };

    it('is not offered to who may not copy data, and says what is missing', async () => {
      may = [];
      await render(NewInstancePage);
      expect(button('data-real')).toBeNull();
      expect(button('no-real-data').textContent).toContain('a role that allows copying data');
    });

    it('shows what the stack shares as out of reach once it holds real data', async () => {
      const shares = [{ name: 'mail', uses: 'mail:587' }] as InstancePlan['shares'];
      const told = testNoted(['shares_with_original', 'Together.']);
      copies.planInstance.and.resolveTo(testInstancePlan({ shares, ...told }));
      await ask({}, { shares, ...told });
      expect(inView(button('copy-shares'))).toBe('mail Not reachable from this copy mail:587');
      button('data-empty').click();
      await answered(fixture);
      expect(inView(button('copy-shares'))).toContain('it can change its data');
    });

    it('starts empty until somebody asks for the data', async () => {
      await render(NewInstancePage);
      expect((button('data-empty') as unknown as HTMLInputElement).checked).toBeTrue();
      expect(copies.planInstanceWithData).not.toHaveBeenCalled();
      expect(element().querySelector('#real-data-confirm')).toBeNull();
    });

    it('is made only once the name of the stack is typed', async () => {
      await ask();
      expect(text()).toContain('12 tables');
      expect(text()).toContain('The data is read from the running original in one go.');
      expect(text()).not.toMatch(/\banonymous\b/);
      expect(button('create-instance').disabled).toBeTrue();
      await type('shop');
      expect(button('create-instance').disabled).toBeTrue();
      await type('Shop');
      spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
      button('create-instance').click();
      await answered(fixture);
      expect(copies.createInstance).not.toHaveBeenCalled();
      expect(copies.createInstanceWithData.calls.mostRecent().args[1]).toEqual({
        originKey: jasmine.any(String),
        expiresAt: jasmine.any(String),
        network: { mode: 'closed' },
        signIn: true,
        confirm: 'Shop',
        databases: [
          { component: 'db', use: 'copy' },
          { component: 'cache', use: 'empty' },
        ],
      });
    });

    it('asks apart for data no step anonymizes', async () => {
      await ask({ notAnonymized: ['db'] });
      await type('Shop');
      expect(button('create-instance').disabled).toBeTrue();
      button('accept-as-it-is').click();
      await answered(fixture);
      spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
      button('create-instance').click();
      await answered(fixture);
      expect(copies.createInstanceWithData.calls.mostRecent().args[1]).toEqual({
        originKey: jasmine.any(String),
        expiresAt: jasmine.any(String),
        network: { mode: 'closed' },
        signIn: true,
        confirm: 'Shop',
        databases: [
          { component: 'db', use: 'copy' },
          { component: 'cache', use: 'empty' },
        ],
        withoutAnonymization: true,
      });
    });

    it('says what each choice about a key costs, and asks Flui again with it', async () => {
      const key = { component: 'api', name: 'SALT_KEY', known: true, use: 'new' as const };
      await ask({ dataKeys: [key] });
      const keys = button('data-key');
      expect(keys.querySelectorAll('input')).toHaveSize(3);
      expect(keys.textContent).toContain('can no longer be read');
      expect(keys.textContent).toContain('can read what this key protects');
      keys.querySelector<HTMLInputElement>('input[value="original"]')!.click();
      await answered(fixture);
      expect(copies.planInstanceWithData.calls.mostRecent().args[1]).toEqual({
        expiresAt: jasmine.any(String),
        dataKeys: [{ component: 'api', name: 'SALT_KEY', use: 'original' }],
      });
    });

    it('asks Flui again with each choice of what is copied, and confirms all of them', async () => {
      copies.createInstanceWithData.and.resolveTo({ ...testInstance(), created: true, notes: [] });
      copies.planInstanceWithData.and.callFake(async (_, { databases = [] }) => {
        const use = (c: string, other: 'copy' | 'empty') =>
          databases.find((d) => d.component === c)?.use ?? other;
        return real({
          choices: [
            testChoice({ use: use('db', 'copy') }),
            testChoice({ component: 'cache', engine: 'redis', use: use('cache', 'empty') }),
          ],
          notAnonymized: use('cache', 'empty') === 'copy' ? ['cache'] : [],
        });
      });
      await render(NewInstancePage);
      button('data-real').click();
      await answered(fixture);
      expect(copies.planInstanceWithData.calls.mostRecent().args[1]).toEqual({
        expiresAt: jasmine.any(String),
      });
      expect(button('accept-as-it-is')).toBeNull();
      await pick('select[aria-label="Data of cache"]', 'copy');
      const both = [
        { component: 'db', use: 'copy' as const },
        { component: 'cache', use: 'copy' as const },
      ];
      expect(copies.planInstanceWithData.calls.mostRecent().args[1]).toEqual({
        expiresAt: jasmine.any(String),
        databases: [{ component: 'cache', use: 'copy' }],
      });
      await type('Shop');
      expect(button('create-instance').disabled).toBeTrue();
      button('accept-as-it-is').click();
      await answered(fixture);
      spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
      button('create-instance').click();
      await answered(fixture);
      expect(copies.createInstanceWithData.calls.mostRecent().args[1]).toEqual({
        originKey: jasmine.any(String),
        expiresAt: jasmine.any(String),
        network: { mode: 'closed' },
        signIn: true,
        confirm: 'Shop',
        databases: both,
        withoutAnonymization: true,
      });
    });

    it('stops the original only when asked, says so on the button, and asks again after a 409', async () => {
      await ask({ stop: testStop() });
      await type('Shop');
      expect(button('create-instance').textContent).toContain('Create instance');
      expect(button('stop-facts')).toBeNull();
      button('stop-yes').click();
      await answered(fixture);
      const facts = button('stop-facts').textContent!;
      expect(inView(button('stop-facts'))).toBe(
        'web, api will not answer for about 4 minutes ' +
          'After 15 minutes the copy is thrown away and the original starts again How it goes',
      );
      expect(facts).toContain('web, api will not answer for about 4 minutes');
      expect(facts).toContain('It begins only once everything else is ready.');
      expect(button('create-instance').textContent).toContain('Stop the original and copy');
      const plans = copies.planInstanceWithData.calls.count();
      copies.createInstanceWithData.and.rejectWith(
        new HttpErrorResponse({ status: 409, error: { message: 'It would take longer now.' } }),
      );
      button('create-instance').click();
      await answered(fixture);
      expect(copies.createInstanceWithData.calls.mostRecent().args[1].stopOriginal).toBe(4);
      expect((fixture.nativeElement as HTMLElement).textContent).toContain(
        'It would take longer now.',
      );
      expect(copies.planInstanceWithData.calls.count()).toBe(plans + 1);
      expect(button('create-instance').textContent).toContain('Create instance');
    });

    describe('stopping the original', () => {
      const seen = async (over: Parameters<typeof testStop>[0]) => {
        await ask({ stop: testStop(over) });
        button('stop-yes').click();
        await answered(fixture);
        return inView(button('stop-facts'));
      };

      it('says how long it may take and what that takes away', async () => {
        const told = testNoted(
          ['original_stopped', 'It is stopped.'],
          ['may_last_longer', 'Two things.'],
          ['place_not_kept', 'Its place.'],
          ['jobs_skipped', 'A job.'],
        );
        expect(await seen({ mostMinutes: 20, ...told })).toBe(
          'web, api will not answer for about 4 minutes ' +
            'After 20 minutes the copy is thrown away and the original starts again ' +
            'Starting again can take up to an hour, or until Flui is back ' +
            'If something takes its place on the servers, it waits for room ' +
            'Scheduled jobs due meanwhile are skipped How it goes (4)',
        );
      });

      it('says how long it may take also with an API that gives its notes no code', async () => {
        expect(await seen({ noted: undefined })).toContain('Starting again can take up to an hour');
      });
    });

    it('stops the original for files it does not recognise, in view, until one is taken back', async () => {
      copies.createInstanceWithData.and.resolveTo({ ...testInstance(), created: true, notes: [] });
      copies.planInstanceWithData.and.callFake(async (_, { databases = [] }) => {
        const use = databases.find((d) => d.component === 'web')?.use ?? 'empty';
        return real({
          choices: [testChoice(), testChoice({ component: 'web', onlyStopped: true, use })],
          stop:
            use === 'copy'
              ? testStop()
              : testStop({ possible: false, reason: 'No files are copied.', notes: [] }),
        });
      });
      await render(NewInstancePage);
      button('data-real').click();
      await answered(fixture);
      await type('Shop');
      const files = 'select[aria-label="Data of web"]';
      await pick(files, 'copy');
      expect(inView(button('stop-facts'))).toContain('will not answer for about 4 minutes');
      expect(button('stop-yes')).toEqual(jasmine.objectContaining({ checked: true }));
      expect(button('create-instance').textContent).toContain('Stop the original and copy');
      expect(button('create-instance').disabled).toBeTrue();
      expect(inView(button('stop-original'))).toContain('web will start empty');
      button('stop-no').click();
      await answered(fixture);
      expect(
        (fixture.nativeElement as HTMLElement).querySelector<HTMLSelectElement>(files)!.value,
      ).toBe('empty');
      expect(button('stop-facts')).toBeNull();
      await pick(files, 'copy');
      await type('Shop');
      spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
      button('create-instance').click();
      await answered(fixture);
      expect(copies.createInstanceWithData.calls.mostRecent().args[1]).toEqual(
        jasmine.objectContaining({
          databases: [
            { component: 'db', use: 'copy' },
            { component: 'web', use: 'copy' },
          ],
          stopOriginal: 4,
        }),
      );
    });

    it('shows a step Flui cannot run on the volume of a component', async () => {
      const reason =
        'The step "seed" is a command, and a command cannot be run on the volume of this component before it starts.';
      copies.planInstanceWithData.and.resolveTo({
        ...real({ refused: [{ component: 'web', field: null, reason }] }),
        possible: false,
      });
      await render(NewInstancePage);
      button('data-real').click();
      await answered(fixture);
      expect(inView(button('copy-blocked'))).toContain(reason);
      expect(button('create-instance').disabled).toBeTrue();
    });

    it('says why the original goes on, and offers nothing', async () => {
      const stop = testStop({ possible: false, reason: 'No files are copied.', notes: [] });
      await ask({ stop });
      expect(button('stop-reason').textContent).toContain('No files are copied.');
      expect(button('stop-yes')).toBeNull();
    });

    it('does not say that it cannot be stopped beside files that may be copied that way', async () => {
      const web = testChoice({ component: 'web', onlyStopped: true, use: 'empty' });
      const stop = testStop({ possible: false, reason: 'No files are copied.', notes: [] });
      await ask({ choices: [testChoice(), web], stop });
      expect(button('stop-reason').textContent).toContain('Why the original goes on meanwhile');
      expect(text()).not.toContain('cannot be stopped');
    });

    it('asks for messages and secrets apart, and again after a refusal', async () => {
      const held = (component: string, engine: string, confirm: 'messages' | 'secrets') =>
        testChoice({ component, engine, confirm });
      await ask({
        choices: [held('events', 'nats', 'messages'), held('vault', 'openbao', 'secrets')],
        databases: [],
      });
      expect(button('accept-messages').parentElement!.textContent).toContain(
        'may send emails and charge people again',
      );
      expect(text()).toContain('It does again the work that waits in them');
      expect(button('accept-secrets').parentElement!.textContent).toContain('can read them');
      await type('Shop');
      button('accept-messages').click();
      await answered(fixture);
      expect(button('create-instance').disabled).toBeTrue();
      button('accept-secrets').click();
      await answered(fixture);
      const error = { message: 'Its servers are full.' };
      copies.createInstanceWithData.and.rejectWith(new HttpErrorResponse({ status: 409, error }));
      button('create-instance').click();
      await answered(fixture);
      expect(copies.createInstanceWithData.calls.mostRecent().args[1]).toEqual({
        originKey: jasmine.any(String),
        expiresAt: jasmine.any(String),
        network: { mode: 'closed' },
        signIn: true,
        confirm: 'Shop',
        databases: [
          { component: 'events', use: 'copy', confirm: 'messages' },
          { component: 'vault', use: 'copy', confirm: 'secrets' },
        ],
      });
      expect(text()).toContain(error.message);
      expect((button('accept-messages') as unknown as HTMLInputElement).checked).toBeFalse();
      expect(button('create-instance').disabled).toBeTrue();
    });

    it('does not ask for the key of what is no longer copied', async () => {
      const key = { component: 'api', name: 'SALT_KEY', known: true, use: 'reencrypt' as const };
      await ask({ dataKeys: [key] });
      button('data-key').querySelector<HTMLInputElement>('input[value="original"]')!.click();
      await answered(fixture);
      copies.planInstanceWithData.calls.reset();
      copies.planInstanceWithData.and.resolveTo(real({ dataKeys: [] }));
      await pick('select[aria-label="Data of cache"]', 'copy');
      const asked = copies.planInstanceWithData.calls.allArgs().map(([, a]) => a.dataKeys?.length);
      expect(asked).toEqual([1, 0]);
    });

    it('is not made while its data is refused, and says why', async () => {
      const refused = [{ component: 'db', field: null, reason: 'Its volume is too small.' }];
      await ask({ refused }, { possible: false });
      expect(inView(button('copy-blocked'))).toContain('db: Its volume is too small.');
      expect(element().querySelector('#real-data-confirm')).toBeNull();
      expect(button('create-instance').disabled).toBeTrue();
    });

    it('gives the words of the API when it is refused to this person', async () => {
      const error = { message: 'The data of the original is only given to a person.' };
      copies.planInstanceWithData.and.rejectWith(new HttpErrorResponse({ status: 403, error }));
      await render(NewInstancePage);
      button('data-real').click();
      await answered(fixture);
      expect(text()).toContain(error.message);
    });
  });

  describe('a permanent one', () => {
    it('says that the two reach each other in one project, and the words of the API to who asks', async () => {
      const note = 'Nothing separates the networks of the copy and of the original.';
      copies.planClone.and.callFake(async (_, { projectId }) =>
        testClonePlan({
          reachesOriginal: projectId === 'p1',
          ...(projectId === 'p1' ? testNoted(['can_reach_original', note]) : {}),
        }),
      );
      await render(CloneStackPage);
      expect(inView(button('note-can_reach_original'))).toBe(
        'The copy and the original can reach each other',
      );
      expect(button('copy-dangers').textContent).toContain(note);
      expect(inView(element())).not.toContain(note);
      await pick('#clone-project', 'p2');
      expect(text()).not.toContain('can reach each other');
    });

    it('with the data of the original says that nothing keeps it apart, and confirms what was shown', async () => {
      const realData = testRealPlan();
      copies.planCloneWithData.and.resolveTo({ ...testClonePlan(), realData });
      copies.cloneWithData.and.resolveTo(testClone());
      await render(CloneStackPage);
      button('data-real').click();
      await answered(fixture);
      expect(inView(button('note-acts_outside'))).toContain('It can send email');
      expect(button('create-clone').disabled).toBeTrue();
      const input = element().querySelector<HTMLInputElement>('#real-data-confirm')!;
      input.value = 'Shop';
      input.dispatchEvent(new Event('input'));
      await answered(fixture);
      spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
      button('create-clone').click();
      await answered(fixture);
      expect(copies.clone).not.toHaveBeenCalled();
      expect(TestBed.inject(Router).navigate).toHaveBeenCalledWith(
        jasmine.anything(),
        jasmine.objectContaining({ replaceUrl: true }),
      );
      expect(copies.cloneWithData.calls.mostRecent().args[1]).toEqual({
        name: 'Shop copy',
        projectId: 'p1',
        confirm: 'Shop',
        databases: [
          { component: 'db', use: 'copy' },
          { component: 'cache', use: 'empty' },
        ],
      });
    });

    it('says that its network is not apart unless the plan says that it is', async () => {
      may = ['data:copy'];
      for (const reachesOriginal of [true, undefined, false]) {
        copies.planCloneWithData.and.resolveTo({
          ...testClonePlan({ reachesOriginal }),
          realData: testRealPlan(),
        } as never);
        await render(CloneStackPage);
        button('data-real').click();
        await answered(fixture);
        const seen = inView(element());
        const can = reachesOriginal ? 'can' : 'may';
        expect(seen.split(`The copy and the original ${can} reach each other`)).toHaveSize(
          reachesOriginal === false ? 1 : 2,
        );
        expect(seen.split('take payments with this data')).toHaveSize(2);
      }
    });

    it('has only the title of the dangers read out, not the list again at each new plan', async () => {
      copies.planClone.and.resolveTo(testClonePlan(testNoted(['image_by_name', 'By name.'])));
      await render(CloneStackPage);
      const spoken = button('copy-dangers').querySelectorAll('[role="status"], [role="alert"]');
      expect([...spoken].map((one) => one.textContent!.trim())).toEqual([
        'To know before you make it',
      ]);
    });

    it('says in view what is open to the internet, what stays empty and what is left to do', async () => {
      const [web] = testClonePlan().creates;
      copies.planClone.and.resolveTo(
        testClonePlan({
          creates: [{ ...web, name: 'web', opensToInternet: true }],
          afterAddress: [{ component: 'web', variable: 'PUBLIC_URL' }] as never,
          ...testNoted(
            ['public_address', 'At a new address.'],
            ['init_steps_not_run', 'Not run, at length.'],
          ),
        }),
      );
      await render(CloneStackPage);
      const seen = inView(element());
      expect(seen).toContain('Will be open to the internet: web');
      expect(seen).toContain('Empty until you fill them in (1)');
      expect(seen).not.toContain('Filled in with its address');
      expect(seen).toContain('Steps under init of flui.yaml do not run in it');
      expect(seen).not.toContain('at length');
    });

    it('with real data says once what to do before anybody uses it, and whose accounts it has', async () => {
      copies.planCloneWithData.and.resolveTo({
        ...testClonePlan(),
        realData: testRealPlan(
          testNoted(
            ['accounts_of_original', 'With the accounts.'],
            ['signs_in_to_original', 'Put this in URL.'],
          ),
        ),
      });
      await render(CloneStackPage);
      button('data-real').click();
      await answered(fixture);
      const seen = inView(button('data-dangers'));
      expect(seen).toContain(
        'Set its own address before anybody uses it, or they sign in to the original',
      );
      expect(seen).toContain('People sign in with the accounts of the original');
      expect(seen).not.toContain('Put this in URL.');
      expect(button('data-dangers').textContent).toContain('Put this in URL.');
    });

    it('says that it may be there when Flui did not answer, and that the name is taken since', async () => {
      copies.clone.and.rejectWith(new HttpErrorResponse({ status: 504 }));
      await render(CloneStackPage);
      const said = async () => {
        button('create-clone').click();
        await answered(fixture);
        return button('not-started').textContent!;
      };
      const unanswered = await said();
      expect(unanswered).not.toContain('was not started');
      expect(unanswered).toContain('Shop copy may have been started');
      const error = {
        code: 'STACK_NAME_TAKEN',
        message: 'This project already has a stack called "Shop copy".',
      };
      copies.clone.and.rejectWith(new HttpErrorResponse({ status: 409, error }));
      expect(await said()).toContain('It may be the copy you asked for before');
      await render(CloneStackPage);
      expect(await said()).toContain('already has a stack called');
    });

    it('goes to the project, the cluster and the name chosen', async () => {
      await render(CloneStackPage);
      await pick('#clone-project', 'p2');
      await pick('#clone-cluster', 'c2');
      spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
      button('create-clone').click();
      await answered(fixture);
      expect(copies.clone.calls.mostRecent().args[1]).toEqual({
        name: 'Shop copy',
        projectId: 'p2',
        clusterId: 'c2',
      });
    });
  });
});
