import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { ToastService } from '../../../shared/services/toast.service';
import { AppGroupView } from '../../model/application.models';
import { ApplicationService } from '../../service/application.service';
import { ProjectsService } from '../../service/projects.service';
import { StackAccess } from '../data/stack-access';
import { StacksService } from '../data/stacks.service';
import { testApp, testGroup, testStack } from '../testing/stack-fixture';
import { NewStackPage } from './new-stack-page';

describe('grouping applications into a stack', () => {
  let fixture: ComponentFixture<NewStackPage>;
  let stacks: { suggestions: jasmine.Spy; create: jasmine.Spy };
  const groups = signal<AppGroupView[]>([]);
  const element = () => fixture.nativeElement as HTMLElement;
  const settle = async () => {
    await fixture.whenStable();
    fixture.detectChanges();
  };

  beforeEach(async () => {
    groups.set([
      testGroup([testApp('api')]),
      testGroup([testApp('db')]),
      testGroup([testApp('other')]),
    ]);
    stacks = {
      suggestions: jasmine.createSpy('suggestions').and.resolveTo({
        applicationId: 'api',
        components: [
          {
            applicationId: 'db',
            name: 'db',
            stackId: null,
            reasons: [
              {
                source: 'variable',
                fromApplicationId: 'api',
                toApplicationId: 'db',
                variable: 'DATABASE_URL',
              },
            ],
          },
        ],
        sharedDependencies: [],
      }),
      create: jasmine.createSpy('create').and.resolveTo(testStack()),
    };
    TestBed.configureTestingModule({
      imports: [NewStackPage],
      providers: [
        provideRouter([]),
        { provide: StacksService, useValue: stacks },
        { provide: ToastService, useValue: { showSuccess: () => undefined } },
        { provide: StackAccess, useValue: { mayWrite: signal(true) } },
        {
          provide: ApplicationService,
          useValue: {
            applicationGroups: groups,
            listedGroups: groups,
            errorMessage: signal(null),
            loadApplications: jasmine.createSpy('loadApplications').and.resolveTo(),
          },
        },
        { provide: ProjectsService, useValue: { projects: signal([{ id: 'p1', name: 'Web' }]) } },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: convertToParamMap({ app: 'api' }) } },
        },
      ],
    });
    fixture = TestBed.createComponent(NewStackPage);
    fixture.detectChanges();
    await settle();
    await settle();
  });

  const create = () => element().querySelector<HTMLButtonElement>('[data-testid="create-stack"]')!;

  it('starts with what the application is linked to, and says why', () => {
    const rows = element().querySelectorAll('[data-testid="draft-component"]');
    expect(rows).toHaveSize(2);
    expect(rows[1].textContent).toContain('api uses db through the variable DATABASE_URL');
  });

  it('sends the components that are left', async () => {
    const navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    element().querySelector<HTMLButtonElement>('[aria-label="Take db out of the stack"]')!.click();
    fixture.detectChanges();
    create().click();
    await settle();
    expect(stacks.create).toHaveBeenCalledOnceWith('p1', {
      name: 'api',
      components: [{ applicationId: 'api', name: 'api' }],
    });
    expect(navigate).toHaveBeenCalledWith(['/apps/stacks', 's1'], {
      queryParams: { project: 'p1' },
      replaceUrl: true,
    });
  });

  it('proposes what the person may only read, and never adds it by itself', async () => {
    groups.set([
      testGroup([testApp('api')]),
      testGroup([testApp('db', { access: { tabs: [], readOnly: true } } as never)]),
    ]);
    const again = TestBed.createComponent(NewStackPage);
    fixture = again;
    fixture.detectChanges();
    await settle();
    await settle();
    expect(element().querySelectorAll('[data-testid="draft-component"]')).toHaveSize(1);
    const proposed = element().querySelector('[data-testid="proposed-component"]')!;
    expect(proposed.textContent).toContain('You can only view it');
    expect(proposed.querySelector('button')).toBeNull();
  });

  it('shows a conflict in the words of the API and keeps what was chosen', async () => {
    const said = 'This project already has a stack called "api". Choose another name.';
    stacks.create.and.rejectWith(new HttpErrorResponse({ status: 409, error: { message: said } }));
    create().click();
    await settle();
    expect(element().textContent).toContain(said);
    expect(element().querySelectorAll('[data-testid="draft-component"]')).toHaveSize(2);
  });
});
