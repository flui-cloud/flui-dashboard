import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { ToastService } from '../../../shared/services/toast.service';
import { ConfirmService } from '../../../ui/overlays/confirm';
import { AppGroupView, Application } from '../../model/application.models';
import { ApplicationService } from '../../service/application.service';
import { ClusterService } from '../../service/cluster.service';
import { ProjectsService } from '../../service/projects.service';
import { StackAccess } from '../data/stack-access';
import { StackDetail, StacksService } from '../data/stacks.service';
import { answered } from '../testing/copy-fixture';
import { testApp, testGroup, testStack } from '../testing/stack-fixture';
import { EditStackPage } from './edit-stack-page';

describe('changing the components of a stack', () => {
  let fixture: ComponentFixture<EditStackPage>;
  let stacks: { read: jasmine.Spy; suggestions: jasmine.Spy; setComponents: jasmine.Spy };
  const applications = signal<Application[]>([]);
  const groups = signal<AppGroupView[]>([]);
  const loading = signal(false);
  const element = () => fixture.nativeElement as HTMLElement;
  const settle = () => answered(fixture);

  async function render(stack: StackDetail): Promise<void> {
    stacks = {
      read: jasmine.createSpy('read').and.resolveTo(stack),
      suggestions: jasmine
        .createSpy('suggestions')
        .and.resolveTo({ applicationId: 'api', components: [], sharedDependencies: [] }),
      setComponents: jasmine.createSpy('setComponents').and.resolveTo(stack),
    };
    TestBed.configureTestingModule({
      imports: [EditStackPage],
      providers: [
        provideRouter([]),
        { provide: StacksService, useValue: stacks },
        { provide: ConfirmService, useValue: {} },
        { provide: ToastService, useValue: { showSuccess: () => undefined } },
        { provide: StackAccess, useValue: { mayChange: () => true } },
        {
          provide: ApplicationService,
          useValue: {
            applications,
            applicationGroups: groups,
            listedGroups: groups,
            loading,
            loadApplications: async () => loading.set(applications().length === 0),
          },
        },
        { provide: ClusterService, useValue: { clusters: signal([{ id: 'c1' }]) } },
        { provide: ProjectsService, useValue: { projects: signal([{ id: 'p1', name: 'Web' }]) } },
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
    spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    fixture = TestBed.createComponent(EditStackPage);
    fixture.detectChanges();
    await settle();
  }

  function listArrives(): void {
    const install = [
      testApp('web', { catalogInstallId: 'i1' }),
      testApp('db', { catalogInstallId: 'i1' }),
    ];
    applications.set([testApp('api'), ...install]);
    groups.set([
      testGroup([testApp('api')]),
      testGroup(install, { id: 'i1', name: 'Photo library' }),
    ]);
    loading.set(false);
  }

  beforeEach(() => {
    applications.set([]);
    groups.set([]);
    loading.set(false);
  });

  it('waits for the applications before it proposes any, when the page is opened directly', async () => {
    await render(testStack());
    expect(stacks.suggestions).not.toHaveBeenCalled();
    listArrives();
    await settle();
    await settle();
    expect(stacks.suggestions).toHaveBeenCalled();
    expect(element().textContent).toContain('Photo library');
  });

  it('leaves the shared dependencies alone while their addresses are masked, and says why', async () => {
    listArrives();
    await render(
      testStack({
        sharedDependencies: [
          {
            name: 'mail',
            applicationId: null,
            applicationName: null,
            address: 'host-0123456789ab.mask.invalid',
            onCopy: 'ask',
            unavailable: false,
            deleted: false,
          },
        ],
      }),
    );
    await settle();
    expect(element().textContent).toContain('Turn off "Mask sensitive values" to change them');
    expect(element().querySelector('[data-testid="shared-choice"]')).toBeNull();
    const row = element().querySelector('[data-testid="draft-shared"]')!;
    expect(row.textContent).toContain('mail');
    expect(row.querySelector('input, button')).toBeNull();
    element().querySelector<HTMLButtonElement>('[data-testid="save-stack"]')!.click();
    await settle();
    expect(stacks.setComponents).toHaveBeenCalledTimes(1);
    expect(TestBed.inject(Router).navigate).toHaveBeenCalledWith(
      jasmine.anything(),
      jasmine.objectContaining({ replaceUrl: true }),
    );
    expect('sharedDependencies' in stacks.setComponents.calls.mostRecent().args[1]).toBeFalse();
  });

  it('names the repositories that lose the files of previews, only once a component is taken out', async () => {
    listArrives();
    await render(testStack({ previewFiles: [{ applicationId: 'api', repository: 'acme/shop' }] }));
    const note = () => element().querySelector('[data-testid="preview-files-go"]');
    expect(note()).toBeNull();
    const editor = fixture.componentInstance as unknown as {
      store: { components: { set(value: unknown[]): void } };
    };
    editor.store.components.set([]);
    fixture.detectChanges();
    expect(note()!.textContent).toContain(
      'preview files out of acme/shop, or opens a pull request there.',
    );
  });

  it('saves nothing when somebody changed the stack meanwhile, and begins from what is there', async () => {
    listArrives();
    const before = testStack();
    await render(before);
    const save = () => element().querySelector<HTMLButtonElement>('[data-testid="save-stack"]')!;
    const names = (stack: StackDetail) => stack.components.map((c) => c.name);
    const [api] = before.components;
    const web = {
      ...api,
      name: 'web',
      applications: [{ ...api.applications[0], id: 'web', name: 'web' }],
    };
    const now = testStack({ components: [api, web] });
    stacks.read.and.resolveTo(now);
    save().click();
    await settle();
    expect(stacks.setComponents).not.toHaveBeenCalled();
    expect(save().disabled).toBeTrue();
    element().querySelector<HTMLButtonElement>('[data-testid="stack-overtaken"] button')!.click();
    await settle();
    save().click();
    await settle();
    const [, request] = stacks.setComponents.calls.mostRecent().args;
    expect(request.components.map((c: { name: string }) => c.name)).toEqual(names(now));
  });

  it('is not held back by how the applications are doing', async () => {
    listArrives();
    const stack = testStack();
    await render(stack);
    const components = stack.components.map((c) => ({
      ...c,
      applications: c.applications.map((a) => ({ ...a, status: 'updating' })),
    }));
    stacks.read.and.resolveTo({ ...stack, components, updatedAt: '2026-12-28T10:00:00Z' });
    element().querySelector<HTMLButtonElement>('[data-testid="save-stack"]')!.click();
    await settle();
    expect(stacks.setComponents).toHaveBeenCalled();
  });
});
