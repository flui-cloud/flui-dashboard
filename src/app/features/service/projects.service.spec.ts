import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { AppConfigService } from '../../core/services/app-config.service';
import { NotificationService } from '../../core/services/notification.service';
import { ProjectsService } from './projects.service';

const BASE = 'https://api.example.test/api/v1';

describe('ProjectsService', () => {
  let http: HttpTestingController;
  let notify: jasmine.SpyObj<NotificationService>;
  let service: ProjectsService;

  beforeEach(() => {
    notify = jasmine.createSpyObj<NotificationService>('NotificationService', ['add']);
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AppConfigService, useValue: { apiBaseUrl: 'https://api.example.test' } },
        { provide: NotificationService, useValue: notify },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    service = TestBed.inject(ProjectsService);
  });

  afterEach(() => http.verify());

  it('counts the platform applications of a project, which nothing else lists', () => {
    service.loadResidents();
    http.expectOne(`${BASE}/iam/resources`).flush([
      { id: 'a', project: 'billing', type: 'user' },
      { id: 'b', project: 'billing', type: 'system' },
      { id: 'c', project: 'growth', type: 'system' },
      { id: 'd', type: 'user' },
    ]);
    expect(service.residents()?.get('billing')).toBe(1);
    expect(service.residents()?.get('growth')).toBe(1);
  });

  it('knows nothing when the resources cannot be read', () => {
    service.loadResidents();
    http.expectOne(`${BASE}/iam/resources`).flush(null, { status: 403, statusText: 'Forbidden' });
    expect(service.residents()).toBeNull();
  });

  const refuse = (error: object) =>
    http.expectOne(`${BASE}/projects/p-1`).flush(error, { status: 409, statusText: 'Conflict' });

  it('explains a delete refused because the project is not empty and re-reads it', async () => {
    const asked = service.remove('p-1');
    refuse({ code: 'PROJECT_NOT_EMPTY' });
    expect((await asked).deleted).toBeFalse();
    expect(notify.add).toHaveBeenCalledWith(
      jasmine.objectContaining({
        body: 'The project still holds applications, platform ones included.',
      }),
    );
    http
      .expectOne(`${BASE}/iam/resources`)
      .flush([{ id: 'b', project: 'billing', type: 'system' }]);
    expect(service.residents()?.get('billing')).toBe(1);
  });

  it('hands over the temporary instances that hold it, and says nothing yet', async () => {
    const instances = [{ id: 'i1', name: 'Shop (a1)', state: 'ready' }];
    const asked = service.remove('p-1');
    refuse({ code: 'PROJECT_NOT_EMPTY', instances });
    expect((await asked).held).toEqual(instances);
    expect(notify.add).not.toHaveBeenCalled();
  });

  it('repeats the reason when what an instance left keeps the project', async () => {
    const message = 'An administrator has to remove what is left.';
    const asked = service.remove('p-1');
    refuse({
      code: 'PROJECT_NOT_EMPTY',
      message,
      instances: [{ id: 'i1', name: 'x', state: 'abandoned', remains: [] }],
    });
    expect((await asked).held).toEqual([]);
    expect(notify.add).toHaveBeenCalledWith(jasmine.objectContaining({ body: message }));
  });

  it('sends the instances somebody agreed to lose, and knows that the project waits for them', async () => {
    const asked = service.remove('p-1', ['i1']);
    const request = http.expectOne(`${BASE}/projects/p-1`);
    expect(request.request.body).toEqual({ removeInstances: ['i1'] });
    request.flush({ deleted: false, waitingFor: [] }, { status: 202, statusText: 'Accepted' });
    expect(await asked).toEqual({ deleted: false, leaving: true, held: [] });
  });
});
