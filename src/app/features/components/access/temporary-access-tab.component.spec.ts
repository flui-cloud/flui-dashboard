import { AccessRequestRecord } from '../../model/iam.model';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { BehaviorSubject, of } from 'rxjs';
import { ActivatedRoute, ParamMap, convertToParamMap } from '@angular/router';
import { TemporaryAccessTabComponent } from './temporary-access-tab.component';
import { GrantBuilderComponent } from './grant-builder.component';
import { IamService } from '../../service/iam.service';
import { AccessRequestsService } from '../../service/access-requests.service';
import { AuditService } from '../../service/audit.service';
import { PermissionService } from '../../../core/services/permission.service';
import { AuthService } from '../../../core/services/auth.service';
import { GrantRecord, temporaryGrants } from '../../model/iam.model';

const HOUR = 3600_000;

const grant = (id: string, ref: string, expiresIn: number | null): GrantRecord => ({
  id,
  binding: {
    principal: { type: 'user', ref },
    role: 'platform_operator',
    scope: { type: 'global' },
  },
  expiresAt: expiresIn === null ? null : new Date(Date.now() + expiresIn).toISOString(),
  grantedBy: 'owner@acme.com',
});

describe('temporaryGrants', () => {
  it('leaves standing grants out and splits active from ended', () => {
    const now = Date.now();
    const { active, ended } = temporaryGrants(
      [
        grant('standing', 'sam@acme.com', null),
        grant('later', 'lou@acme.com', 5 * HOUR),
        grant('soon', 'sue@acme.com', 1 * HOUR),
        grant('old', 'ola@acme.com', -48 * HOUR),
        grant('recent', 'ray@acme.com', -1 * HOUR),
      ],
      now,
    );
    expect(active.map((g) => g.id)).toEqual(['soon', 'later']);
    expect(ended.map((g) => g.id)).toEqual(['recent', 'old']);
  });
});

describe('TemporaryAccessTabComponent', () => {
  let fixture: ComponentFixture<TemporaryAccessTabComponent>;
  let list: jasmine.Spy;
  const grants = signal<GrantRecord[]>([]);
  const pendingRequests = signal<AccessRequestRecord[]>([]);
  const requests = signal<AccessRequestRecord[]>([]);
  const decideRequest = jasmine.createSpy('decideRequest');
  const withdrawRequest = jasmine.createSpy('withdrawRequest');
  const me = signal<{ userId: string; email: string } | null>({ userId: 'own', email: 'owner@acme.example' });
  const query = new BehaviorSubject<ParamMap>(convertToParamMap({}));
  const request = (over: Partial<AccessRequestRecord> = {}): AccessRequestRecord => ({
    id: 'r1',
    requesterEmail: 'op@support.example',
    scopeLabel: 'application shop-api',
    reason: 'Checkout fails with a database error.',
    durationMinutes: 120,
    status: 'pending',
    decidedBy: null,
    decisionNote: null,
    createdAt: new Date().toISOString(),
    ...over,
  });

  beforeEach(async () => {
    list = jasmine.createSpy('list').and.returnValue(
      of([
        {
          id: 'e1',
          at: new Date().toISOString(),
          userId: 'u1',
          email: 'lou@acme.com',
          actorKind: 'user',
          actorKeyId: null,
          action: 'POST /clusters/:id/nodes',
          target: { id: 'c1' },
          status: 201,
          outcome: 'ok',
          permission: null,
          dataAccess: true,
        },
      ]),
    );
    await TestBed.configureTestingModule({
      imports: [TemporaryAccessTabComponent],
      providers: [
        {
          provide: IamService,
          useValue: {
            grants,
            principalDisplay: (p: { ref: string }) => p.ref,
            roleName: () => 'Platform operator',
            isRevocable: () => true,
            principals: signal([]),
            grantableRoles: signal([]),
            clusters: signal([]),
            projects: signal([]),
            kinds: signal([]),
            tags: signal([]),
            apps: signal([]),
            sections: signal([]),
            matchApps: () => [],
            clusterName: (k: string) => k,
            sectionName: (k: string) => k,
          },
        },
        {
          provide: AccessRequestsService,
          useValue: {
            pending: pendingRequests,
            requests,
            load: () => undefined,
            decide: decideRequest,
            withdraw: withdrawRequest,
          },
        },
        { provide: AuthService, useValue: { currentUser: me } },
        { provide: ActivatedRoute, useValue: { queryParamMap: query } },
        { provide: AuditService, useValue: { list } },
        {
          provide: PermissionService,
          useValue: { can: () => true, load: () => undefined },
        },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(TemporaryAccessTabComponent);
    fixture.componentRef.setInput('scopeText', () => 'Everything');
  });

  const text = () => fixture.nativeElement.textContent as string;
  const rows = (): HTMLElement[] =>
    Array.from(fixture.nativeElement.querySelectorAll('[data-testid="temporary-row"]'));
  const button = (label: string): HTMLButtonElement | undefined =>
    (Array.from(fixture.nativeElement.querySelectorAll('button')) as HTMLButtonElement[]).find(
      (b) => b.textContent?.trim().startsWith(label),
    );

  it('puts pending requests on top, with a way to answer them', () => {
    pendingRequests.set([
      {
        id: 'r1',
        requesterEmail: 'op@support.example',
        scopeLabel: 'application shop-api',
        reason: 'Checkout fails with a database error.',
        durationMinutes: 120,
        status: 'pending',
        decidedBy: null,
        decisionNote: null,
        createdAt: new Date().toISOString(),
      },
    ]);
    fixture.detectChanges();
    expect(text()).toContain('op@support.example asks for the data of application shop-api for 2 h.');
    button('Approve')!.click();
    expect(decideRequest).toHaveBeenCalledWith('r1', 'approve');
    pendingRequests.set([]);
  });

  it('picks out the request a mail linked to, and reads its length as asked', () => {
    query.next(convertToParamMap({ request: 'r2' }));
    const linked = request({ id: 'r2', durationMinutes: 45 });
    pendingRequests.set([request(), linked]);
    requests.set([request(), linked]);
    fixture.detectChanges();
    const picked = fixture.nativeElement.querySelector('[data-testid="linked-request"]') as HTMLElement;
    expect(picked.textContent).toContain('for 45 min.');
    expect(picked.getAttribute('aria-current')).toBe('true');
    expect(fixture.nativeElement.querySelectorAll('[aria-current="true"]')).toHaveSize(1);
    pendingRequests.set([]);
    requests.set([]);
    query.next(convertToParamMap({}));
  });

  it('offers only to withdraw a request of one\'s own, since somebody else answers it', () => {
    me.set({ userId: 'op', email: 'OP@support.example' });
    pendingRequests.set([request()]);
    fixture.detectChanges();
    expect(button('Approve')).toBeUndefined();
    expect(text()).toContain('Your request: somebody else answers it.');
    button('Withdraw')!.click();
    expect(withdrawRequest).toHaveBeenCalledWith('r1');
    pendingRequests.set([]);
    me.set({ userId: 'own', email: 'owner@acme.example' });
  });

  it('says who answered a linked request first', () => {
    query.next(convertToParamMap({ request: 'r1' }));
    requests.set([request({ status: 'approved', decidedBy: 'owner@acme.example' })]);
    fixture.detectChanges();
    expect(text()).toContain(
      "op@support.example's request for application shop-api was already approved by owner@acme.example.",
    );
    requests.set([]);
    query.next(convertToParamMap({}));
  });

  it('lists only active temporary grants, with ended ones collapsed', () => {
    grants.set([
      grant('standing', 'sam@acme.com', null),
      grant('active', 'lou@acme.com', 5 * HOUR),
      grant('ended', 'ola@acme.com', -5 * HOUR),
    ]);
    fixture.detectChanges();
    expect(rows()).toHaveSize(1);
    expect(rows()[0].textContent).toContain('lou@acme.com');
    expect(rows()[0].textContent).toContain('ends in');
    expect(rows()[0].textContent).toContain('granted by owner@acme.com');
    expect(text()).not.toContain('sam@acme.com');

    button('Ended')!.click();
    fixture.detectChanges();
    expect(rows()).toHaveSize(2);
    expect(rows()[1].textContent).toContain('ola@acme.com');
    expect(rows()[1].classList).toContain('opacity-60');
  });

  it('hands the grant to the revoke flow', () => {
    grants.set([grant('active', 'lou@acme.com', 5 * HOUR)]);
    fixture.detectChanges();
    let revoked: GrantRecord | undefined;
    fixture.componentInstance.revoke.subscribe((g) => (revoked = g));
    button('Revoke')!.click();
    expect(revoked?.id).toBe('active');
  });

  it('shows the person’s recent activity when a row is opened', () => {
    grants.set([grant('active', 'lou@acme.com', 5 * HOUR)]);
    fixture.detectChanges();
    (rows()[0].querySelector('button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(list).toHaveBeenCalledWith({ email: 'lou@acme.com', limit: 20 });
    expect(text()).toContain('POST /clusters/:id/nodes');
    expect(rows()[0].textContent).toContain('data');
  });

  it('offers a one-day Platform operator grant when nobody has one', () => {
    grants.set([grant('standing', 'sam@acme.com', null)]);
    fixture.detectChanges();
    expect(text()).toContain('Nobody has temporary access right now.');
    expect(fixture.nativeElement.querySelector('app-grant-builder')).toBeNull();
    button('Give temporary access')!.click();
    fixture.detectChanges();
    expect(fixture.componentInstance.showBuilder()).toBeTrue();
    const builder = fixture.debugElement.query((d) => d.name === 'app-grant-builder')
      .componentInstance as GrantBuilderComponent;
    expect(builder.role()).toBe('platform_operator');
    expect(builder.duration()).toBe('1d');
  });
});
