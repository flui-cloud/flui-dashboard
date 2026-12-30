import { Type, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { AppRuntimeService } from '../../features/service/app-runtime.service';
import { ApplicationSnapshotsService } from '../../features/service/application-snapshots.service';
import { ApplicationService } from '../../features/service/application.service';
import { ProblemPage } from '../../features/service/problem-page';
import { ToastService } from '../../shared/services/toast.service';
import { ConfirmService } from '../../ui/overlays/confirm';
import { AppMeasures } from '../model/app-measures';
import { ChatStarter } from '../../features/service/chat-starter';
import { AppScreen } from './app.screen';
import { CopiesScreen } from './copies.screen';
import { NotifyChoicesService } from '../../core/services/notify-choices.service';

const WHY = 'It may be without its data.';

describe('a database that may be without its data, on the phone', () => {
  const refused = signal<string | null>(WHY);
  const app = signal({ id: 'a1', name: 'orders-db', status: 'running', replicas: 1 });
  const desired = signal(1);
  let fixture: ComponentFixture<unknown>;
  const byId = <T extends HTMLElement = HTMLButtonElement>(id: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<T>(`[data-testid="${id}"]`);
  const text = () => (fixture.nativeElement as HTMLElement).textContent;

  async function open(screen: Type<unknown>, status: string, count: number): Promise<void> {
    app.update((now) => ({ ...now, status }));
    desired.set(count);
    refused.set(WHY);
    fixture = TestBed.createComponent(screen);
    fixture.detectChanges();
    // The screen looks again every minute, so it is never stable.
    await new Promise((resolve) => setTimeout(resolve));
    fixture.detectChanges();
  }

  beforeEach(() => {
    const runtime = signal({ appId: 'a1', replicas: { desired: 1 } });
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap({ id: 'a1' })) } },
        { provide: NotifyChoicesService, useValue: { available: () => false } },
        {
          provide: ApplicationService,
          useValue: { selectedApplication: app, getApplication: async () => app() },
        },
        {
          provide: AppRuntimeService,
          useValue: {
            runtime,
            savingRestart: signal(false),
            loadRuntime: async () => runtime.set({ appId: 'a1', replicas: { desired: desired() } }),
            autoscaling: async () => ({ enabled: false }),
            clearRuntime: () => undefined,
          },
        },
        {
          provide: ApplicationSnapshotsService,
          useValue: { startRefused: (id: string) => (id === 'a1' ? refused() : null) },
        },
        { provide: ConfirmService, useValue: {} },
        { provide: ToastService, useValue: {} },
        { provide: ChatStarter, useValue: { ready: signal(false) } },
      ],
    }).overrideComponent(AppScreen, {
      add: {
        providers: [
          {
            provide: AppMeasures,
            useValue: { points: signal({}), ready: signal(true), load: async () => undefined },
          },
          {
            provide: ProblemPage,
            useValue: { open: signal([]), state: signal('here'), load: async () => undefined },
          },
        ],
      },
    });
  });

  for (const [status, button] of [
    ['running', 'restart'],
    ['stopped', 'start'],
  ]) {
    it(`offers no ${button}, and says why`, async () => {
      await open(AppScreen, status, 1);
      expect(byId(button)!.disabled).toBeTrue();
      expect(byId('start-refused')!.textContent).toContain(WHY);
      expect(!!byId('state')).toBe(status === 'stopped');
      refused.set(null);
      fixture.detectChanges();
      expect(byId(button)!.disabled).toBeFalse();
      expect(byId('start-refused')).toBeNull();
      expect(byId('state')).not.toBeNull();
    });
  }

  it('gives it no copy while it has none, and says why', async () => {
    await open(CopiesScreen, 'stopped', 0);
    expect(byId('more')!.disabled).toBeTrue();
    expect(byId('apply')).toBeNull();
    expect(text()).toContain(WHY);
    refused.set(null);
    fixture.detectChanges();
    expect(byId('more')!.disabled).toBeFalse();
  });

  it('still lets it be stopped', async () => {
    await open(CopiesScreen, 'running', 1);
    byId('less')!.click();
    fixture.detectChanges();
    expect(byId('count')!.textContent).toContain('0');
    expect(byId('apply')!.disabled).toBeFalse();
    expect(text()).not.toContain(WHY);
  });
});
