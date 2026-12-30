import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import type { StackDetail } from '../data/stacks.service';
import { answered } from '../testing/copy-fixture';
import { testStack } from '../testing/stack-fixture';
import { PreviewRequestDialog } from './preview-request-dialog';

describe('asking for the preview of a pull request', () => {
  let fixture: ComponentFixture<PreviewRequestDialog>;
  let ask: jasmine.Spy;
  let close: jasmine.Spy;
  let stack: () => StackDetail | null;
  let inDoubt: (about: { number: number }) => boolean;
  const element = () => fixture.nativeElement as HTMLElement;
  const button = () => element().querySelector<HTMLButtonElement>('[data-testid="send-preview"]')!;

  function render(repositories: string[], about?: object): void {
    ask = jasmine.createSpy('ask').and.resolveTo();
    close = jasmine.createSpy('close');
    TestBed.configureTestingModule({
      providers: [
        {
          provide: DIALOG_DATA,
          useValue: { store: { repositories: () => repositories, ask, stack, inDoubt }, about },
        },
        { provide: DialogRef, useValue: { close } },
      ],
    });
    fixture = TestBed.createComponent(PreviewRequestDialog);
    fixture.detectChanges();
  }

  function write(number: string): void {
    const input = element().querySelector('input')!;
    input.value = number;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  beforeEach(() => {
    stack = () => testStack();
    inDoubt = () => false;
  });

  it('asks whoever wants one with data in doubt whether that is good, for that one alone', async () => {
    inDoubt = ({ number }) => number === 7;
    render(['acme/api'], { repository: 'acme/api', number: 7 });
    const box = () => element().querySelector<HTMLInputElement>('[data-testid="data-checked"]');
    expect(button().textContent).toContain('Run the last commit');
    expect(button().disabled).toBeTrue();
    element()
      .querySelector('input')!
      .dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    expect(ask).not.toHaveBeenCalled();
    box()!.click();
    fixture.detectChanges();
    expect(button().disabled).toBeFalse();
    write('8');
    expect(box()).toBeNull();
    write('7');
    expect(box()!.checked).toBeFalse();
    box()!.click();
    fixture.detectChanges();
    button().click();
    await answered(fixture);
    expect(ask).toHaveBeenCalledOnceWith(7, undefined, true);
  });

  it('says that anybody will be able to open it where the stack has it so', () => {
    const said = () => element().querySelector('[data-testid="preview-opens"]')?.textContent;
    render(['acme/api']);
    expect(said()).toBeUndefined();
    TestBed.resetTestingModule();
    stack = () => testStack({ instanceDefaults: { signIn: false } });
    render(['acme/api']);
    expect(said()).toContain('Anybody with its address can open it');
    expect(said()).toContain('One that shares applications with the stack');
  });

  it('needs a number, and no repository when there is one', async () => {
    render(['acme/api']);
    expect(button().disabled).toBeTrue();
    write('0');
    expect(button().disabled).toBeTrue();
    write('12');
    button().click();
    await answered(fixture);
    expect(element().querySelector('select')).toBeNull();
    expect(ask).toHaveBeenCalledOnceWith(12, undefined, false);
    expect(close).toHaveBeenCalled();
  });

  it('starts from the pull request it was opened for', async () => {
    render(['acme/api', 'acme/web'], { repository: 'acme/web', number: 7 });
    expect(element().querySelector('select')?.value).toBe('acme/web');
    button().click();
    await answered(fixture);
    expect(ask).toHaveBeenCalledOnceWith(7, 'acme/web', false);
  });

  it('stays open with the reason', async () => {
    render(['acme/api']);
    ask.and.rejectWith(
      new HttpErrorResponse({ status: 404, error: { message: 'acme/api has no pull request #5' } }),
    );
    write('5');
    button().click();
    await answered(fixture);
    expect(element().textContent).toContain('acme/api has no pull request #5');
    expect(close).not.toHaveBeenCalled();
  });
});
