import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { TestBed } from '@angular/core/testing';
import { NotificationAboutDto } from '../../../core/api/model/notificationAboutDto';
import { NotifyChoicesService } from '../../../core/services/notify-choices.service';
import { NotifyDialog } from './notify-dialog.component';

describe('what to be told about an app', () => {
  const app: NotificationAboutDto = { about: 'application', id: 'a1', name: 'shop' };
  const project: NotificationAboutDto = {
    about: 'project',
    id: 'p1',
    name: 'Lab',
    level: 'nothing',
  };
  const choices = { about: jasmine.createSpy('about'), choose: jasmine.createSpy('choose') };

  async function shown() {
    TestBed.configureTestingModule({
      providers: [
        { provide: NotifyChoicesService, useValue: choices },
        { provide: DIALOG_DATA, useValue: { about: 'application', id: 'a1' } },
        { provide: DialogRef, useValue: { close: () => undefined } },
      ],
    });
    const fixture = TestBed.createComponent(NotifyDialog);
    const settle = async () => {
      fixture.detectChanges();
      await new Promise((done) => setTimeout(done));
      fixture.detectChanges();
    };
    await settle();
    const page = fixture.nativeElement as HTMLElement;
    const section = (about: string) =>
      page.querySelector<HTMLElement>(`[data-testid=notify-${about}]`)!;
    return {
      page,
      section,
      pressed: (about: string) =>
        section(about).querySelector('[aria-pressed=true]')?.textContent?.trim(),
      press: async (about: string, label: string) => {
        [...section(about).querySelectorAll('button')]
          .find((b) => b.textContent?.trim() === label)!
          .click();
        await settle();
      },
    };
  }

  beforeEach(() => {
    choices.about.calls.reset();
    choices.choose.calls.reset();
    choices.about.and.resolveTo([app, project]);
    choices.choose.and.resolveTo();
  });

  it('shows the app and its project, each with what was chosen', async () => {
    const { pressed, section } = await shown();
    expect(pressed('application')).toBe('Usual');
    expect(section('application').textContent).toContain('As for its project.');
    expect(pressed('project')).toBe('Nothing');
  });

  it('saves what is pressed, and goes back to the usual', async () => {
    const { press, pressed } = await shown();
    await press('application', 'All');
    expect(choices.choose).toHaveBeenCalledWith('application', 'a1', 'all');
    expect(pressed('application')).toBe('All');
    await press('project', 'Usual');
    expect(choices.choose).toHaveBeenCalledWith('project', 'p1', 'usual');
    expect(pressed('project')).toBe('Usual');
  });

  it('puts back what was there when it could not be saved', async () => {
    choices.choose.and.rejectWith(new Error('offline'));
    const { page, press, pressed } = await shown();
    await press('project', 'All');
    expect(pressed('project')).toBe('Nothing');
    expect(page.textContent).toContain('Not everything was saved');
  });

  it('shows the last choice even when the one before it failed', async () => {
    choices.choose.and.returnValues(Promise.reject(new Error('offline')), Promise.resolve());
    const { section, pressed, press } = await shown();
    choices.about.and.resolveTo([{ ...app, level: 'nothing' }, project]);
    [...section('application').querySelectorAll('button')]
      .find((b) => b.textContent?.trim() === 'All')!
      .click();
    await press('application', 'Nothing');
    expect(pressed('application')).toBe('Nothing');
    expect(choices.about).toHaveBeenCalledTimes(2);
  });

  it('says when the app is gone', async () => {
    choices.about.and.rejectWith({ status: 404 });
    const { page } = await shown();
    expect(page.textContent).toContain('no longer in Flui');
  });
});
