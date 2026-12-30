import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ConfirmService } from '../../../ui/overlays/confirm';
import { Project } from '../../model/project.model';
import { ProjectsService } from '../../service/projects.service';
import { InstanceLimitsService } from '../data/instance-limits.service';
import { answered, testSettings } from '../testing/copy-fixture';
import { ProjectLimitsDialog } from './project-limits-dialog';

describe('the limits of one project', () => {
  let fixture: ComponentFixture<ProjectLimitsDialog>;
  let read: jasmine.Spy;
  let limitInstances: jasmine.Spy;
  let confirm: jasmine.Spy;
  const element = () => fixture.nativeElement as HTMLElement;
  const save = () =>
    element().querySelector<HTMLButtonElement>('[data-testid="save-project-limits"]')!;
  const type = (key: string, value: string) => {
    const input = element().querySelector<HTMLInputElement>(`#limit-${key}`)!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  };

  async function render(instanceLimits: Project['instanceLimits']): Promise<void> {
    limitInstances = jasmine.createSpy('limitInstances').and.resolveTo();
    TestBed.configureTestingModule({
      providers: [
        {
          provide: DIALOG_DATA,
          useValue: { id: 'p1', name: 'Shop', slug: 'shop', instanceLimits },
        },
        { provide: DialogRef, useValue: { close: () => undefined } },
        { provide: InstanceLimitsService, useValue: { read } },
        { provide: ProjectsService, useValue: { limitInstances } },
        { provide: ConfirmService, useValue: { confirm } },
      ],
    });
    fixture = TestBed.createComponent(ProjectLimitsDialog);
    fixture.detectChanges();
    await answered(fixture);
  }

  beforeEach(() => {
    read = jasmine.createSpy('read').and.resolveTo(testSettings());
    confirm = jasmine.createSpy('confirm').and.resolveTo(true);
  });

  it('sends only what is written, and never more than the installation allows', async () => {
    await render({ perStack: 1 });
    type('memoryMi', '9');
    expect(element().textContent).toContain('At most 8.');
    expect(save().disabled).toBeTrue();
    type('memoryMi', '2');
    save().click();
    await answered(fixture);
    expect(limitInstances).toHaveBeenCalledOnceWith('p1', { perStack: 1, memoryMi: 2048 });
  });

  it('follows the installation again once nothing is written', async () => {
    await render({ perStack: 1 });
    type('perStack', '');
    save().click();
    await answered(fixture);
    expect(limitInstances).toHaveBeenCalledOnceWith('p1', null);
  });

  it('works for somebody who may not read the limits of the installation', async () => {
    read.and.rejectWith(new HttpErrorResponse({ status: 403 }));
    await render(null);
    type('cpuMillicores', '9');
    const error = {
      message: 'cpuMillicores cannot be above 4000, the limit of this installation.',
    };
    limitInstances.and.rejectWith(new HttpErrorResponse({ status: 400, error }));
    save().click();
    await answered(fixture);
    expect(element().textContent).toContain(
      'CPU: at most 4 cores, the limit of this installation.',
    );
  });

  it('can let instances sleep where the installation never does, and no later than it does', async () => {
    await render(null);
    type('sleepAfterHours', '24');
    save().click();
    await answered(fixture);
    expect(limitInstances).toHaveBeenCalledOnceWith('p1', { sleepAfterHours: 24 });
    TestBed.resetTestingModule();
    read.and.resolveTo(testSettings({ sleepAfterHours: 12 }));
    await render(null);
    type('sleepAfterHours', '24');
    expect(element().textContent).toContain('At most 12.');
  });

  it('keeps what it had above a limit lowered since, and says it has no effect', async () => {
    read.and.resolveTo(testSettings({ cpuMillicores: 2000 }));
    await render({ cpuMillicores: 3000 });
    const said = 'Above the 2 of the installation: it has no effect.';
    expect(element().textContent).toContain(said);
    type('perStack', '1');
    save().click();
    await answered(fixture);
    expect(limitInstances).toHaveBeenCalledOnceWith('p1', { perStack: 1, cpuMillicores: 3000 });
    type('cpuMillicores', '3.5');
    expect(element().textContent).toContain('At most 3.');
    type('cpuMillicores', '2');
    expect(element().textContent).not.toContain(said);
  });

  describe('of instances anybody can open', () => {
    it('promises nothing to somebody who cannot read what the installation allows', async () => {
      read.and.rejectWith(new HttpErrorResponse({ status: 403 }));
      await render({ openAddresses: false });
      await press();
      const [{ body }] = confirm.calls.mostRecent().args;
      expect(body).toContain('Only if this installation allows it.');
      expect(element().textContent).toContain('Only if this installation allows it.');
    });

    const box = () => element().querySelector<HTMLInputElement>('[data-testid="open-addresses"]')!;
    const press = async () => {
      box().click();
      fixture.detectChanges();
      save().click();
      await answered(fixture);
    };

    it('can say no where the installation allows them, and yes again once confirmed', async () => {
      read.and.resolveTo(testSettings({ openAddresses: true }));
      await render(null);
      await press();
      expect(confirm).not.toHaveBeenCalled();
      expect(limitInstances).toHaveBeenCalledOnceWith('p1', { openAddresses: false });
      TestBed.resetTestingModule();
      await render({ openAddresses: false });
      confirm.and.resolveTo(false);
      await press();
      expect(limitInstances).not.toHaveBeenCalled();
      confirm.and.resolveTo(true);
      save().click();
      await answered(fixture);
      expect(limitInstances).toHaveBeenCalledOnceWith('p1', null);
    });

    it('cannot allow what the installation does not, and keeps its own no', async () => {
      await render({ openAddresses: false });
      expect(box().disabled).toBeTrue();
      expect(box().checked).toBeFalse();
      type('perStack', '1');
      save().click();
      await answered(fixture);
      expect(limitInstances).toHaveBeenCalledOnceWith('p1', { perStack: 1, openAddresses: false });
    });

    it('says that its own yes has no effect while the installation says no', async () => {
      await render({ openAddresses: true });
      expect(box().disabled).toBeTrue();
      expect(element().textContent).toContain('On here with no effect');
      TestBed.resetTestingModule();
      await render(null);
      expect(box().checked).toBeFalse();
      expect(element().textContent).not.toContain('On here with no effect');
    });
  });
});
