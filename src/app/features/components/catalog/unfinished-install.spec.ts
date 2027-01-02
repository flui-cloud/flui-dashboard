import { ComponentFixture, TestBed } from '@angular/core/testing';
import { CatalogInstallResponseDto } from '../../../core/api/model/models';
import { CatalogService } from '../../service/catalog.service';
import { UnfinishedInstall } from './unfinished-install';

const install = (over: Partial<CatalogInstallResponseDto> = {}) =>
  ({
    id: 'i1',
    status: 'FAILED',
    canResume: true,
    unfinished: {
      stoppedAt: 'step',
      step: 'create-admin',
      reason: 'password too short',
      finishesAlone: false,
    },
    ...over,
  }) as CatalogInstallResponseDto;

async function settled(fixture: ComponentFixture<unknown>) {
  fixture.detectChanges();
  await fixture.whenStable();
  await new Promise((resolve) => setTimeout(resolve));
  fixture.detectChanges();
}

async function shown(
  first: CatalogInstallResponseDto | null,
  resume = jasmine.createSpy(),
  inputs: Record<string, unknown> = {},
  follow = jasmine.createSpy().and.resolveTo(null),
) {
  const getInstall = jasmine.createSpy().and.callFake(async () => first);
  TestBed.configureTestingModule({
    providers: [{ provide: CatalogService, useValue: { getInstall, resume, follow } }],
  });
  const fixture = TestBed.createComponent(UnfinishedInstall);
  fixture.componentRef.setInput('installId', 'i1');
  for (const [name, value] of Object.entries(inputs)) fixture.componentRef.setInput(name, value);
  const finished = jasmine.createSpy();
  fixture.componentInstance.finished.subscribe(finished);
  await settled(fixture);
  const page = fixture.nativeElement as HTMLElement;
  return { page, finished, fixture, getInstall, button: () => page.querySelector('button') };
}

async function shownAgain(first: CatalogInstallResponseDto) {
  TestBed.resetTestingModule();
  return (
    await shown(first, undefined, {}, jasmine.createSpy().and.returnValue(new Promise(() => 0)))
  ).page;
}

describe('UnfinishedInstall', () => {
  it('says which step failed, and keeps the reason closed', async () => {
    const { page } = await shown(install());
    expect(page.textContent).toContain('Setup is not finished');
    expect(page.textContent).toContain('create-admin');
    expect(page.querySelector('details')?.open).toBe(false);
    expect(page.querySelector('details')?.textContent).toContain('password too short');
  });

  it('says when it is the start that took too long', async () => {
    const { page } = await shown(
      install({
        unfinished: { stoppedAt: 'start', finishesAlone: true },
        errorMessage: 'Shop did not start: the image could not be downloaded',
      }),
    );
    expect(page.textContent).toContain('took too long to start');
    expect(page.textContent).toContain('Flui finishes the setup');
    expect(page.querySelector('details')?.textContent).toContain('could not be downloaded');
  });

  it('shows nothing for an install that is finished, or cannot go on', async () => {
    const { page } = await shown(install({ canResume: false }));
    expect(page.textContent?.trim()).toBe('');
  });

  it('offers nothing to press to who can only look', async () => {
    const { button } = await shown(install(), undefined, { canFinish: false });
    expect(button()).toBeNull();
  });

  it('goes away once the setup is finished, and says so to the page', async () => {
    const resume = jasmine
      .createSpy()
      .and.resolveTo(install({ status: 'RUNNING', canResume: false }));
    const { page, button, finished, fixture } = await shown(install(), resume);
    button()!.click();
    fixture.detectChanges();
    expect(button()!.disabled).toBe(true);
    await settled(fixture);
    expect(page.textContent?.trim()).toBe('');
    expect(finished).toHaveBeenCalledTimes(1);
  });

  it('stays, with the reason, when it could not be asked', async () => {
    const resume = jasmine
      .createSpy()
      .and.rejectWith(new Error('This install is already being finished.'));
    const { page, button, finished, fixture } = await shown(install(), resume);
    button()!.click();
    await settled(fixture);
    expect(page.textContent).toContain('already being finished');
    expect(button()!.disabled).toBe(false);
    expect(finished).not.toHaveBeenCalled();
  });

  it('does not invent a reason when it broke off for another one', async () => {
    const { page } = await shown(install({ unfinished: null, errorMessage: 'no room left' }));
    expect(page.textContent).not.toContain('took too long');
    expect(page.textContent).toContain('no room left');
  });

  it('follows a setup somebody else is finishing', async () => {
    const follow = jasmine
      .createSpy()
      .and.resolveTo(install({ status: 'RUNNING', canResume: false }));
    const going = install({ status: 'INSTALLING', canResume: false });
    const { page, finished } = await shown(going, undefined, {}, follow);
    expect(follow).toHaveBeenCalledTimes(1);
    expect(finished).toHaveBeenCalledTimes(1);
    expect(page.textContent?.trim()).toBe('');
    const waiting = await shownAgain(going);
    expect(waiting.textContent).toContain('Setup is under way');
  });

  it('is read again when the page sees the install end', async () => {
    const going = install({ status: 'INSTALLING', canResume: false });
    const { page, fixture, getInstall } = await shown(going, undefined, { status: 'INSTALLING' });
    expect(page.textContent?.trim()).toBe('');
    getInstall.and.resolveTo(install());
    fixture.componentRef.setInput('status', 'FAILED');
    await settled(fixture);
    expect(page.textContent).toContain('create-admin');
  });
});
