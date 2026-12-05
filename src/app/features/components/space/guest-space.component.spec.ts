import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AppConfigService } from '../../../core/services/app-config.service';
import { GuestSpaceComponent } from './guest-space.component';

describe('GuestSpaceComponent', () => {
  const build = () => {
    TestBed.configureTestingModule({
      imports: [GuestSpaceComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AppConfigService, useValue: { apiBaseUrl: 'https://api.example.test' } },
      ],
    });
    const fixture = TestBed.createComponent(GuestSpaceComponent);
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    return { fixture, http };
  };

  const space = {
    hasArea: true,
    provider: 'hetzner',
    region: 'nbg1',
    quota: {
      cpu: { used: '500m', hard: '2' },
      memory: { used: '1Gi', hard: '4Gi' },
      storage: { used: '0', hard: '5Gi' },
      pods: { used: '1', hard: '12' },
    },
    applications: [
      {
        id: 'a1',
        name: 'notes',
        slug: 'notes-x',
        status: 'running',
        replicas: 1,
        cpuRequest: '100m',
        memoryRequest: '128Mi',
      },
    ],
  };

  it('shows what the space may use and uses, its applications, and where it runs', () => {
    const { fixture, http } = build();
    http.expectOne('https://api.example.test/api/v1/sandbox/space').flush(space);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="space-where"]')?.textContent).toContain(
      'Hetzner · nbg1',
    );
    expect(el.querySelector('[data-testid="space-quota"]')?.textContent).toContain(
      '500m of 2 cores',
    );
    expect(el.querySelector('[data-testid="space-apps"]')?.textContent).toContain('notes');
    http.verify();
  });

  it('invites a first deploy when nothing is there yet', () => {
    const { fixture, http } = build();
    http
      .expectOne('https://api.example.test/api/v1/sandbox/space')
      .flush({ ...space, hasArea: false, applications: [] });
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Nothing deployed yet');
  });
});
