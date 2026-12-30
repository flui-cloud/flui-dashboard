import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { MaskModeService } from '../../../core/services/mask-mode.service';
import { ApplicationService } from '../../service/application.service';
import { ClusterService } from '../../service/cluster.service';
import { ProjectsService } from '../../service/projects.service';
import { StackAccess } from '../data/stack-access';
import { StackImport, StacksService } from '../data/stacks.service';
import { testApp } from '../testing/stack-fixture';
import { ImportStackPage } from './import-stack-page';

const component = (over: Partial<StackImport['components'][number]> = {}) =>
  ({
    name: 'api',
    source: 'acme/api, flui.yaml on branch main',
    action: 'create',
    message: null,
    missingVariables: [],
    applicationId: null,
    operationId: null,
    ...over,
  }) as StackImport['components'][number];

const answer = (over: Partial<StackImport> = {}): StackImport => ({
  name: 'Shop',
  stackId: null,
  planOnly: true,
  ok: true,
  components: [component()],
  sharedDependencies: [],
  notes: [],
  ...over,
});

describe('importing a stack from a file', () => {
  let fixture: ComponentFixture<ImportStackPage>;
  let ask: jasmine.Spy;
  const masked = signal(false);
  const mayImport = signal(true);
  const element = () => fixture.nativeElement as HTMLElement;
  const text = () => element().textContent ?? '';
  const button = (id: string) =>
    element().querySelector<HTMLButtonElement>(`[data-testid="${id}"]`)!;
  const settle = async () => {
    for (let i = 0; i < 3; i++) {
      await fixture.whenStable();
      fixture.detectChanges();
    }
  };
  const press = async (id: string) => {
    button(id).click();
    fixture.detectChanges();
    await settle();
  };
  const type = async (label: string, value: string) => {
    const field = Array.from(element().querySelectorAll('fl-field')).find(
      (f) => f.querySelector('label')?.textContent === label,
    )!;
    const input = field.querySelector('input')!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  };

  async function open(first: StackImport): Promise<void> {
    ask = jasmine.createSpy('import').and.resolveTo(first);
    TestBed.configureTestingModule({
      imports: [ImportStackPage],
      providers: [
        provideRouter([]),
        { provide: StacksService, useValue: { import: ask } },
        { provide: StackAccess, useValue: { mayImport } },
        { provide: MaskModeService, useValue: { enabled: masked } },
        {
          provide: ApplicationService,
          useValue: {
            applications: signal([testApp('mail-app')]),
            loadApplications: jasmine.createSpy('loadApplications').and.resolveTo(),
          },
        },
        {
          provide: ClusterService,
          useValue: {
            clusters: signal([{ id: 'c1', name: 'main', status: 'active', nodeCount: 3 }]),
            loadClusters: jasmine.createSpy('loadClusters').and.resolveTo(),
          },
        },
        { provide: ProjectsService, useValue: { projects: signal([{ id: 'p1', name: 'Web' }]) } },
      ],
    });
    fixture = TestBed.createComponent(ImportStackPage);
    fixture.detectChanges();
    await settle();
  }

  async function pick(): Promise<void> {
    const input = element().querySelector<HTMLInputElement>('[data-testid="stack-file"]')!;
    const files = new DataTransfer();
    files.items.add(new File(['kind: Stack'], 'shop.stack.yaml'));
    input.files = files.files;
    input.dispatchEvent(new Event('change'));
    await settle();
  }

  beforeEach(() => {
    // Reading a real file ends whenever the browser likes, and nothing here can wait for it.
    spyOn(Blob.prototype, 'text').and.resolveTo('kind: Stack');
    masked.set(false);
    mayImport.set(true);
  });

  it('shows what a file would create before anything is created', async () => {
    await open(answer());
    await pick();
    expect(ask).toHaveBeenCalledOnceWith(
      'p1',
      jasmine.objectContaining({ manifest: 'kind: Stack', clusterId: 'c1', planOnly: true }),
    );
    expect(text()).toContain('Will be created');
    expect(button('start-import').disabled).toBeFalse();
  });

  it('asks for the values a blocked component waits for, then lets it start', async () => {
    const blocked = component({
      action: 'blocked',
      message: 'It needs a value for ADMIN_PASSWORD.',
      missingVariables: ['ADMIN_PASSWORD'],
    });
    await open(answer({ ok: false, components: [blocked] }));
    await pick();
    expect(text()).toContain('Not ready to import');
    expect(button('start-import').disabled).toBeTrue();

    await type('ADMIN_PASSWORD', 'not-a-real-value');
    ask.and.resolveTo(answer());
    await press('check-import');
    expect(ask.calls.mostRecent().args[1]).toEqual(
      jasmine.objectContaining({
        planOnly: true,
        values: { api: { ADMIN_PASSWORD: 'not-a-real-value' } },
      }),
    );
    expect(element().querySelector('input[type="password"]')).not.toBeNull();
    expect(button('start-import').disabled).toBeFalse();
  });

  it('does not start with a value that was not checked', async () => {
    await open(answer({ components: [component({ missingVariables: ['LOG_LEVEL'] })] }));
    await pick();
    await type('LOG_LEVEL', 'debug');
    expect(button('start-import').disabled).toBeTrue();
    expect(text()).toContain('Check again to go on');
  });

  it('sends the application chosen for a shared dependency nobody could tell', async () => {
    await open(
      answer({
        ok: false,
        sharedDependencies: [
          { name: 'mail', found: false, applicationId: null, message: 'More than one.' },
        ],
      }),
    );
    await pick();
    const select = element().querySelector<HTMLSelectElement>(
      '[aria-label="Application for mail"]',
    )!;
    select.value = 'mail-app';
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    await press('check-import');
    expect(ask.calls.mostRecent().args[1].sharedDependencies).toEqual({ mail: 'mail-app' });
  });

  it('imports, and links to the stack', async () => {
    await open(answer());
    await pick();
    ask.and.resolveTo(
      answer({ planOnly: false, stackId: 's1', components: [component({ action: 'created' })] }),
    );
    await press('start-import');
    expect(ask.calls.mostRecent().args[1].planOnly).toBeFalse();
    expect(text()).toContain('Shop is on its way');
    expect(element().querySelector('a[href="/apps/stacks/s1?project=p1"]')).not.toBeNull();
    expect(button('start-import')).toBeNull();
  });

  it('keeps the file and says how to go on when something failed', async () => {
    await open(answer());
    await pick();
    const failed = component({ action: 'failed', message: 'The repository is gone.' });
    ask.and.resolveTo(answer({ planOnly: false, ok: false, stackId: 's1', components: [failed] }));
    await press('start-import');
    expect(text()).toContain('The repository is gone.');
    expect(text()).toContain('only what is missing is created');
    expect(button('check-import').disabled).toBeFalse();
    expect(button('start-import').disabled).toBeTrue();
  });

  it('does not call an answer that never came a failure', async () => {
    await open(answer());
    await pick();
    ask.and.rejectWith(new HttpErrorResponse({ status: 504 }));
    await press('start-import');
    expect(text()).toContain('may still be working');
    expect(button('start-import').disabled).toBeTrue();
    expect(button('check-import').disabled).toBeFalse();
  });

  it('shows why a file was refused, in the words of the API', async () => {
    await open(answer());
    const said = 'This stack file cannot be used: it must say kind: Stack, not Application';
    ask.and.rejectWith(new HttpErrorResponse({ status: 400, error: { message: said } }));
    await pick();
    expect(text()).toContain(said);
    expect(element().querySelector('[data-testid="import-component"]')).toBeNull();
  });

  it('asks for no value under a masked name', async () => {
    masked.set(true);
    await open(answer({ components: [component({ missingVariables: ['MASKED_1'] })] }));
    await pick();
    expect(element().querySelector('input[type="password"]')).toBeNull();
    expect(text()).toContain('Mask mode is on');

    ask.and.resolveTo(answer({ components: [component({ missingVariables: ['LOG_LEVEL'] })] }));
    masked.set(false);
    fixture.detectChanges();
    await settle();
    expect(text()).toContain('LOG_LEVEL');
    expect(text()).not.toContain('MASKED_1');
  });

  it('offers nothing to who may not create applications', async () => {
    mayImport.set(false);
    await open(answer());
    expect(text()).toContain('You cannot import a stack');
    expect(element().querySelector('[data-testid="stack-file"]')).toBeNull();
  });
});
