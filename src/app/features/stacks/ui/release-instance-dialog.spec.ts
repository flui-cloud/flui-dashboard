import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MaskModeService } from '../../../core/services/mask-mode.service';
import { InstanceReleasesService, ReleasePreview } from '../data/instance-releases.service';
import { answered, testInstance } from '../testing/copy-fixture';
import { inView } from '../testing/in-view';
import { ReleaseInstanceDialog } from './release-instance-dialog';

const digest = (letter: string) => `sha256:${letter.repeat(64)}`;
const version = (letter: string) => ({
  revisionNumber: 3,
  digest: digest(letter),
  commitSha: null,
});
const LEFT_BEHIND = 'This releases one only.';
const preview = (
  to: string,
  from: string,
  other: string,
  over: Partial<ReleasePreview> = {},
): ReleasePreview => ({
  possible: true,
  from: { id: from, name: from, version: version('b') },
  to: { id: to, name: to, version: version('a') },
  refusals: [],
  confirmation: null,
  warnings: [LEFT_BEHIND, 'It has no variable X.'],
  noted: [
    { code: 'OTHERS_NOT_RELEASED', message: LEFT_BEHIND },
    { code: 'VARIABLES_MISSING', message: 'It has no variable X.' },
  ],
  keeps: ['variables'],
  differences: { variablesOnlyOnSource: ['X'], variablesOnlyHere: [], settings: [] },
  alsoToRelease: [{ fromApplicationId: `new-${other}`, applicationId: other, name: other }],
  ...over,
});

describe('releasing what was tried in a temporary instance', () => {
  let fixture: ComponentFixture<ReleaseInstanceDialog>;
  let release: jasmine.Spy;
  let close: jasmine.Spy;
  const element = () => fixture.nativeElement as HTMLElement;
  const text = () => (element().textContent ?? '').replace(/\s+/g, ' ');
  const go = () => element().querySelector<HTMLButtonElement>('[data-testid="release-instance"]')!;
  const rows = () => element().querySelectorAll('[data-testid="component-release"]');
  const left = () => element().querySelector('[data-testid="release-left-out"]');
  const press = async (target: HTMLElement) => {
    target.click();
    await answered(fixture);
  };

  async function render(previews: Record<string, ReleasePreview>, masked = false): Promise<void> {
    release = jasmine.createSpy('release').and.resolveTo();
    close = jasmine.createSpy('close');
    const found = {
      stack: 'Shop',
      releases: Object.entries(previews).map(([component, preview]) => ({ component, preview })),
      nowhere: ['extra'],
      unknown: ['db'],
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: DIALOG_DATA, useValue: { instance: signal(testInstance()) } },
        { provide: DialogRef, useValue: { close } },
        { provide: MaskModeService, useValue: { enabled: signal(masked) } },
        { provide: InstanceReleasesService, useValue: { find: async () => found, release } },
      ],
    });
    fixture = TestBed.createComponent(ReleaseInstanceDialog);
    fixture.detectChanges();
    await answered(fixture);
  }

  const tried = () => ({
    api: preview('api', 'new-api', 'web'),
    web: preview('web', 'new-web', 'api'),
  });
  const asked = () => release.calls.allArgs().map(([one]) => one.component);

  it('takes together every component that differs, one after the other', async () => {
    await render(tried());
    expect(rows()).toHaveSize(2);
    expect(text()).toContain('or not visible to you: extra');
    expect(text()).not.toContain(LEFT_BEHIND);
    expect(left()).toBeNull();
    expect(text()).toContain('It has no variable X.');
    await press(go());
    expect(asked()).toEqual(['api', 'web']);
    expect(close).toHaveBeenCalled();
  });

  it('warns about what stays behind when only some are taken', async () => {
    await render(tried());
    await press(rows()[1].querySelector('input')!);
    expect(inView(left()!)).toBe('Tried together, left out: web');
    expect(inView(element())).toContain('api goes without 1 variable of new-api');
    expect(inView(element())).not.toContain('It has no variable X.');
    expect(inView(element())).not.toContain(LEFT_BEHIND);
    await press(go());
    expect(asked()).toEqual(['api']);
  });

  it('starts nothing while one of those selected is refused', async () => {
    const refusals = [{ code: 'DIFFERENT_PORT', message: 'It listens on another port.' }];
    await render({
      ...tried(),
      web: preview('web', 'new-web', 'api', { possible: false, refusals }),
    });
    expect(text()).toContain('It listens on another port.');
    expect(go().disabled).toBeTrue();
    await press(rows()[1].querySelector('input')!);
    expect(go().disabled).toBeFalse();
  });

  it('says which ones started when one of them is refused halfway', async () => {
    await render(tried());
    release.and.returnValues(
      Promise.resolve(),
      Promise.reject(
        new HttpErrorResponse({ status: 409, error: { message: 'web is being deleted.' } }),
      ),
    );
    await press(go());
    expect(element().querySelector('[data-testid="release-outcome"]')).not.toBeNull();
    expect(text()).toContain('Release started');
    expect(text()).toContain('web is being deleted.');
    expect(text()).toContain('Only part of it was released');
    expect(close).not.toHaveBeenCalled();
  });

  it('waits for a yes when Flui does not know what an image was built with', async () => {
    const confirmation = { code: 'BUILD_VALUES_UNKNOWN', message: 'It may hold addresses.' };
    await render({ ...tried(), api: preview('api', 'new-api', 'web', { confirmation }) });
    expect(go().disabled).toBeTrue();
    expect(inView(element())).toContain('even if the image may hold addresses or keys of new-api');
    await press(element().querySelector<HTMLElement>('[data-testid="promotion-accept"]')!);
    await press(go());
    expect(asked()).toEqual(['api', 'web']);
  });

  it('has nothing to release when the stack runs the same', async () => {
    await render({});
    expect(text()).toContain('already runs what this instance runs');
    expect(go().disabled).toBeTrue();
  });

  it('checks nothing while names are hidden', async () => {
    await render(tried(), true);
    expect(text()).toContain('Mask mode is on');
    expect(go().disabled).toBeTrue();
  });
});
