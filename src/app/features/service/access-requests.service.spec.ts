import { TestBed } from '@angular/core/testing';
import { provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { AppConfigService } from '../../core/services/app-config.service';
import { AccessRequestRecord } from '../model/iam.model';
import { AccessRequestsService } from './access-requests.service';
import { IamService } from './iam.service';

const API = 'http://api.test';
const BASE = `${API}/api/v1/iam/access-requests`;

const request = (over: Partial<AccessRequestRecord> = {}): AccessRequestRecord => ({
  id: 'r1',
  requesterEmail: 'op@support.example',
  scopeLabel: 'application shop-api',
  reason: 'Checkout fails with a database error.',
  durationMinutes: 45,
  status: 'pending',
  decidedBy: null,
  decisionNote: null,
  createdAt: new Date().toISOString(),
  ...over,
});

describe('the access requests client', () => {
  let service: AccessRequestsService;
  let http: HttpTestingController;
  const iam = { loadGrants: jasmine.createSpy('loadGrants'), fail: jasmine.createSpy('fail') };

  beforeEach(() => {
    iam.loadGrants.calls.reset();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withXhr()),
        provideHttpClientTesting(),
        { provide: AppConfigService, useValue: { apiBaseUrl: API } },
        { provide: IamService, useValue: iam },
      ],
    });
    service = TestBed.inject(AccessRequestsService);
    http = TestBed.inject(HttpTestingController);
    service.load();
    http.expectOne(BASE).flush([request(), request({ id: 'r2', status: 'rejected' })]);
  });

  afterEach(() => http.verify());

  it('keeps the pending ones apart from the answered ones', () => {
    expect(service.requests()).toHaveSize(2);
    expect(service.pending().map((r) => r.id)).toEqual(['r1']);
  });

  it('reads the grants again after an approval, since it wrote one', () => {
    service.decide('r1', 'approve');
    http.expectOne(`${BASE}/r1/approve`).flush(request({ status: 'approved' }));
    expect(service.pending()).toEqual([]);
    expect(iam.loadGrants).toHaveBeenCalled();
  });

  it('takes a request back without touching the grants', () => {
    service.withdraw('r1');
    const req = http.expectOne(`${BASE}/r1/withdraw`);
    expect(req.request.method).toBe('POST');
    req.flush(request({ status: 'withdrawn' }));
    expect(service.pending()).toEqual([]);
    expect(iam.loadGrants).not.toHaveBeenCalled();
  });
});
