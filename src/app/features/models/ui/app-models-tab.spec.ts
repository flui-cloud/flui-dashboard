import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { PermissionService } from '../../../core/services/permission.service';
import { ToastService } from '../../../shared/services/toast.service';
import { ConfirmService } from '../../../ui/overlays/confirm';
import { AppRuntimeService } from '../../service/app-runtime.service';
import { ApplicationService } from '../../service/application.service';
import { ModelAccess, ModelsService } from '../data/models.service';
import { access, cluster } from '../testing/models-fixture';
import { AppModelsTab } from './app-models-tab';

describe('the models of an application', () => {
  let fixture: ComponentFixture<AppModelsTab>;
  let api: jasmine.SpyObj<ModelsService>;
  let runtime: jasmine.SpyObj<AppRuntimeService>;
  let confirm: jasmine.Spy;

  const settle = async () => {
    for (let i = 0; i < 3; i++) {
      await new Promise((done) => setTimeout(done));
      fixture.detectChanges();
    }
  };
  const el = (id: string) =>
    fixture.nativeElement.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;
  const press = async (id: string) => {
    el(id)!.click();
    await settle();
  };
  const text = () => (fixture.nativeElement.textContent as string).replace(/\s+/g, ' ');

  const open = async (given: ModelAccess | null, over = {}, mayManage = true, app = {}) => {
    api = jasmine.createSpyObj('ModelsService', [
      'of',
      'onCluster',
      'usedThisMonth',
      'give',
      'take',
      'replaceKey',
    ]);
    api.of.and.resolveTo(given);
    api.onCluster.and.resolveTo(cluster(over));
    api.usedThisMonth.and.resolveTo([
      { model: 'mistral/large', requests: 842, failed: 3, promptTokens: 1, completionTokens: 1 },
    ]);
    api.give.and.callFake(async (_, asked) =>
      access({ models: asked.models, tokensPerMonth: asked.tokensPerMonth, usedThisMonth: null }),
    );
    api.take.and.resolveTo();
    runtime = jasmine.createSpyObj('AppRuntimeService', ['restart', 'loadRuntime']);
    runtime.restart.and.resolveTo(true);
    confirm = jasmine.createSpy('confirm').and.resolveTo(true);
    TestBed.configureTestingModule({
      imports: [AppModelsTab],
      providers: [
        provideRouter([]),
        { provide: ModelsService, useValue: api },
        { provide: AppRuntimeService, useValue: runtime },
        { provide: ConfirmService, useValue: { confirm } },
        {
          provide: ToastService,
          useValue: jasmine.createSpyObj('ToastService', ['showSuccess', 'showWarning']),
        },
        {
          provide: ApplicationService,
          useValue: { selectedApplication: signal({ id: 'app-1', clusterId: 'c1', ...app }) },
        },
        {
          provide: PermissionService,
          useValue: { loaded: signal(true), isAdmin: () => false, can: () => mayManage },
        },
      ],
    });
    fixture = TestBed.createComponent(AppModelsTab);
    fixture.detectChanges();
    await settle();
  };

  it('shows what it may use, where it goes and what it used', async () => {
    await open(access());
    expect(el('leaves')!.textContent).toContain('What it asks is sent to France');
    expect(el('this-month')!.textContent).toContain('1,240,000');
    expect(el('this-month')!.textContent).toContain('842 requests, 3 not answered');
    expect(text()).toContain('OPENAI_API_KEY');
  });

  it('starts the application again only when it has something new to read', async () => {
    await open(access());
    expect(el('save-models')!.textContent).toContain('Save');
    expect(el('save-models')!.textContent).not.toContain('restart');
    (el('model-mistral/small')!.querySelector('input') as HTMLInputElement).click();
    await settle();
    await press('save-models');
    expect(api.give.calls.mostRecent().args[1].models).toEqual(['mistral/large', 'mistral/small']);
    expect(runtime.restart).not.toHaveBeenCalled();
  });

  it('gives the first model and starts the application again', async () => {
    await open(null);
    expect((el('save-models') as HTMLButtonElement).disabled).toBeTrue();
    (el('model-ollama/qwen3:4b')!.querySelector('input') as HTMLInputElement).click();
    await settle();
    expect(el('leaves')).toBeNull();
    await press('save-models');
    expect(api.give).toHaveBeenCalledOnceWith('app-1', {
      models: ['ollama/qwen3:4b'],
      tokensPerMonth: null,
      requestsPerMinute: null,
    });
    expect(runtime.restart).toHaveBeenCalledOnceWith('app-1');
  });

  it('asks before using the server that runs Flui, then goes on', async () => {
    await open(null, { gateway: 'none' });
    (el('model-mistral/large')!.querySelector('input') as HTMLInputElement).click();
    await settle();
    api.give.and.rejectWith(
      new HttpErrorResponse({ status: 409, error: { code: 'NO_WORKER_FOR_DEDICATED_APP' } }),
    );
    await press('save-models');
    const ask = fixture.nativeElement.querySelector(
      'app-deploy-control-server input',
    ) as HTMLInputElement;
    expect((el('save-models') as HTMLButtonElement).disabled).toBeTrue();
    ask.click();
    await settle();
    api.give.and.resolveTo(access({ state: 'waiting' }));
    await press('save-models');
    expect(api.give.calls.mostRecent().args[1].allowOnControlServer).toBeTrue();
    expect(el('waiting')).not.toBeNull();
    expect(runtime.restart).not.toHaveBeenCalled();
  });

  it('says why it was refused', async () => {
    await open(access());
    api.give.and.rejectWith(
      new HttpErrorResponse({ status: 409, error: { message: '"shop" already has X.' } }),
    );
    await press('save-models');
    expect(el('refused')!.textContent).toContain('"shop" already has X.');
  });

  it('offers to install again what did not install', async () => {
    await open(access({ state: 'waiting' }), { gateway: 'failed' });
    await press('try-again');
    expect(api.give).toHaveBeenCalled();
  });

  it('says what it keeps trying and why, not that it is being prepared', async () => {
    const reason = 'The model gateway did not take the change yet. Flui tries again every minute.';
    await open(access({ state: 'waiting', reason }));
    expect(el('waiting')!.textContent).toContain(reason);
    expect(text()).not.toContain('A few minutes the first time');
  });

  it('keeps what is being written while the key is replaced', async () => {
    await open(access());
    api.replaceKey.and.resolveTo(access());
    (el('model-mistral/small')!.querySelector('input') as HTMLInputElement).click();
    await settle();
    await press('replace-key');
    expect(runtime.restart).toHaveBeenCalledOnceWith('app-1');
    await press('save-models');
    expect(api.give.calls.mostRecent().args[1].models).toEqual(['mistral/large', 'mistral/small']);
  });

  it('asks for a restart when the new key is not ready at once', async () => {
    await open(access());
    api.replaceKey.and.resolveTo(access({ state: 'waiting' }));
    await press('replace-key');
    expect(runtime.restart).not.toHaveBeenCalled();
    const toast = TestBed.inject(ToastService) as jasmine.SpyObj<ToastService>;
    expect(toast.showWarning.calls.mostRecent().args[0]).toEqual(
      jasmine.objectContaining({ message: jasmine.stringContaining('Restart the application') }),
    );
  });

  it('does not call a count it cannot read nothing', async () => {
    await open(access({ usedThisMonth: null }));
    expect(el('this-month')!.textContent).toContain('The count cannot be read now');
  });

  it('offers nothing to press on an application that can only be looked at', async () => {
    await open(access(), {}, true, { access: { tabs: ['models'], readOnly: true } });
    expect(el('given')).not.toBeNull();
    expect(el('save-models')).toBeNull();
    expect(el('replace-key')).toBeNull();
  });

  it('takes them away only when sure', async () => {
    await open(access());
    confirm.and.resolveTo(false);
    await press('take-away');
    expect(api.take).not.toHaveBeenCalled();
    confirm.and.resolveTo(true);
    await press('take-away');
    expect(api.take).toHaveBeenCalledOnceWith('app-1');
    expect(el('this-month')).toBeNull();
  });

  it('offers a key to paste where the application reads no variable', async () => {
    await open(access({ setIn: 'Platform admin, AI Center' }));
    expect(el('set-in')!.textContent).toContain('Platform admin, AI Center');
    expect(el('new-key')).not.toBeNull();
    expect(el('replace-key')).toBeNull();
  });

  it('shows who may not decide what it was given, and nothing to press', async () => {
    await open(access(), {}, false);
    expect(el('given')!.textContent).toContain('large');
    expect(el('save-models')).toBeNull();
    expect(el('replace-key')).toBeNull();
    expect(api.onCluster).not.toHaveBeenCalled();
  });
});
