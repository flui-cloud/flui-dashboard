import { ComponentFixture, TestBed, fakeAsync, flush } from '@angular/core/testing';
import { signal } from '@angular/core';
import { Router, provideRouter } from '@angular/router';
import { ClusterService } from '../../service/cluster.service';
import { ClusterNameAvailabilityService } from '../../service/cluster-name-availability.service';
import { OwnServerClusterService } from '../../service/own-server-cluster.service';
import { ClusterCreateOwnServerComponent } from './cluster-create-own-server.component';

describe('ClusterCreateOwnServerComponent', () => {
  let create: jasmine.Spy;
  let navigate: jasmine.Spy;
  let fixture: ComponentFixture<ClusterCreateOwnServerComponent>;

  const page = () => fixture.nativeElement as HTMLElement;

  function type(selector: string, value: string): void {
    const input = page().querySelector(selector) as HTMLInputElement;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    input.dispatchEvent(new Event('blur'));
  }

  function submit(): void {
    (page().querySelector('[data-testid="own-server-create"]') as HTMLButtonElement)
      .closest('form')!
      .dispatchEvent(new Event('submit'));
  }

  beforeEach(() => {
    create = jasmine.createSpy('create').and.resolveTo({ operationId: 'op-1', clusterId: 'c-1' });
    TestBed.configureTestingModule({
      imports: [ClusterCreateOwnServerComponent],
      providers: [
        provideRouter([]),
        {
          provide: ClusterService,
          useValue: {
            clusters: signal([{ name: 'taken' }]),
            loadClusters: () => Promise.resolve(),
          },
        },
        {
          provide: ClusterNameAvailabilityService,
          useValue: { check: () => Promise.resolve({ available: true }) },
        },
        { provide: OwnServerClusterService, useValue: { create } },
      ],
    });
    fixture = TestBed.createComponent(ClusterCreateOwnServerComponent);
    navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    fixture.detectChanges();
  });

  it('creates the cluster on the server and follows its creation', fakeAsync(() => {
    type('#own-server-name', 'edge-1');
    type('#own-server-host', '203.0.113.10');
    flush();
    submit();
    flush();

    expect(create).toHaveBeenCalledWith('edge-1', '203.0.113.10', {
      source: 'addresses',
      servers: ['9.9.9.10', '1.1.1.1'],
    });
    expect(navigate).toHaveBeenCalledWith(['/cluster/create', 'op-1']);
  }));

  it('refuses a name another cluster already has', fakeAsync(() => {
    type('#own-server-name', 'taken');
    type('#own-server-host', '203.0.113.10');
    flush();
    submit();
    flush();
    fixture.detectChanges();

    expect(create).not.toHaveBeenCalled();
    expect(page().textContent).toContain('A cluster with this name already exists.');
  }));

  it('asks for one address, without spaces', fakeAsync(() => {
    type('#own-server-name', 'edge-1');
    type('#own-server-host', '203.0.113.10 203.0.113.11');
    flush();
    submit();
    flush();
    fixture.detectChanges();

    expect(create).not.toHaveBeenCalled();
    expect(page().textContent).toContain('Enter one address, without spaces.');
  }));

  it('says why the cluster was not created', fakeAsync(() => {
    create.and.rejectWith({
      error: {
        code: 'BYOS_HOST_REQUIRED',
        message: 'A cluster on your own server needs the address.',
      },
    });
    type('#own-server-name', 'edge-1');
    type('#own-server-host', '203.0.113.10');
    flush();
    submit();
    flush();
    fixture.detectChanges();

    expect(navigate).not.toHaveBeenCalled();
    expect(page().querySelector('[data-testid="own-server-error"]')?.textContent).toContain(
      'needs the address',
    );
  }));

  it('keeps what the server needs behind a button', () => {
    expect(page().querySelector('[data-testid="own-server-needs"]')).toBeNull();

    (page().querySelector('[data-testid="own-server-needs-toggle"]') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(page().querySelector('[data-testid="own-server-needs"]')?.textContent).toContain(
      'Ubuntu 22.04 or 24.04',
    );
  });
});
